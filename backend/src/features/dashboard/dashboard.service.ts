import "server-only";
import { cache } from "react";
import { addDays, clinicDateOf, clinicMinutesOf, clinicInstant, clinicToday, timeToMinutes, weekdayOf } from "@backend/config/clinic";
import { BILLING_ENABLED } from "@backend/config/features";
import { BOOKING_AHEAD_MONTHS, SLOT_MINUTES } from "@backend/features/appointments/appointment.schema";
import { clinicHours, getOpenSlots, listAppointments } from "@backend/features/appointments/appointments.service";
import { canBillingTab } from "@backend/features/billing/billing.access";
import { listConversations } from "@backend/features/messaging/messaging.service";
import { openingHoursOn } from "@backend/features/settings/settings.types";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import type { Prisma } from "@backend/generated/prisma/client";
import { round2 } from "@backend/features/billing/billing.calc";
import { billingReportsRepository } from "@backend/features/billing/reports/billing-reports.repository";
import { monthInstants, netRevenue, revenue } from "@backend/features/billing/reports/billing-reports.service";
import { addMonths } from "@backend/features/reports/reports.service";
import { assertPermission, can, recordScope, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { localityOf, type Locality } from "@backend/features/locations/localities";
import { MAX_CUSTOM_KPI_DAYS, kpiQuerySchema, scheduleQuerySchema } from "./dashboard.schema";
import { dashboardRepository } from "./dashboard.repository";
import type { ClinicKpi, ClinicKpis, DayLeadPerformance, LeadPerformance, DentistMonths, DentistSchedule, DentistToday, FrontDeskFollowUps, FrontDeskMoney, FrontDeskWeek, DentistProduction, MonthDaily, MonthLeads, MonthMoney, NavBadges, NewBooking, OwnerMonth, PatientGeography, SourceCount } from "./dashboard.types";

/** Lead activities that mean someone reached out to the lead. */
const CONTACT_ACTIVITIES = ["retry", "follow_up", "book_consult", "plan_sent", "won", "lost"] as const;
const REFERRAL_SOURCE = /referr/i;
const TREND_MONTHS = 5;
const TOP_TREATMENTS = 5;
const FOLLOW_UP_DAYS = 2;
const FOLLOW_UPS_SHOWN = 4;
const REMIND_BEFORE_MS = 86_400_000;
const NEW_BOOKING_MS = 2 * 86_400_000;
const NEW_BOOKINGS_SHOWN = 5;
const IN_CHAIR = ["in_progress", "checked_in"];
const STILL_TO_COME = ["booked", "confirmed"];
/** How far ahead "Next appointment" looks when nobody else is due today. */
const NEXT_LOOKAHEAD_DAYS = 14;
const NO_DENTIST = "No dentist set";
const PERCENT = 100;
const MS_PER_SECOND = 1000;
const DAYS_PER_WEEK = 7;
// weekdayOf counts from Sunday; adding 6 makes Monday day 0.
const DAYS_TO_MONDAY = 6;

const MS_PER_DAY = 86_400_000;
// clinicDateOf gives YYYY-MM-DD: its first 7 characters are the month, all 10 the day.
const MONTH_KEY_LENGTH = 7;
const DAY_KEY_LENGTH = 10;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / MS_PER_DAY);

const rate = (part: number, whole: number) => (whole ? round2((part / whole) * PERCENT) : null);

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Seconds from the first message of each patient turn to the clinic's next reply. */
export function replyDelays(messages: { conversationId: string; direction: string; sentAt: Date }[]): number[] {
  const delays: number[] = [];
  let conversation = "";
  let waitingSince: Date | null = null;
  for (const m of messages) {
    if (m.conversationId !== conversation) {
      conversation = m.conversationId;
      waitingSince = null;
    }
    if (m.direction === "in") waitingSince ??= m.sentAt;
    else if (waitingSince) {
      delays.push((m.sentAt.getTime() - waitingSince.getTime()) / MS_PER_SECOND);
      waitingSince = null;
    }
  }
  return delays;
}

