import "server-only";
import { CLINIC_TIME_ZONE, addDays, clinicInstant, clinicToday } from "@backend/config/clinic";
import { bookInTransaction } from "@backend/features/appointments/appointments.service";
import { adoptLeadAssessment } from "@backend/features/assessments/assessment.service";
import { round2 } from "@backend/features/billing/billing.calc";
import { catalogRepository } from "@backend/features/catalog/catalog.repository";
import { searchTreatmentPage, treatmentCategoryTabs } from "@backend/features/catalog/catalog.service";
import type { TreatmentPage } from "@backend/features/catalog/catalog.types";
import { NotificationOutbox } from "@backend/features/notifications/notifications.service";
import { patientsRepository } from "@backend/features/patients/patients.repository";
import { providersRepository } from "@backend/features/providers/providers.repository";
import { staffWithPermission } from "@backend/features/users/staff.service";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { ALL_MONTHS, LEAD_STAGES, boardQuerySchema, closedQuerySchema, createLeadSchema, leadActionSchema, leadIdSchema } from "./lead.schema";
import { leadsRepository, toCard, type LeadDetailRow } from "./leads.repository";
import type { ClosedLeads, CreateLeadInput, LeadActionInput, LeadBoard, LeadCard, LeadCounts, LeadDetail, LeadOptions, LeadStage, LeadStatus, Tally } from "./leads.types";
import { BILLING_ENABLED } from "@backend/config/features";

const HOUR_MS = 3_600_000;
/** How soon a new lead should be called once someone is assigned. */
const FIRST_CALL_HOURS = { hot: 1, normal: 4 };
/** Follow-up times may be a little in the past (staff logging a call just made), but not hours ago. */
const PAST_GRACE_MS = HOUR_MS;

const CALL_RESULT_TEXT = { no_answer: "no answer", busy: "line busy", switched_off: "phone switched off" } as const;

/** Staff whose access lets them work leads (the people a lead can be assigned to). */
const leadStaff = (clinicId: string, tx?: TransactionClient) => staffWithPermission(clinicId, "leads.update", tx);

async function assertAssignable(clinicId: string, assigneeId: string, tx: TransactionClient) {
  if (!(await leadStaff(clinicId, tx)).some((s) => s.id === assigneeId)) throw Errors.validation({ assigneeId: ["Choose someone from the team list"] });
}

function assertNotLongPast(at: Date) {
  if (at.getTime() < Date.now() - PAST_GRACE_MS) throw Errors.validation({ nextAt: ["Pick a time from now on"] });
}

const isDue = (lead: LeadCard, endOfToday: Date) => lead.status === "open" && lead.stage !== "consult_booked" && !!lead.nextActionAt && lead.nextActionAt < endOfToday;

export async function getLeadOptions(user: AuthUser): Promise<LeadOptions> {
  assertPermission(user, "leads.read");
  const [staff, sources, services, dentists, treatmentCategories] = await Promise.all([
    leadStaff(user.clinicId),
    leadsRepository.sources(user.clinicId),
    catalogRepository.listActive(user.clinicId),
    providersRepository.bookable(user.clinicId),
    treatmentCategoryTabs(user.clinicId),
  ]);
  const durations = new Map((await catalogRepository.listBookable(user.clinicId)).map((s) => [s.id, s.durationMinutes]));
  return {
    staff,
    sources,
    services: services.filter((s) => s.kind === "service").map((s) => ({ id: s.id, name: s.name, price: BILLING_ENABLED ? s.price.toNumber() : 0, durationMinutes: durations.get(s.id) ?? null })),
    dentists: dentists.map((d) => ({ id: d.id, name: d.fullName })),
    treatmentCategories,
  };
}

export async function searchLeadTreatments(user: AuthUser, rawQuery: unknown): Promise<TreatmentPage> {
  assertPermission(user, "leads.read");
  return searchTreatmentPage(user.clinicId, rawQuery);
}

