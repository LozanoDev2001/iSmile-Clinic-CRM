import "server-only";
import { BILLING_ENABLED } from "@backend/config/features";
import { addDays, addMonths, clinicDateOf, clinicInstant, clinicMinutesOf, clinicToday } from "@backend/config/clinic";
import { catalogRepository } from "@backend/features/catalog/catalog.repository";
import { loadTreatmentCategories, offCategoryKeys } from "@backend/features/catalog/catalog.service";
import { NotificationOutbox } from "@backend/features/notifications/notifications.service";
import { patientsRepository } from "@backend/features/patients/patients.repository";
import { openStarts, workingIntervals, type Interval } from "@backend/features/providers/availability";
import { providersRepository, type Schedule } from "@backend/features/providers/providers.repository";
import { canBookFor } from "@backend/features/providers/service-compatibility";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import { clinicProfileFrom, openingHoursOn, type OpeningHours } from "@backend/features/settings/settings.types";
import { assertPermission, recordScope, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import {
  BOOKING_AHEAD_MONTHS,
  SLOT_MINUTES,
  STATUS_TRANSITIONS,
  appointmentIdSchema,
  bookAppointmentSchema,
  changeStatusSchema,
  openDaysQuerySchema,
  openSlotsQuerySchema,
  rangeQuerySchema,
  rescheduleAppointmentSchema,
} from "./appointment.schema";
import { appointmentsRepository, toCalendarAppointment } from "./appointments.repository";
import type { AppointmentNote, AppointmentStatus, BookAppointmentInput, BookingOptions, CalendarAppointment, OpenDay, RescheduleAppointmentInput } from "./appointments.types";

/** Statuses an appointment can still be moved or cancelled from. */
const MOVABLE: AppointmentStatus[] = ["booked", "confirmed", "no_show"];
const CANCELLABLE: AppointmentStatus[] = ["booked", "confirmed"];

const SLOT_TAKEN = "That time is no longer open. Pick another time.";

/** Start times (minutes after midnight) where `duration` fits wholly inside one working period without touching a busy interval. */
export const computeOpenSlots = (working: Interval[], duration: number, busy: Interval[], earliest: number | null) => openStarts(working, duration, busy, earliest, SLOT_MINUTES);

/** The dentist's working periods on a date: own schedule or clinic hours, inside clinic hours. */
const workingOn = (hours: OpeningHours[], schedule: Schedule, date: string) => workingIntervals(openingHoursOn(hours, date), schedule.weekly, schedule.overrides.get(date), date);

export async function clinicHours(clinicId: string, tx: TransactionClient = prisma): Promise<OpeningHours[]> {
  const clinic = await settingsRepository.findClinicSettings(clinicId, tx);
  if (!clinic) throw Errors.notFound("clinic");
  return clinicProfileFrom(clinic.name, clinic.settings).hours;
}

/** Open start times on one clinic-local date, given the dentist's appointments around it; the past is left out. */
function slotsOnDay(date: string, hours: OpeningHours[], schedule: Schedule, taken: { startsAt: Date; endsAt: Date }[], duration: number, today: string) {
  const dayStart = clinicInstant(date);
  const dayEnd = clinicInstant(addDays(date, 1));
  const busy = taken
    .filter((b) => b.startsAt < dayEnd && b.endsAt > dayStart)
    .map((b) => ({ start: b.startsAt <= dayStart ? 0 : clinicMinutesOf(b.startsAt), end: b.endsAt >= dayEnd ? 24 * 60 : clinicMinutesOf(b.endsAt) }));
  return computeOpenSlots(workingOn(hours, schedule, date), duration, busy, date === today ? clinicMinutesOf(new Date()) : null);
}

/** Open start times for a dentist on a clinic-local date, leaving out the past. */
async function openSlotsFor(clinicId: string, dentistId: string, date: string, duration: number, excludeId: string | undefined, tx: TransactionClient = prisma) {
  const today = clinicToday();
  if (date < today || date > addMonths(today, BOOKING_AHEAD_MONTHS)) return [];
  const [hours, schedule, taken] = await Promise.all([
    clinicHours(clinicId, tx),
    providersRepository.schedule(dentistId, date, date, tx),
    appointmentsRepository.busy(clinicId, { dentistId }, clinicInstant(date), clinicInstant(addDays(date, 1)), excludeId, tx),
  ]);
  return slotsOnDay(date, hours, schedule, taken, duration, today);
}

/** Open start times over the next `days` open clinic days for every dentist, at most `perDay` each, for suggesting bookings. */
export async function upcomingOpenSlots(clinicId: string, days: number, duration: number, perDay: number) {
  const [dentists, hours] = await Promise.all([providersRepository.bookable(clinicId), clinicHours(clinicId)]);
  const result: { date: string; dentist: { id: string; name: string }; startMinutes: number }[] = [];
  const LOOKAHEAD_DAYS = 14;
  let openDays = 0;
  for (let offset = 0; offset < LOOKAHEAD_DAYS && openDays < days; offset++) {
    const date = addDays(clinicToday(), offset);
    const dayHours = openingHoursOn(hours, date);
    if (!dayHours || dayHours.closed) continue;
    openDays++;
    for (const d of dentists) {
      const slots = await openSlotsFor(clinicId, d.id, date, duration, undefined);
      for (const startMinutes of slots.slice(0, perDay)) result.push({ date, dentist: { id: d.id, name: d.fullName }, startMinutes });
    }
  }
  return result;
}

export async function listAppointments(user: AuthUser, rawRange: unknown): Promise<CalendarAppointment[]> {
  assertPermission(user, "appointments.read");
  const { from, to } = rangeQuerySchema.parse(rawRange);
  return appointmentsRepository.listInRange(recordScope(user), clinicInstant(from), clinicInstant(addDays(to, 1)));
}

export async function getBookingOptions(user: AuthUser): Promise<BookingOptions> {
  assertPermission(user, "appointments.read");
  const [dentists, services, hours, categories] = await Promise.all([
    providersRepository.bookable(user.clinicId),
    catalogRepository.listBookable(user.clinicId),
    clinicHours(user.clinicId),
    loadTreatmentCategories(user.clinicId),
  ]);
  // Services under a switched-off category can't be booked, so they are left out rather than shown as uncategorized.
  const off = new Set(categories.filter((c) => !c.active).map((c) => c.key));
  const offered = services.filter((s) => !(s.categoryKey && off.has(s.categoryKey)));
  // Prices are left out while billing is off; lengths still drive scheduling.
  return {
    dentists: dentists.map((d) => ({
      id: d.id,
      name: d.fullName,
      serviceIds: d.serviceIds,
      overrides: BILLING_ENABLED ? d.overrides : d.overrides.map((o) => ({ ...o, price: null })),
    })),
    services: offered.map((s) => ({ id: s.id, name: s.name, durationMinutes: s.durationMinutes, price: BILLING_ENABLED ? s.price.toNumber() : 0, categoryKey: s.categoryKey })),
    categories: categories.filter((c) => c.active).map((c) => ({ key: c.key, label: c.label })),
    hours,
    lockedDentistId: recordScope(user).assigneeId ?? null,
  };
}

export async function getOpenSlots(user: AuthUser, rawQuery: unknown): Promise<number[]> {
  assertPermission(user, "appointments.read");
  const query = openSlotsQuerySchema.parse(rawQuery);
  return openSlotsFor(user.clinicId, query.dentistId, query.date, query.durationMinutes, query.excludeAppointmentId);
}

/** The clinic's open days in a month that can still be booked, with how many start times each has for the dentist. */
export async function getOpenDays(user: AuthUser, rawQuery: unknown): Promise<OpenDay[]> {
  assertPermission(user, "appointments.read");
  const query = openDaysQuerySchema.parse(rawQuery);
  const today = clinicToday();
  const monthStart = `${query.month}-01`;
  const monthEnd = addDays(addMonths(monthStart, 1), -1);
  const lastBookable = addMonths(today, BOOKING_AHEAD_MONTHS);
  const from = monthStart < today ? today : monthStart;
  const to = monthEnd > lastBookable ? lastBookable : monthEnd;
  if (from > to) return [];

  const [hours, schedule, taken] = await Promise.all([
    clinicHours(user.clinicId),
    providersRepository.schedule(query.dentistId, from, to),
    appointmentsRepository.busy(user.clinicId, { dentistId: query.dentistId }, clinicInstant(from), clinicInstant(addDays(to, 1)), query.excludeAppointmentId),
  ]);
  const days: OpenDay[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    // Days the clinic is closed or the dentist isn't working are left out, not shown as full.
    if (!workingOn(hours, schedule, date).length) continue;
    days.push({ date, slots: slotsOnDay(date, hours, schedule, taken, query.durationMinutes, today).length });
  }
  return days;
}

/** Validates the dentist and the time, under a lock on the dentist so two bookings can't take one slot. */
async function assertSlotFree(
  user: AuthUser,
  slot: { dentistId: string; date: string; startMinutes: number; durationMinutes: number },
  patientId: string,
  excludeId: string | undefined,
  tx: TransactionClient,
) {
  const { assigneeId } = recordScope(user);
  if (assigneeId && slot.dentistId !== assigneeId) throw Errors.forbidden("You can only book appointments for yourself.");
  // Lock first, so a change to the dentist's bookability can't slip between this check and the booking.
  await appointmentsRepository.lockDentist(slot.dentistId, tx);
  if (!(await providersRepository.isBookable(user.clinicId, slot.dentistId, tx))) throw Errors.validation({ dentistId: ["Choose a dentist from the list"] });
  const open = await openSlotsFor(user.clinicId, slot.dentistId, slot.date, slot.durationMinutes, excludeId, tx);
  if (!open.includes(slot.startMinutes)) throw Errors.conflict(SLOT_TAKEN, { startMinutes: [SLOT_TAKEN] });

  const startsAt = clinicInstant(slot.date, slot.startMinutes);
  const endsAt = clinicInstant(slot.date, slot.startMinutes + slot.durationMinutes);
  const patientBusy = await appointmentsRepository.busy(user.clinicId, { patientId }, startsAt, endsAt, excludeId, tx);
  if (patientBusy.length) throw Errors.conflict("The patient already has an appointment at that time.");
  return { dentistId: slot.dentistId, startsAt, endsAt };
}

/** A dentist with services set up can only be booked for those services. */
async function assertPerforms(dentistId: string, serviceIds: string[], tx: TransactionClient) {
  if (!serviceIds.length) return;
  const assigned = (await providersRepository.findProfile(dentistId, tx))?.serviceIds ?? [];
  if (!canBookFor(assigned, serviceIds)) {
    throw Errors.validation({ dentistId: ["This dentist isn't assigned to every service on this visit. Choose another dentist or change the services."] });
  }
}

async function findInScope(user: AuthUser, rawId: unknown, tx: TransactionClient) {
  const id = appointmentIdSchema.parse(rawId);
  const row = await appointmentsRepository.findById(recordScope(user), id, tx);
  if (!row) throw Errors.notFound("appointment");
  return row;
}

export async function bookAppointment(user: AuthUser, input: BookAppointmentInput): Promise<{ id: string }> {
  assertPermission(user, "appointments.create");
  const data = bookAppointmentSchema.parse(input);
  const outbox = new NotificationOutbox();
  const booked = await prisma.$transaction((tx) => bookInTransaction(user, data, tx, outbox));
  outbox.publish();
  return booked;
}

/** The facts an appointment notice needs; the patient is named only to dentists who can open the visit. */
function appointmentFacts(user: AuthUser, row: { id: string; dentistId: string | null; startsAt: Date; patient: { contact: { fullName: string } } }) {
  return { appointmentId: row.id, dentistId: row.dentistId, startsAt: row.startsAt, patientName: row.patient.contact.fullName, actorName: user.name };
}

/** Books inside the caller's transaction, so other modules (e.g. leads) can book as part of a bigger change. */
export async function bookInTransaction(user: AuthUser, input: BookAppointmentInput, tx: TransactionClient, outbox?: NotificationOutbox): Promise<{ id: string }> {
  assertPermission(user, "appointments.create");
  const data = bookAppointmentSchema.parse(input);
  if (!(await patientsRepository.exists(recordScope(user), data.patientId, tx))) throw Errors.validation({ patientId: ["Choose a patient from the list"] });
  if (data.serviceIds.length) {
    const [services, off] = await Promise.all([catalogRepository.findActiveByIds(user.clinicId, data.serviceIds, tx), offCategoryKeys(user.clinicId, tx)]);
    if (services.length !== data.serviceIds.length || services.some((s) => s.kind !== "service" || !s.bookable || (s.categoryKey && off.has(s.categoryKey)))) {
      throw Errors.validation({ serviceIds: ["A service can no longer be booked. Remove it and add it again."] });
    }
  }
  const slot = await assertSlotFree(user, data, data.patientId, undefined, tx);
  await assertPerforms(slot.dentistId, data.serviceIds, tx);
  const created = await appointmentsRepository.create(
    user.clinicId,
    { ...slot, patientId: data.patientId, serviceIds: data.serviceIds, bookingSource: data.bookingSource, notes: data.notes, createdById: user.id },
    tx,
  );
  await audit(
    {
      action: AUDIT_ACTIONS.APPOINTMENT_BOOKED,
      resourceType: "appointment",
      resourceId: created.id,
      actorId: user.id,
      clinicId: user.clinicId,
      metadata: { startsAt: slot.startsAt.toISOString(), dentistId: slot.dentistId, patientId: data.patientId },
    },
    tx,
  );
  if (outbox && slot.dentistId !== user.id) {
    const row = await appointmentsRepository.findById(recordScope(user), created.id, tx);
    if (row) await outbox.notify(tx, "appointment.booked", appointmentFacts(user, row), { clinicId: user.clinicId, actorId: user.id });
  }
  return created;
}

export async function rescheduleAppointment(user: AuthUser, rawId: unknown, input: RescheduleAppointmentInput): Promise<CalendarAppointment> {
  assertPermission(user, "appointments.update");
  const data = rescheduleAppointmentSchema.parse(input);
  const outbox = new NotificationOutbox();
  const result = await prisma.$transaction(async (tx) => {
    const existing = await findInScope(user, rawId, tx);
    if (!MOVABLE.includes(existing.status as AppointmentStatus)) throw Errors.conflict("This appointment can no longer be moved.");
    const slot = await assertSlotFree(user, data, existing.patientId, existing.id, tx);
    if (slot.dentistId !== existing.dentistId) await assertPerforms(slot.dentistId, existing.services.map((s) => s.service.id), tx);
    await appointmentsRepository.reschedule(existing.id, slot, tx);
    await audit(
      {
        action: AUDIT_ACTIONS.APPOINTMENT_RESCHEDULED,
        resourceType: "appointment",
        resourceId: existing.id,
        actorId: user.id,
        clinicId: user.clinicId,
        before: { startsAt: existing.startsAt.toISOString(), dentistId: existing.dentistId, status: existing.status },
        metadata: { startsAt: slot.startsAt.toISOString(), dentistId: slot.dentistId },
      },
      tx,
    );
    const moved = await appointmentsRepository.findById(recordScope(user), existing.id, tx);
    if (!moved) throw Errors.notFound("appointment");
    const origin = { clinicId: user.clinicId, actorId: user.id };
    await outbox.notify(tx, "appointment.rescheduled", appointmentFacts(user, moved), origin);
    // The previous dentist loses sight of the visit, so they get a notice without the patient.
    if (existing.dentistId && existing.dentistId !== moved.dentistId) {
      await outbox.notify(tx, "appointment.transferred_away", { appointmentId: existing.id, previousDentistId: existing.dentistId, previousStartsAt: existing.startsAt }, origin);
    }
    return toCalendarAppointment(moved);
  });
  outbox.publish();
  return result;
}

export async function changeAppointmentStatus(user: AuthUser, rawId: unknown, input: unknown): Promise<CalendarAppointment> {
  assertPermission(user, "appointments.update");
  const { status, note } = changeStatusSchema.parse(input);
  const outbox = new NotificationOutbox();
  const result = await prisma.$transaction(async (tx) => {
    const existing = await findInScope(user, rawId, tx);
    const from = existing.status as AppointmentStatus;
    if (!STATUS_TRANSITIONS[from].includes(status)) throw Errors.conflict("That step isn't possible for this appointment any more.");
    if (status !== "confirmed" && clinicDateOf(existing.startsAt) > clinicToday()) {
      throw Errors.conflict("This can only be done on the day of the appointment.");
    }
    await appointmentsRepository.setStatus(existing.id, status, tx);
    if (note) await appointmentsRepository.addNote({ appointmentId: existing.id, authorId: user.id, status, body: note }, tx);
    if (status === "completed") {
      await appointmentsRepository.createEncounter({ clinicId: user.clinicId, patientId: existing.patientId, appointmentId: existing.id, dentistId: existing.dentistId }, tx);
    }
    await audit(
      { action: AUDIT_ACTIONS.APPOINTMENT_STATUS_CHANGED, resourceType: "appointment", resourceId: existing.id, actorId: user.id, clinicId: user.clinicId, before: { status: from }, metadata: { status, noteAdded: note !== null } },
      tx,
    );
    if (status === "checked_in") await outbox.notify(tx, "appointment.arrived", appointmentFacts(user, existing), { clinicId: user.clinicId, actorId: user.id });
    return toCalendarAppointment({ ...existing, status });
  });
  outbox.publish();
  return result;
}

/** Notes on an appointment the user can see, oldest first. */
export async function getAppointmentNotes(user: AuthUser, rawId: unknown): Promise<AppointmentNote[]> {
  assertPermission(user, "appointments.read");
  const existing = await findInScope(user, rawId, prisma);
  const rows = await appointmentsRepository.notes(existing.id);
  return rows.map((n) => ({ id: n.id, body: n.body, status: n.status as AppointmentStatus, authorName: n.author.fullName, createdAt: n.createdAt }));
}

export async function cancelAppointment(user: AuthUser, rawId: unknown): Promise<void> {
  assertPermission(user, "appointments.cancel");
  const outbox = new NotificationOutbox();
  await prisma.$transaction(async (tx) => {
    const existing = await findInScope(user, rawId, tx);
    if (!CANCELLABLE.includes(existing.status as AppointmentStatus)) throw Errors.conflict("Only upcoming appointments can be cancelled.");
    await appointmentsRepository.setStatus(existing.id, "cancelled", tx);
    await audit(
      { action: AUDIT_ACTIONS.APPOINTMENT_CANCELLED, resourceType: "appointment", resourceId: existing.id, actorId: user.id, clinicId: user.clinicId, before: { status: existing.status } },
      tx,
    );
    await outbox.notify(tx, "appointment.cancelled", appointmentFacts(user, existing), { clinicId: user.clinicId, actorId: user.id });
  });
  outbox.publish();
}