async function windowFigures(clinicId: string, from: Date, to: Date) {
  const [leads, bookings, outcomes, contacted, messages] = await Promise.all([
    dashboardRepository.leads(clinicId, from, to),
    dashboardRepository.bookingsMade(clinicId, from, to),
    dashboardRepository.visitOutcomes(clinicId, from, to),
    dashboardRepository.contactedLeads(clinicId, from, to, CONTACT_ACTIVITIES),
    dashboardRepository.chatMessages(clinicId, from, to),
  ]);
  const countOf = (status: string) => outcomes.find((o) => o.status === status)?._count ?? 0;
  return {
    leads: leads.length,
    booked: leads.filter((l) => l.appointmentId).length,
    won: leads.filter((l) => l.status === "won").length,
    referrals: leads.filter((l) => REFERRAL_SOURCE.test(l.source?.name ?? "")).length,
    bookings,
    completed: countOf("completed"),
    noShows: countOf("no_show"),
    contacted: contacted.length,
    responseSeconds: median(replyDelays(messages)),
  };
}

type Figures = Awaited<ReturnType<typeof windowFigures>>;

function toKpis(now: Figures, before: Figures): ClinicKpi[] {
  const visits = (f: Figures) => f.completed + f.noShows;
  const kpi = (k: Omit<ClinicKpi, "lowerIsBetter"> & { lowerIsBetter?: boolean }): ClinicKpi => ({ lowerIsBetter: false, ...k });
  return [
    kpi({ key: "leads", label: "Total leads", value: now.leads, previous: before.leads, format: "count", detail: "created in the period", info: "New leads added from every source." }),
    kpi({ key: "bookings", label: "Total bookings", value: now.bookings, previous: before.bookings, format: "count", detail: "appointments booked in the period", info: "Appointments created in the period, by any channel, excluding cancelled ones." }),
    kpi({
      key: "booking-rate",
      label: "Booking rate",
      value: rate(now.booked, now.leads),
      previous: rate(before.booked, before.leads),
      format: "percent",
      detail: `${now.booked} of ${now.leads} leads booked a visit`,
      info: "Share of the period's new leads that booked an appointment.",
    }),
    kpi({
      key: "conversion",
      label: "Lead conversion",
      value: rate(now.won, now.leads),
      previous: rate(before.won, before.leads),
      format: "percent",
      detail: `${now.won} of ${now.leads} leads became patients`,
      info: "Share of the period's new leads marked won (accepted treatment).",
    }),
    kpi({
      key: "no-show",
      label: "No-show rate",
      value: rate(now.noShows, visits(now)),
      previous: rate(before.noShows, visits(before)),
      format: "percent",
      lowerIsBetter: true,
      detail: `${now.noShows} of ${visits(now)} completed + no-show visits`,
      info: "No-shows out of appointments that were either completed or missed.",
    }),
    kpi({
      key: "response",
      label: "Response time",
      value: now.responseSeconds,
      previous: before.responseSeconds,
      format: "seconds",
      lowerIsBetter: true,
      detail: "median first reply to a patient message",
      info: "Median time from a patient's message to the clinic's next reply, by staff or Mia.",
    }),
    kpi({ key: "referrals", label: "Referrals", value: now.referrals, previous: before.referrals, format: "count", detail: "leads referred by an existing patient", info: "New leads whose source is Referral." }),
    kpi({ key: "contacted", label: "Leads contacted", value: now.contacted, previous: before.contacted, format: "count", detail: "leads called or followed up", info: "Leads with at least one call, follow-up or outcome logged in the period." }),
  ];
}