export async function getLeadBoard(user: AuthUser, rawQuery: unknown): Promise<LeadBoard> {
  assertPermission(user, "leads.read");
  const query = boardQuerySchema.parse(rawQuery);
  const today = clinicToday();
  const endOfToday = clinicInstant(addDays(today, 1));
  const [open, sources, won] = await Promise.all([
    leadsRepository.openLeads(user.clinicId, query.search),
    leadsRepository.sources(user.clinicId),
    leadsRepository.wonSince(user.clinicId, clinicInstant(`${today.slice(0, 7)}-01`)),
  ]);
  const whoMatches = (l: LeadCard) => {
    if (query.who === "all") return true;
    if (query.who === "none") return !l.assignee;
    if (query.who === "due") return isDue(l, endOfToday);
    if (query.who === "me") return l.assignee?.id === user.id;
    return l.assignee?.id === query.who;
  };
  const shown = open.filter((l) => (query.source === "all" || l.source?.id === query.source) && whoMatches(l));
  return {
    columns: Object.fromEntries(LEAD_STAGES.map((s) => [s, shown.filter((l) => l.stage === s)])) as Record<LeadStage, LeadCard[]>,
    openCount: open.length,
    hotCount: open.filter((l) => l.hot).length,
    unassignedCount: open.filter((l) => !l.assignee).length,
    dueCount: open.filter((l) => isDue(l, endOfToday)).length,
    wonThisMonth: won._count,
    wonValueThisMonth: BILLING_ENABLED ? (won._sum.wonValue?.toNumber() ?? 0) : 0,
    sources: sources.map((s) => ({ ...s, open: open.filter((l) => l.source?.id === s.id).length })),
  };
}

/** How many leads the clinic has in each status, for the tab badges. */
export async function getLeadCounts(user: AuthUser): Promise<LeadCounts> {
  assertPermission(user, "leads.read");
  const rows = await leadsRepository.statusCounts(user.clinicId);
  const counts: LeadCounts = { open: 0, won: 0, lost: 0 };
  for (const r of rows) if (r.status in counts) counts[r.status as LeadStatus] = r._count;
  return counts;
}

const OTHER_STATUS = { won: "lost", lost: "won" } as const;
const MS_PER_DAY = 86_400_000;

