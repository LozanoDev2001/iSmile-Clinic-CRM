import "server-only";
import { z } from "zod";
import { CLINIC_TIME_ZONE, clinicDateOf, clinicMinutesOf, clinicToday } from "@backend/config/clinic";
import { appointmentsRepository } from "@backend/features/appointments/appointments.repository";
import { clinicHours } from "@backend/features/appointments/appointments.service";
import { openingHoursOn, type OpeningHours } from "@backend/features/settings/settings.types";
import { idSchema } from "@backend/features/users/user.schema";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit, type AuditAction } from "@backend/lib/logging/audit";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { DAYS_PER_WEEK, MAX_PERIODS_PER_DAY, MINUTES_PER_DAY, fitsWithin, validDay, workingIntervals, type Interval, type WeeklyHours } from "./availability";
import { providersRepository, type Schedule } from "./providers.repository";
import { canEditProfile, loadMember } from "./providers.service";

const SHOWN_IN_WARNING = 3;

const periodsSchema = z
  .array(z.object({ start: z.number().int(), end: z.number().int() }))
  .max(MAX_PERIODS_PER_DAY, `Use at most ${MAX_PERIODS_PER_DAY} periods a day`)
  .transform((periods, ctx) => validDay(periods) ?? (ctx.addIssue({ code: "custom", message: "Periods must be on 5-minute steps, end after they start and not overlap" }), z.NEVER));

const dateSchema = z.iso.date("Use a date like 2026-12-24");
const noteSchema = z.string().trim().max(255).nullish().transform((v) => v || null);

const weeklySchema = z.object({ userId: idSchema, weekly: z.array(periodsSchema).length(DAYS_PER_WEEK).nullable(), confirmImpact: z.boolean().default(false) });
const overrideSchema = z.object({ userId: idSchema, date: dateSchema, intervals: periodsSchema, note: noteSchema, confirmImpact: z.boolean().default(false) });
const removeOverrideSchema = z.object({ userId: idSchema, date: dateSchema, confirmImpact: z.boolean().default(false) });

export type WeeklyHoursInput = z.input<typeof weeklySchema>;
export type ScheduleOverrideInput = z.input<typeof overrideSchema>;
export type RemoveOverrideInput = z.input<typeof removeOverrideSchema>;

export interface ScheduleView {
  /** Null: no own schedule, clinic opening hours apply. */
  weekly: WeeklyHours | null;
  overrides: { date: string; intervals: Interval[]; note: string | null }[];
  editable: boolean;
}

export async function getSchedule(actor: AuthUser, userId: string): Promise<ScheduleView> {
  if (userId !== actor.id) assertPermission(actor, "users.read");
  const member = await loadMember(actor, userId);
  const today = clinicToday();
  const [schedule, overrides] = await Promise.all([providersRepository.schedule(member.id, today, today), providersRepository.listOverrides(member.id, today)]);
  return { weekly: schedule.weekly, overrides, editable: canEditProfile(actor, member) };
}

/** An appointment's clinic-local date and minutes; a visit ending at midnight ends at minute 1440. */
function placement(a: { startsAt: Date; endsAt: Date }) {
  const date = clinicDateOf(a.startsAt);
  return { date, start: clinicMinutesOf(a.startsAt), end: clinicDateOf(a.endsAt) === date ? clinicMinutesOf(a.endsAt) : MINUTES_PER_DAY };
}

const fits = (hours: OpeningHours[], schedule: Schedule, a: { startsAt: Date; endsAt: Date }) => {
  const { date, start, end } = placement(a);
  return fitsWithin(workingIntervals(openingHoursOn(hours, date), schedule.weekly, schedule.overrides.get(date), date), start, end);
};