/** Leading indicators for the last `days` days, each compared with the `days` before. */
/** The dashboard period picked at the top: the last 7/30/90 days, or a custom range. */
export function kpiWindow(rawQuery: unknown, today = clinicToday()) {
  const query = kpiQuerySchema.parse(rawQuery);
  // A custom range is used only when it is complete, in order, not in the future and not too long.
  const custom =
    query.from && query.to && query.from <= query.to && query.to <= today && daysBetween(query.from, query.to) < MAX_CUSTOM_KPI_DAYS ? { from: query.from, to: query.to } : null;
  return { custom: custom !== null, first: custom?.from ?? addDays(today, 1 - query.days), last: custom?.to ?? today };
}

export async function getClinicKpis(user: AuthUser, rawQuery: unknown): Promise<ClinicKpis> {
  if (!can(user, "dashboards.owner") && !can(user, "dashboards.frontdesk")) throw Errors.forbidden();
  const { custom, first, last } = kpiWindow(rawQuery);
  const days = daysBetween(first, last) + 1;
  const [now, before] = await Promise.all([
    windowFigures(user.clinicId, clinicInstant(first), clinicInstant(addDays(last, 1))),
    windowFigures(user.clinicId, clinicInstant(addDays(first, -days)), clinicInstant(first)),
  ]);
  return { days, custom, from: first, to: last, kpis: toKpis(now, before) };
}

/** The clinic's name for the dashboard PDF, to the same roles that see the dashboard KPIs. */
export async function getDashboardClinicName(user: AuthUser): Promise<string> {
  if (!can(user, "dashboards.owner") && !can(user, "dashboards.frontdesk")) throw Errors.forbidden();
  const clinic = await settingsRepository.findClinicSettings(user.clinicId);
  return clinic?.name ?? "";
}

/** One database-side SUM per month; no invoice rows are loaded. */
async function monthMoney(clinicId: string, month: string): Promise<MonthMoney> {
  const { from, to } = monthInstants(month);
  const billed = await billingReportsRepository.billedTotals(clinicId, from, to);
  return { month, revenue: netRevenue(billed._sum.grandTotal?.toNumber() ?? 0, billed._sum.taxTotal?.toNumber() ?? 0) };
}

type VisitRow = Awaited<ReturnType<typeof dashboardRepository.completedVisits>>[number];
type DentistInvoiceRow = Awaited<ReturnType<typeof dashboardRepository.invoicesByDentist>>[number];

/** Visits and revenue (billed less VAT, as in the P&L) per dentist. */
function production(visits: VisitRow[], invoices: DentistInvoiceRow[]): DentistProduction[] {
  const rows = new Map<string, DentistProduction>();
  const row = (name: string) => {
    const existing = rows.get(name);
    if (existing) return existing;
    const created = { name, visits: 0, revenue: 0 };
    rows.set(name, created);
    return created;
  };
  for (const v of visits) row(v.dentist?.fullName ?? NO_DENTIST).visits++;
  for (const i of invoices) {
    const r = row(i.appointment?.dentist?.fullName ?? NO_DENTIST);
    r.revenue = round2(r.revenue + i.grandTotal.toNumber() - i.taxTotal.toNumber());
  }
  return [...rows.values()].sort((a, b) => b.revenue - a.revenue || b.visits - a.visits);
}

/** Net revenue for the last few months, ending with `month`. */
function moneyTrend(clinicId: string, month: string): Promise<MonthMoney[]> {
  return Promise.all(Array.from({ length: TREND_MONTHS }, (_, i) => monthMoney(clinicId, addMonths(month, i + 1 - TREND_MONTHS))));
}

/** Front desk dashboards show the money trend and top treatments; the Billing reports tab also grants them. */
export const seesClinicMoney = (user: AuthUser) => canBillingTab(user, "reports") || (can(user, "dashboards.frontdesk") && can(user, "billing.read"));