/** Counts each value, most common first. */
function tally(values: (string | null | undefined)[]): Tally[] {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

export async function getClosedLeads(user: AuthUser, rawQuery: unknown): Promise<ClosedLeads> {
  assertPermission(user, "leads.read");
  const { status, month = clinicToday().slice(0, 7) } = closedQuerySchema.parse(rawQuery);
  const start = `${month}-01`;
  const range = month === ALL_MONTHS ? undefined : { from: clinicInstant(start), to: clinicInstant(`${addDays(start, 31).slice(0, 7)}-01`) };
  const [leads, otherTotal] = await Promise.all([
    leadsRepository.closedLeads(user.clinicId, status, range),
    leadsRepository.closedCount(user.clinicId, OTHER_STATUS[status], range),
  ]);
  const winDays = status === "won" ? leads.flatMap((l) => (l.closedAt ? [(l.closedAt.getTime() - l.createdAt.getTime()) / MS_PER_DAY] : [])) : [];
  return {
    leads,
    total: leads.length,
    otherTotal,
    value: BILLING_ENABLED ? leads.reduce((sum, l) => sum + (l.wonValue ?? 0), 0) : 0,
    avgDaysToWin: winDays.length ? Math.round((winDays.reduce((a, b) => a + b, 0) / winDays.length) * 10) / 10 : null,
    reasons: tally(leads.map((l) => l.closedReason)),
    stages: tally(leads.map((l) => l.stage)),
    sources: tally(leads.map((l) => l.source?.name)),
  };
}

function toDetail(row: LeadDetailRow): LeadDetail {
  return {
    ...toCard(row),
    contactId: row.contactId,
    email: row.contact.email,
    preferredChannel: row.contact.preferredChannel,
    patient: row.convertedPatient,
    appointment: row.appointment,
    assessmentSubmittedAt: row.assessment?.submittedAt ?? null,
    activities: row.leadActivities.map((a) => ({ id: a.id, type: a.activityType, content: a.content, actorName: a.actor?.fullName ?? null, occurredAt: a.occurredAt })),
  };
}

export async function getLead(user: AuthUser, rawId: unknown): Promise<LeadDetail> {
  assertPermission(user, "leads.read");
  const row = await leadsRepository.findDetail(user.clinicId, leadIdSchema.parse(rawId));
  if (!row) throw Errors.notFound("lead");
  return toDetail(row);
}

export async function createLead(user: AuthUser, input: CreateLeadInput): Promise<{ id: string; existingPatientNo: string | null }> {
  assertPermission(user, "leads.create");
  const data = createLeadSchema.parse(input);
  const outbox = new NotificationOutbox();
  const result = await prisma.$transaction(async (tx) => {
    if (data.sourceId && !(await leadsRepository.sourceExists(user.clinicId, data.sourceId, tx))) throw Errors.validation({ sourceId: ["Choose a platform from the list"] });
    await treatmentNames(user.clinicId, data.interestedServiceIds, tx, "interestedServiceIds");
    if (data.assigneeId) await assertAssignable(user.clinicId, data.assigneeId, tx);

    const digits = data.phone?.replace(/\D/g, "") ?? "";
    const existing = digits.length >= 7 ? await leadsRepository.contactByPhone(user.clinicId, digits, tx) : null;
    if (existing?.leads.length) throw Errors.conflict("This number already has an open lead. Open that one instead.", { phone: ["Already an open lead"] });
    const contactId = existing?.id ?? (await leadsRepository.createContact(user.clinicId, { fullName: data.fullName, phone: data.phone, email: data.email, preferredChannel: data.preferredChannel, city: data.city }, tx)).id;
    // A returning number keeps its contact; a newly given city replaces the old one.
    if (existing && data.city) await leadsRepository.setContactCity(existing.id, data.city, tx);

    const hours = data.hot ? FIRST_CALL_HOURS.hot : FIRST_CALL_HOURS.normal;
    const lead = await leadsRepository.create(
      {
        clinicId: user.clinicId,
        contactId,
        sourceId: data.sourceId,
        interestedServiceIds: data.interestedServiceIds,
        message: data.message,
        hot: data.hot,
        assignedToId: data.assigneeId,
        stage: data.assigneeId ? "assigned" : "new",
        nextActionAt: data.assigneeId ? new Date(Date.now() + hours * HOUR_MS) : null,
      },
      tx,
    );
    const patientNote = existing?.patient ? ` · already patient ${existing.patient.patientNo}` : "";
    await leadsRepository.addActivity({ leadId: lead.id, actorId: user.id, activityType: "created", content: `Lead added${patientNote}` }, tx);
    await audit({ action: AUDIT_ACTIONS.LEAD_CREATED, resourceType: "lead", resourceId: lead.id, actorId: user.id, clinicId: user.clinicId }, tx);
    const origin = { clinicId: user.clinicId, actorId: user.id };
    if (data.assigneeId) {
      await outbox.notify(tx, "lead.assigned", { leadId: lead.id, leadName: existing?.fullName ?? data.fullName, assigneeId: data.assigneeId, hot: data.hot, actorName: user.name }, origin);
    } else if (data.hot) {
      await outbox.notify(tx, "lead.hot_unassigned", { leadId: lead.id, sourceName: null }, origin);
    }
    return { id: lead.id, existingPatientNo: existing?.patient?.patientNo ?? null };
  });
  outbox.publish();
  return result;
}

/** The patient behind a lead, who takes over any assessment the lead sent from the website. */
async function patientForLead(user: AuthUser, lead: LeadDetailRow, dentistId: string | null, tx: TransactionClient): Promise<string> {
  const patientId = await findOrCreatePatient(user, lead, dentistId, tx);
  if (lead.assessment) await adoptLeadAssessment(user, lead.id, patientId, tx);
  return patientId;
}

/** The contact's existing patient record, or a new one numbered like any other. */
async function findOrCreatePatient(user: AuthUser, lead: LeadDetailRow, dentistId: string | null, tx: TransactionClient): Promise<string> {
  if (lead.convertedPatient) return lead.convertedPatient.id;
  const existing = await tx.patient.findUnique({ where: { contactId: lead.contactId }, select: { id: true } });
  if (existing) return existing.id;
  assertPermission(user, "patients.create");
  const patientNo = `P-${String((await patientsRepository.maxPatientNumber(user.clinicId, tx)) + 1).padStart(4, "0")}`;
  const created = await leadsRepository.createPatientFromContact({ clinicId: user.clinicId, contactId: lead.contactId, patientNo, primaryDentistId: dentistId }, tx);
  await leadsRepository.markContactAsPatient(lead.contactId, tx);
  await audit({ action: AUDIT_ACTIONS.PATIENT_CREATED, resourceType: "patient", resourceId: created.id, actorId: user.id, clinicId: user.clinicId, metadata: { patientNo, fromLead: lead.id } }, tx);
  return created.id;
}

async function servicePrice(clinicId: string, serviceId: string, tx: TransactionClient) {
  const service = await catalogRepository.findActive(clinicId, serviceId, tx);
  if (!service) throw Errors.validation({ serviceId: ["Choose a treatment from the list"] });
  return { name: service.name, price: service.price.toNumber() };
}

/** Names of the chosen treatments, in the given order; refuses any that are no longer on the service list. */
async function treatmentNames(clinicId: string, ids: string[], tx: TransactionClient, field: string): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const found = await catalogRepository.findActiveByIds(clinicId, ids, tx);
  if (found.length !== ids.length) throw Errors.validation({ [field]: ["A treatment is no longer on the service list. Choose again."] });
  return new Map(found.map((s) => [s.id, s.name]));
}