const whenFormat = new Intl.DateTimeFormat("en-PH", { timeZone: CLINIC_TIME_ZONE, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Locks the dentist, refuses changes that newly leave bookings outside working hours unless confirmed, then saves and audits. */
async function changeSchedule(
  actor: AuthUser,
  userId: string,
  confirmed: boolean,
  next: (current: Schedule) => Schedule,
  persist: (tx: TransactionClient) => Promise<unknown>,
  record: { action: AuditAction; metadata: Record<string, unknown> },
) {
  assertPermission(actor, "users.update");
  const member = await loadMember(actor, userId);
  if (!canEditProfile(actor, member)) throw Errors.forbidden("You cannot change this schedule.");

  await prisma.$transaction(async (tx) => {
    // Same lock as booking, so no appointment lands between the impact check and the save.
    await appointmentsRepository.lockDentist(member.id, tx);
    if (!(await providersRepository.findProfile(member.id, tx))) throw Errors.validation({ userId: ["Set up the clinical profile first"] }, "Set up the clinical profile first.");
    const upcoming = await providersRepository.upcomingAppointments(actor.clinicId, member.id, new Date(), tx);
    const today = clinicToday();
    const last = upcoming.length ? clinicDateOf(upcoming[upcoming.length - 1].startsAt) : today;
    const [hours, current] = await Promise.all([clinicHours(actor.clinicId, tx), providersRepository.schedule(member.id, today, last > today ? last : today, tx)]);
    const after = next(current);
    // Only bookings this change pushes outside working hours count; ones already outside don't block unrelated edits.
    const affected = upcoming.filter((a) => fits(hours, current, a) && !fits(hours, after, a));
    if (affected.length && !confirmed) {
      const examples = affected.slice(0, SHOWN_IN_WARNING).map((a) => whenFormat.format(a.startsAt)).join(", ");
      const message = `${affected.length} upcoming appointment${affected.length === 1 ? " falls" : "s fall"} outside these hours (${examples}${affected.length > SHOWN_IN_WARNING ? ", …" : ""}). ${affected.length === 1 ? "It stays" : "They stay"} on the calendar; confirm to save.`;
      throw Errors.conflict(message, { confirmImpact: [message] });
    }
    await persist(tx);
    await audit(
      { action: record.action, resourceType: "user", resourceId: member.id, actorId: actor.id, clinicId: actor.clinicId, metadata: { ...record.metadata, affectedAppointmentIds: affected.map((a) => a.id) } },
      tx,
    );
  });
}

export async function saveWeeklyHours(actor: AuthUser, input: WeeklyHoursInput): Promise<void> {
  const data = weeklySchema.parse(input);
  await changeSchedule(
    actor,
    data.userId,
    data.confirmImpact,
    (current) => ({ ...current, weekly: data.weekly }),
    (tx) => providersRepository.saveWeekly(data.userId, data.weekly, tx),
    { action: AUDIT_ACTIONS.PROVIDER_SCHEDULE_UPDATED, metadata: { weekly: data.weekly } },
  );
}

function assertNotPast(date: string) {
  if (date < clinicToday()) throw Errors.validation({ date: ["Past days can't be changed"] }, "Past days can't be changed.");
}

export async function saveScheduleOverride(actor: AuthUser, input: ScheduleOverrideInput): Promise<void> {
  const data = overrideSchema.parse(input);
  assertNotPast(data.date);
  await changeSchedule(
    actor,
    data.userId,
    data.confirmImpact,
    (current) => ({ ...current, overrides: new Map(current.overrides).set(data.date, data.intervals) }),
    (tx) => providersRepository.saveOverride(actor.clinicId, data.userId, { date: data.date, intervals: data.intervals, note: data.note, updatedById: actor.id }, tx),
    { action: AUDIT_ACTIONS.PROVIDER_SCHEDULE_OVERRIDE_SAVED, metadata: { date: data.date, intervals: data.intervals } },
  );
}

export async function removeScheduleOverride(actor: AuthUser, input: RemoveOverrideInput): Promise<void> {
  const data = removeOverrideSchema.parse(input);
  assertNotPast(data.date);
  await changeSchedule(
    actor,
    data.userId,
    data.confirmImpact,
    (current) => {
      const overrides = new Map(current.overrides);
      overrides.delete(data.date);
      return { ...current, overrides };
    },
    (tx) => providersRepository.removeOverride(data.userId, data.date, tx),
    { action: AUDIT_ACTIONS.PROVIDER_SCHEDULE_OVERRIDE_REMOVED, metadata: { date: data.date } },
  );
}