/** The monthly net revenue trend plus this month's top treatments by revenue. */
export async function getFrontDeskMoney(user: AuthUser): Promise<FrontDeskMoney> {
  if (!seesClinicMoney(user)) throw Errors.forbidden();
  const month = clinicToday().slice(0, 7);
  const [trend, report] = await Promise.all([moneyTrend(user.clinicId, month), revenue(user.clinicId, month)]);
  return { trend, topTreatments: report.byService.slice(0, TOP_TREATMENTS) };
}

/** This week at the front desk: appointments Monday to Sunday and new leads so far, against the same days last week. */
export async function getFrontDeskWeek(user: AuthUser): Promise<FrontDeskWeek> {
  assertPermission(user, "dashboards.frontdesk");
  const today = clinicToday();
  const monday = addDays(today, -((weekdayOf(today) + DAYS_TO_MONDAY) % DAYS_PER_WEEK));
  const canLeads = can(user, "leads.read");
  const [appointments, newLeads, newLeadsLastWeek] = await Promise.all([
    can(user, "appointments.read") ? dashboardRepository.statusCounts(user.clinicId, undefined, clinicInstant(monday), clinicInstant(addDays(monday, DAYS_PER_WEEK))) : null,
    canLeads ? dashboardRepository.leadCount(user.clinicId, clinicInstant(monday), clinicInstant(addDays(today, 1))) : null,
    canLeads ? dashboardRepository.leadCount(user.clinicId, clinicInstant(addDays(monday, -DAYS_PER_WEEK)), clinicInstant(addDays(today, 1 - DAYS_PER_WEEK))) : null,
  ]);
  return {
    appointments: appointments ? appointments.filter((r) => r.status !== "cancelled").reduce((n, r) => n + r._count, 0) : null,
    newLeads,
    newLeadsLastWeek,
  };
}

/** This month's money, visits and dentist production, with a short monthly trend. */
export async function getOwnerMonth(user: AuthUser): Promise<OwnerMonth> {
  assertPermission(user, "dashboards.owner");
  // While billing is off the owner still gets visit counts, with no money in them.
  if (BILLING_ENABLED) assertPermission(user, "billing.read");
  const month = clinicToday().slice(0, 7);
  const { from, to } = monthInstants(month);
  const [trend, visits, invoices] = await Promise.all([
    BILLING_ENABLED ? moneyTrend(user.clinicId, month) : [],
    dashboardRepository.completedVisits(user.clinicId, from, to),
    BILLING_ENABLED ? dashboardRepository.invoicesByDentist(user.clinicId, from, to) : [],
  ]);
  return { month, trend, visits: visits.length, patientsSeen: new Set(visits.map((v) => v.patientId)).size, team: production(visits, invoices) };
}

const daysInMonth = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
const dayIndex = (instant: Date) => Number(clinicDateOf(instant).slice(8, 10)) - 1;

/** Net revenue (before VAT) and completed visits for each day of a month. */
function monthDaily(month: string, invoices: { issuedAt: Date; grandTotal: Prisma.Decimal; taxTotal: Prisma.Decimal }[], visits: { startsAt: Date }[]): MonthDaily {
  const revenue = Array.from({ length: daysInMonth(month) }, () => 0);
  const counts = [...revenue];
  for (const inv of invoices) revenue[dayIndex(inv.issuedAt)] = round2(revenue[dayIndex(inv.issuedAt)] + inv.grandTotal.toNumber() - inv.taxTotal.toNumber());
  for (const v of visits) counts[dayIndex(v.startsAt)] += 1;
  return { month, revenue, visits: counts };
}

/** Dentists see their own production; clinic-wide viewers need billing access. Nobody sees it while billing is off. */
export const seesDentistMoney = (user: AuthUser) => BILLING_ENABLED && (recordScope(user).assigneeId !== undefined || can(user, "billing.read"));

function dentistScope(user: AuthUser) {
  assertPermission(user, "dashboards.dentist");
  assertPermission(user, "appointments.read");
  const dentistId = recordScope(user).assigneeId;
  return { dentistId, ownOnly: dentistId !== undefined };
}