/** The lead's treatments with `serviceId` first, so the treatment a step names becomes the main one. */
/** Makes the dentist chosen on winning the patient's attending dentist, auditing a change from an earlier one. */
async function setAttendingDentist(user: AuthUser, leadId: string, patientId: string, dentistId: string, tx: TransactionClient) {
  const patient = await tx.patient.findUniqueOrThrow({ where: { id: patientId }, select: { primaryDentistId: true } });
  if (patient.primaryDentistId === dentistId) return;
  await tx.patient.update({ where: { id: patientId }, data: { primaryDentistId: dentistId } });
  await audit(
    {
      action: AUDIT_ACTIONS.PATIENT_PRIMARY_DENTIST_CHANGED,
      resourceType: "patient",
      resourceId: patientId,
      actorId: user.id,
      clinicId: user.clinicId,
      metadata: { fromDentistId: patient.primaryDentistId, toDentistId: dentistId, fromLead: leadId },
    },
    tx,
  );
}

const withMain =(lead: LeadDetailRow, serviceId: string) => [serviceId, ...lead.services.map((s) => s.service.id).filter((id) => id !== serviceId)];

const activityTime = new Intl.DateTimeFormat("en-PH", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: CLINIC_TIME_ZONE });
const when = (d: Date) => activityTime.format(d);