/** Today for the dentist dashboard: the list, this week's bookings and who is in the chair. Cached per request. */
export const getDentistToday = cache(async (user: AuthUser, now: Date = new Date()): Promise<DentistToday> => {
  const { dentistId, ownOnly } = dentistScope(user);
  const today = clinicToday(now);
  const monday = addDays(today, -((weekdayOf(today) + DAYS_TO_MONDAY) % DAYS_PER_WEEK));
  const [list, ahead, week] = await Promise.all([
    listAppointments(user, { from: today, to: today }),
    listAppointments(user, { from: addDays(today, 1), to: addDays(today, NEXT_LOOKAHEAD_DAYS) }),
    dashboardRepository.statusCounts(user.clinicId, dentistId, clinicInstant(monday), clinicInstant(addDays(monday, DAYS_PER_WEEK))),
  ]);
  const chairRow = list.find((a) => IN_CHAIR.includes(a.status));
  const lastVisit = chairRow ? await dashboardRepository.lastVisit(user.clinicId, chairRow.patient.id, clinicInstant(today)) : null;
  const count = (statuses: string[]) => week.filter((r) => statuses.includes(r.status)).reduce((n, r) => n + r._count, 0);
  return {
    ownOnly,
    date: today,
    today: list,
    week: { booked: count(["booked", "confirmed", "checked_in", "in_progress", "completed"]), toConfirm: count(["booked"]) },
    inChair: chairRow ? { appointment: chairRow, lastVisit: lastVisit && { at: lastVisit.startsAt, service: lastVisit.service?.name ?? null } } : null,
    nextLater: ahead.find((a) => STILL_TO_COME.includes(a.status)) ?? null,
    nowMinutes: clinicMinutesOf(now),
  };
});

/** Upcoming appointments booked for the dentist in the last two days, newest booking first. */
export async function getDentistBookings(user: AuthUser, now = new Date()): Promise<NewBooking[]> {
  const { dentistId } = dentistScope(user);
  const rows = await dashboardRepository.recentBookings(user.clinicId, dentistId, new Date(now.getTime() - NEW_BOOKING_MS), now, NEW_BOOKINGS_SHOWN);
  return rows.map((r) => ({
    id: r.id,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    patientName: r.patient.contact.fullName,
    serviceName: r.service?.name ?? null,
    bookingSource: r.bookingSource,
    bookedAt: r.createdAt,
    bookedBy: r.createdBy?.fullName ?? null,
  }));
}

/** Production and visits per day for this month and last; revenue only for the dentist's own work or billing staff. */
export const getDentistMonths = cache(async (user: AuthUser, now: Date = new Date()): Promise<DentistMonths> => {
  const { dentistId, ownOnly } = dentistScope(user);
  const showsRevenue = seesDentistMoney(user);
  const today = clinicToday(now);
  const month = today.slice(0, 7);
  const lastMonth = addMonths(month, -1);
  const thisRange = monthInstants(month);
  const lastRange = monthInstants(lastMonth);
  const noInvoices = Promise.resolve([]);
  const [thisInvoices, lastInvoices, thisVisits, lastVisits] = await Promise.all([
    showsRevenue ? dashboardRepository.dentistInvoices(user.clinicId, dentistId, thisRange.from, thisRange.to) : noInvoices,
    showsRevenue ? dashboardRepository.dentistInvoices(user.clinicId, dentistId, lastRange.from, lastRange.to) : noInvoices,
    dashboardRepository.completedStarts(user.clinicId, dentistId, thisRange.from, thisRange.to),
    dashboardRepository.completedStarts(user.clinicId, dentistId, lastRange.from, lastRange.to),
  ]);
  return {
    ownOnly,
    showsRevenue,
    dayOfMonth: Number(today.slice(8, 10)),
    thisMonth: monthDaily(month, thisInvoices, thisVisits),
    lastMonth: monthDaily(lastMonth, lastInvoices, lastVisits),
  };
});

/** Clinic-local dates with appointments, from the start of this month through the booking window. */
export async function getDentistBusyDays(user: AuthUser, now = new Date()): Promise<string[]> {
  const { dentistId } = dentistScope(user);
  const today = clinicToday(now);
  const rows = await dashboardRepository.bookedStarts(user.clinicId, dentistId, monthInstants(today.slice(0, 7)).from, clinicInstant(addMonths(today, BOOKING_AHEAD_MONTHS)));
  return [...new Set(rows.map((b) => clinicDateOf(b.startsAt)))].sort();
}

/** The schedule card: appointments in the range shown, plus opening hours and open slots for the anchor day. */
export async function getDentistSchedule(user: AuthUser, rawQuery: unknown, now = new Date()): Promise<DentistSchedule> {
  const { dentistId, ownOnly } = dentistScope(user);
  const { date, from, to } = scheduleQuerySchema.parse(rawQuery);
  const [appointments, hours, openSlots] = await Promise.all([
    listAppointments(user, { from, to }),
    clinicHours(user.clinicId),
    dentistId ? getOpenSlots(user, { dentistId, date, durationMinutes: SLOT_MINUTES }) : Promise.resolve([]),
  ]);
  const open = openingHoursOn(hours, date);
  return {
    ownOnly,
    date,
    isToday: date === clinicToday(now),
    appointments,
    hours: open && !open.closed ? { open: timeToMinutes(open.open), close: timeToMinutes(open.close) } : null,
    openSlots,
    nowMinutes: clinicMinutesOf(now),
  };
}

/** Side menu counts: Mia drafts waiting for approval, lead calls due today, chats waiting for a reply. */
export async function getNavBadges(user: AuthUser): Promise<NavBadges> {
  const endOfToday = clinicInstant(addDays(clinicToday(), 1));
  const [crwdforce, leads, conversations] = await Promise.all([
    can(user, "crwdforce.read") ? dashboardRepository.pendingDrafts(user.clinicId) : undefined,
    can(user, "leads.read") ? dashboardRepository.dueLeads(user.clinicId, endOfToday) : undefined,
    can(user, "messaging.read") ? listConversations(user, { status: "open" }) : undefined,
  ]);
  return { crwdforce, leads, messaging: conversations?.filter((c) => c.needsReply).length };
}

/** Appointments in the next two days still waiting for the patient to confirm; the reminder is due a day before. */
export async function getFrontDeskFollowUps(user: AuthUser, now = new Date()): Promise<FrontDeskFollowUps> {
  assertPermission(user, "dashboards.frontdesk");
  const today = clinicToday();
  const upcoming = await listAppointments(user, { from: today, to: addDays(today, FOLLOW_UP_DAYS) });
  const items = upcoming
    .filter((a) => a.status === "booked" && a.startsAt > now)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map((a) => {
      const remindAt = new Date(a.startsAt.getTime() - REMIND_BEFORE_MS);
      return { appointmentId: a.id, patientName: a.patient.name, serviceName: a.service?.name ?? null, startsAt: a.startsAt, remindAt, overdue: remindAt <= now };
    });
  return { items: items.slice(0, FOLLOW_UPS_SHOWN), total: items.length, overdue: items.filter((i) => i.overdue).length };
}