export async function updateLead(user: AuthUser, rawId: unknown, input: LeadActionInput): Promise<LeadDetail> {
  assertPermission(user, "leads.update");
  const id = leadIdSchema.parse(rawId);
  const action = leadActionSchema.parse(input);
  const outbox = new NotificationOutbox();

  const result = await prisma.$transaction(async (tx) => {
    const lead = await leadsRepository.findDetail(user.clinicId, id, tx);
    if (!lead) throw Errors.notFound("lead");
    if (action.type === "reopen" ? lead.status !== "lost" : action.type !== "note" && lead.status !== "open") {
      throw Errors.conflict(action.type === "reopen" ? "Only terminated leads can be reopened." : "This lead is closed. Reopen it first.");
    }
    // A pipeline step names who handles the lead next; notes and treatment changes leave the assignee and reminders alone.
    const step = action.type !== "note" && action.type !== "set_services" ? action : null;
    if (step) await assertAssignable(user.clinicId, step.assigneeId, tx);
    if ("nextAt" in action) assertNotLongPast(action.nextAt);

    const base = step ? { assignedToId: step.assigneeId } : {};
    let data: Parameters<typeof leadsRepository.update>[1] = base;
    // New ordered treatment list when this step changes it.
    let services: string[] | null = null;
    let text: string;
    switch (action.type) {
      case "assign":
        data = { ...base, stage: "assigned", nextActionAt: action.nextAt };
        text = `Assigned · first call by ${when(action.nextAt)}`;
        break;
      case "retry":
        data = { ...base, stage: "assigned", attempts: lead.attempts + 1, nextActionAt: action.nextAt };
        text = `Call attempt ${lead.attempts + 1} · ${CALL_RESULT_TEXT[action.result]} · try again ${when(action.nextAt)}`;
        break;
      case "follow_up":
        data = { ...base, stage: "follow_up", nextActionAt: action.nextAt };
        text = `Spoke to them · ${action.reason.toLowerCase()} · call back ${when(action.nextAt)}`;
        break;
      case "book_consult": {
        const patientId = await patientForLead(user, lead, action.dentistId, tx);
        const booked = await bookInTransaction(
          user,
          { dentistId: action.dentistId, date: action.date, startMinutes: action.startMinutes, durationMinutes: action.durationMinutes, patientId, serviceIds: action.serviceId ? [action.serviceId] : [], bookingSource: "lead", notes: action.note },
          tx,
          outbox,
        );
        data = { ...base, stage: "consult_booked", nextActionAt: null, appointmentId: booked.id, convertedPatientId: patientId, convertedAt: lead.convertedPatient ? undefined : new Date() };
        if (action.serviceId) services = withMain(lead, action.serviceId);
        text = `Consult booked for ${when(clinicInstant(action.date, action.startMinutes))}`;
        break;
      }
      case "plan_sent": {
        const service = await servicePrice(user.clinicId, action.serviceId, tx);
        data = { ...base, stage: "plan_sent", nextActionAt: action.nextAt };
        services = withMain(lead, action.serviceId);
        text = `Plan sent · ${service.name} · decision follow-up ${when(action.nextAt)}`;
        break;
      }
      case "won": {
        // Current prices of the chosen treatments, including any since taken off the price list.
        if (!lead.services.length) throw Errors.validation({ serviceIds: ["Add the treatments under Interested in first"] }, "Add the treatments they want under Interested in before marking the lead won.");
        const wonValue = round2(lead.services.reduce((sum, s) => sum + s.service.price.toNumber(), 0));
        if (!(await patientsRepository.isClinicDentist(user.clinicId, action.dentistId, tx))) throw Errors.validation({ dentistId: ["Choose a dentist from the list"] });
        const patientId = await patientForLead(user, lead, action.dentistId, tx);
        await setAttendingDentist(user, lead.id, patientId, action.dentistId, tx);
        data = { ...base, status: "won", wonValue, closedAt: new Date(), closedReason: null, nextActionAt: null, convertedPatientId: patientId, convertedAt: lead.convertedPatient ? undefined : new Date() };
        text = `Won · ${lead.services.map((s) => s.service.name).join(", ")}`;
        break;
      }
      case "lost":
        data = { ...base, status: "lost", closedAt: new Date(), closedReason: action.reason, nextActionAt: null };
        text = `Terminated · ${action.reason}`;
        break;
      case "reopen":
        data = { ...base, status: "open", stage: "assigned", closedAt: null, closedReason: null, wonValue: null, nextActionAt: action.nextAt };
        text = `Reopened · call ${when(action.nextAt)}`;
        break;
      case "note":
        text = action.note;
        break;
      case "set_services": {
        const before = lead.services.map((s) => s.service);
        if (before.map((s) => s.id).join() !== action.expectedServiceIds.join()) {
          throw Errors.conflict("Someone else changed these treatments just now. Reopen the lead to see their change, then try again.", { serviceIds: ["Changed by someone else"] });
        }
        if (before.map((s) => s.id).join() === action.serviceIds.join()) throw Errors.conflict("Those treatments are already set.");
        // Only newly added treatments must be on the price list; ones it already had stay even if archived since.
        const addedIds = action.serviceIds.filter((sid) => !before.some((b) => b.id === sid));
        const names = await treatmentNames(user.clinicId, addedIds, tx, "serviceIds");
        const added = addedIds.map((sid) => names.get(sid));
        const removed = before.filter((b) => !action.serviceIds.includes(b.id)).map((b) => b.name);
        services = action.serviceIds;
        text = action.serviceIds.length
          ? ["Treatments", ...(added.length ? [`added ${added.join(", ")}`] : []), ...(removed.length ? [`removed ${removed.join(", ")}`] : []), ...(added.length || removed.length ? [] : ["reordered"])].join(" · ")
          : "Treatments cleared";
        break;
      }
    }
    if (action.type !== "note" && action.type !== "set_services") await leadsRepository.update(id, data, tx);
    if (services) await leadsRepository.setServices(id, services, tx);
    const note = step?.note ? ` · Note: ${step.note}` : "";
    await leadsRepository.addActivity({ leadId: id, actorId: user.id, activityType: action.type, content: `${text}${note}` }, tx);
    await audit({ action: AUDIT_ACTIONS.LEAD_UPDATED, resourceType: "lead", resourceId: id, actorId: user.id, clinicId: user.clinicId, metadata: { type: action.type } }, tx);

    if (step) {
      const origin = { clinicId: user.clinicId, actorId: user.id };
      // Any logged step settles the reminders for the call that was due.
      await outbox.resolve(tx, user.clinicId, "lead", id, ["lead.call_due", "lead.call_overdue"]);
      if (step.assigneeId !== lead.assignedTo?.id) {
        await outbox.notify(tx, "lead.assigned", { leadId: id, leadName: lead.contact.fullName, assigneeId: step.assigneeId, hot: lead.hot, actorName: user.name }, origin);
      }
    }

    const updated = await leadsRepository.findDetail(user.clinicId, id, tx);
    if (!updated) throw Errors.notFound("lead");
    return toDetail(updated);
  });
  outbox.publish();
  return result;
}