/** Counts dates per clinic-local month (YYYY-MM), or per day (YYYY-MM-DD) with keyLength 10; nulls are skipped. */
function tally(dates: (Date | null)[], keyLength = MONTH_KEY_LENGTH) {
  const counts = new Map<string, number>();
  for (const d of dates) {
    if (!d) continue;
    const key = clinicDateOf(d).slice(0, keyLength);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Leads created, won (became patients) and terminated per clinic day of the dashboard period, each counted on the date it happened. */
export async function getLeadPerformance(user: AuthUser, rawQuery: unknown): Promise<LeadPerformance> {
  assertPermission(user, "dashboards.owner");
  assertPermission(user, "leads.read");
  const { custom, first: from, last: to } = kpiWindow(rawQuery);
  const start = clinicInstant(from);
  const end = clinicInstant(addDays(to, 1));
  const rows = await dashboardRepository.leadOutcomes(user.clinicId, start, end);
  const within = (d: Date | null): d is Date => d !== null && d >= start && d < end;
  const closedAs = (status: string) => rows.filter((r) => r.status === status && within(r.closedAt)).map((r) => r.closedAt);
  const created = tally(rows.filter((r) => within(r.createdAt)).map((r) => r.createdAt), DAY_KEY_LENGTH);
  const converted = tally(closedAs("won"), DAY_KEY_LENGTH);
  const terminated = tally(closedAs("lost"), DAY_KEY_LENGTH);
  const days: DayLeadPerformance[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    days.push({ date, total: created.get(date) ?? 0, converted: converted.get(date) ?? 0, terminated: terminated.get(date) ?? 0 });
  }
  return { from, to, custom, days };
}

/** Leads created and leads won per clinic month, over the same months as the revenue trend. */
export async function getLeadTrend(user: AuthUser): Promise<MonthLeads[]> {
  assertPermission(user, "leads.read");
  const month = clinicToday().slice(0, 7);
  const months = Array.from({ length: TREND_MONTHS }, (_, i) => addMonths(month, i + 1 - TREND_MONTHS));
  const [created, won] = await dashboardRepository.leadDates(user.clinicId, monthInstants(months[0]).from, monthInstants(month).to);
  const createdBy = tally(created.map((l) => l.createdAt));
  const wonBy = tally(won.map((l) => l.closedAt));
  return months.map((m) => ({ month: m, created: createdBy.get(m) ?? 0, won: wonBy.get(m) ?? 0 }));
}

/** A place outside Metro Manila with fewer patients than this is not shown on its own, so no patient can be singled out. */
export const MIN_SHOWN_PATIENTS = 3;

interface PlaceCount {
  locality: Locality;
  count: number;
  noVisit: number;
  leads: number;
}

type CityRow = { contact: { city: string | null; cityPsgc: string | null } };

/** Patients and open leads per place, plus patients outside Metro Manila with no city and those with no location at all. */
function tallyOrigins(visited: CityRow[], noVisit: CityRow[], leads: CityRow[] = []) {
  const places = new Map<string, PlaceCount>();
  const placeOf = (locality: Locality) => {
    const place = places.get(locality.psgc) ?? { locality, count: 0, noVisit: 0, leads: 0 };
    places.set(locality.psgc, place);
    return place;
  };
  let outsideUnspecified = 0;
  let unknown = 0;
  let leadsInside = 0;
  let leadsUnplaced = 0;
  const rows = [...visited.map((r) => ({ ...r, waiting: 0 })), ...noVisit.map((r) => ({ ...r, waiting: 1 }))];
  for (const { contact, waiting } of rows) {
    const locality = localityOf(contact);
    if (locality) {
      const place = placeOf(locality);
      place.count += 1;
      place.noVisit += waiting;
    } else if (contact.city?.trim()) outsideUnspecified += 1;
    else unknown += 1;
  }
  for (const { contact } of leads) {
    const locality = localityOf(contact);
    if (!locality) {
      leadsUnplaced += 1;
      continue;
    }
    placeOf(locality).leads += 1;
    if (locality.inside) leadsInside += 1;
  }
  return { places: [...places.values()], outsideUnspecified, unknown, all: rows.length, noVisit: noVisit.length, leads: leads.length, leadsInside, leadsUnplaced };
}

/** Small places outside Metro Manila (every Metro Manila city is listed); when only one would be withheld the next smallest goes too, so the combined total never names a single place. */
function withheldPlaces(places: PlaceCount[]): Set<PlaceCount> {
  const outside = places.filter((p) => !p.locality.inside).sort((a, b) => a.count + a.leads - (b.count + b.leads));
  const withheld = new Set(outside.filter((p) => p.count + p.leads < MIN_SHOWN_PATIENTS));
  if (withheld.size === 1 && outside.length > 1) withheld.add(outside[1]);
  return withheld;
}

const sumCounts = (places: PlaceCount[], field: "count" | "leads" = "count") => places.reduce((sum, p) => sum + p[field], 0);

/** Unique patients by home city, those with a completed visit in the dashboard period and those registered with none yet, plus open leads created in the period, with small places withheld server-side. */
export async function getPatientGeography(user: AuthUser, rawQuery: unknown): Promise<PatientGeography> {
  assertPermission(user, "dashboards.owner");
  assertPermission(user, "patients.read");
  const { custom, first, last } = kpiWindow(rawQuery);
  const days = daysBetween(first, last) + 1;
  const scope = recordScope(user);
  const [start, end, previousStart] = [clinicInstant(first), clinicInstant(addDays(last, 1)), clinicInstant(addDays(first, -days))];
  // Leads belong to no dentist, so only users who see every record and may read leads get them.
  const withLeads = !scope.assigneeId && can(user, "leads.read");
  const [visitedNow, waitingNow, visitedBefore, waitingBefore, leadsNow] = await Promise.all([
    dashboardRepository.visitedPatientCities(scope, start, end),
    dashboardRepository.noVisitPatientCities(scope, end),
    dashboardRepository.visitedPatientCities(scope, previousStart, start),
    dashboardRepository.noVisitPatientCities(scope, start),
    withLeads ? dashboardRepository.openLeadCities(scope.clinicId, start, end) : [],
  ]);
  const now = tallyOrigins(visitedNow, waitingNow, leadsNow);
  const before = tallyOrigins(visitedBefore, waitingBefore);
  const previousBy = new Map(before.places.map((p) => [p.locality.psgc, p.count]));
  const withheld = withheldPlaces(now.places);
  const hidden = now.places.filter((p) => withheld.has(p));
  const inside = sumCounts(now.places.filter((p) => p.locality.inside));
  const locations = now.places
    .filter((p) => !withheld.has(p))
    .sort((a, b) => b.count - a.count || b.leads - a.leads || a.locality.name.localeCompare(b.locality.name))
    .map(({ locality, count, noVisit, leads }) => {
      const previous = previousBy.get(locality.psgc) ?? 0;
      const { psgc, name, province, regionName, lon, lat } = locality;
      return { psgc, name, province, regionName, inside: locality.inside, lon, lat, count, noVisit, leads, previous: previous >= MIN_SHOWN_PATIENTS ? previous : null };
    });
  return {
    days,
    custom,
    from: first,
    to: last,
    totals: { all: now.all, allPrevious: before.all, noVisit: now.noVisit, inside, outside: now.all - inside - now.unknown, outsideUnspecified: now.outsideUnspecified, unknown: now.unknown, leads: now.leads, leadsInside: now.leadsInside, leadsUnplaced: now.leadsUnplaced },
    combined: { inside: sumCounts(hidden.filter((p) => p.locality.inside)), outside: sumCounts(hidden.filter((p) => !p.locality.inside)), leads: sumCounts(hidden, "leads") },
    locations,
  };
}

/** How this month's bookings came in (front desk, phone, walk-in, online, lead), most common first. */
export async function getBookingMix(user: AuthUser): Promise<SourceCount[]> {
  assertPermission(user, "appointments.read");
  const { from, to } = monthInstants(clinicToday().slice(0, 7));
  const rows = await dashboardRepository.bookingSources(user.clinicId, from, to);
  return rows.map((r) => ({ source: r.bookingSource, count: r._count })).sort((a, b) => b.count - a.count);
}

