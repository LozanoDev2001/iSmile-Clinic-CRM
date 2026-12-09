import "server-only";
import { addDays, clinicDateOf, clinicInstant, clinicMinutesOf, clinicToday, timeToMinutes } from "@backend/config/clinic";
import { clinicHours } from "@backend/features/appointments/appointments.service";
import { round2 } from "@backend/features/billing/billing.calc";
import { isMiaConnected } from "@backend/features/crwdforce/crwdforce.claude";
import { PAYMENT_METHODS } from "@backend/features/billing/billing.schema";
import { openingHoursOn, type OpeningHours } from "@backend/features/settings/settings.types";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { bucketIndex, chartBuckets, chartUnit, compareRange, daysIn, resolveRange, type DateRange } from "./reports.period";
import { reportsRepository } from "./reports.repository";
import { MAX_RANGE_DAYS, reportFiltersSchema } from "./reports.schema";
import type { ChannelRow, MiaImpact, OverviewKpi, OverviewReport, ReportFilterOptions, ReportFilters, RevenuePoint, SourceRow, UtilisationRow } from "./reports.types";
import { BILLING_ENABLED } from "@backend/config/features";

/** Assumed staff minutes saved per chat reply Mia drafted and staff sent; shown with every estimate that uses it. */
export const MIA_CHAT_MINUTES = 4;
/** Utilisation below or above these percentages is flagged as under-used or very busy. */
export const LOW_UTILISATION = 40;
export const HIGH_UTILISATION = 85;
const MINUTES_PER_HOUR = 60;
const DIRECT = "Direct (walk-in, call, referral)";
const CANCELLED = "cancelled";
const NO_SHOW = "no_show";

/** Metric definitions, shown as tooltips so every figure says how it was worked out. */
export const KPI_DEFINITIONS = {
  revenue: "Invoices issued in the period, after discounts and without VAT. Cancelled invoices are left out.",
  collections: "Posted payments received in the period, by any method. Matches Billing › Collections.",
  receivables: "What is still unpaid today on invoices issued in the period: amount due, less the HMO share and payments applied.",
  new_patients: "Patient files created in the period.",
  returning_patients: "Patients with a completed visit in the period who had also completed a visit before it.",
  appointments: "Appointments starting in the period, cancelled ones left out.",
  completion_rate: "Completed ÷ appointments that have already started in the period (cancelled left out) × 100.",
  no_show_rate: "No-shows ÷ appointments that have already started in the period (cancelled left out) × 100.",
} as const;

type InvoiceRow = Awaited<ReturnType<typeof reportsRepository.overviewInvoices>>[number];
type PaymentRow = Awaited<ReturnType<typeof reportsRepository.overviewPayments>>[number];
type AppointmentRow = Awaited<ReturnType<typeof reportsRepository.overviewAppointments>>[number];

/** The filters that narrow records, resolved once per report. */
interface Scope {
  dentistId?: string;
  serviceId?: string;
  method?: string;
  /** Set when filtering by source: only these patients count. */
  patients?: Set<string>;
}

const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));
const pct = (part: number, whole: number) => (whole ? round2((part / whole) * 100) : null);
const instants = (r: DateRange) => ({ from: clinicInstant(r.from), to: clinicInstant(addDays(r.to, 1)) });

const invoiceDentist = (i: { dentistId: string | null; appointment: { dentistId: string | null } | null }) => i.dentistId ?? i.appointment?.dentistId ?? null;
const paidOn = (i: InvoiceRow) => sum(i.paymentAllocations.filter((a) => a.payment.status === "posted").map((a) => a.amount.toNumber()));
const outstandingOn = (i: InvoiceRow) => Math.max(0, round2(i.grandTotal.toNumber() - i.hmoDue.toNumber() - paidOn(i)));
const netSales = (i: InvoiceRow) => i.grandTotal.toNumber() - i.taxTotal.toNumber();

function invoiceMatches(i: InvoiceRow, s: Scope) {
  if (i.status === "void") return false;
  if (s.dentistId && invoiceDentist(i) !== s.dentistId) return false;
  if (s.serviceId && !i.invoiceItems.some((it) => it.serviceId === s.serviceId)) return false;
  return !s.patients || s.patients.has(i.patientId);
}

/** A payment's amount, or with a dentist/service filter only the part applied to matching invoices. */
function collected(p: PaymentRow, s: Scope) {
  if (s.method && p.method !== s.method) return 0;
  if (s.patients && (!p.patientId || !s.patients.has(p.patientId))) return 0;
  if (!s.dentistId && !s.serviceId) return p.amount.toNumber();
  return sum(
    p.paymentAllocations
      .filter((a) => (!s.dentistId || invoiceDentist(a.invoice) === s.dentistId) && (!s.serviceId || a.invoice.invoiceItems.some((it) => it.serviceId === s.serviceId)))
      .map((a) => a.amount.toNumber()),
  );
}

function appointmentMatches(a: AppointmentRow, s: Scope) {
  if (s.dentistId && a.dentistId !== s.dentistId) return false;
  if (s.serviceId && !a.services.some((x) => x.serviceId === s.serviceId)) return false;
  return !s.patients || s.patients.has(a.patientId);
}

const hoursOf = (a: { startsAt: Date; endsAt: Date }) => (a.endsAt.getTime() - a.startsAt.getTime()) / 3_600_000;

/** Everything one period contributes to the KPIs and charts. */
async function periodData(clinicId: string, range: DateRange, s: Scope) {
  const { from, to } = instants(range);
  const [invoices, payments, appointments, newPatients] = await Promise.all([
    reportsRepository.overviewInvoices(clinicId, from, to),
    reportsRepository.overviewPayments(clinicId, from, to),
    reportsRepository.overviewAppointments(clinicId, from, to),
    reportsRepository.overviewNewPatients(clinicId, from, to),
  ]);
  const inv = invoices.filter((i) => invoiceMatches(i, s));
  const appts = appointments.filter((a) => appointmentMatches(a, s));
  const patients = newPatients.filter((p) => (!s.dentistId || p.primaryDentistId === s.dentistId) && (!s.patients || s.patients.has(p.id)));

  const seenInPeriod = [...new Set(appts.filter((a) => a.status === "completed").map((a) => a.patientId))];
  const seenBefore = await reportsRepository.patientsSeenBefore(clinicId, seenInPeriod, from);
  // Only appointments that have started can be completed or missed.
  const cutoff = new Date(Math.min(to.getTime(), Date.now()));
  const eligible = appts.filter((a) => a.status !== CANCELLED && a.startsAt < cutoff);

  return {
    invoices: inv,
    payments,
    appointments: appts,
    newPatients: patients,
    figures: {
      revenue: sum(inv.map(netSales)),
      collections: sum(payments.map((p) => collected(p, s))),
      receivables: sum(inv.map(outstandingOn)),
      new_patients: patients.length,
      returning_patients: seenInPeriod.filter((id) => seenBefore.has(id)).length,
      appointments: appts.filter((a) => a.status !== CANCELLED).length,
      completion_rate: pct(eligible.filter((a) => a.status === "completed").length, eligible.length),
      no_show_rate: pct(eligible.filter((a) => a.status === NO_SHOW).length, eligible.length),
    },
  };
}

type PeriodData = Awaited<ReturnType<typeof periodData>>;
type Figures = PeriodData["figures"];

const KPI_META: { key: keyof Figures; label: string; format: OverviewKpi["format"]; better: OverviewKpi["better"]; href: string | null }[] = [
  { key: "revenue", label: "Total revenue", format: "peso", better: "up", href: "/reports?tab=sales" },
  { key: "collections", label: "Total collections", format: "peso", better: "up", href: "/billing?tab=collections" },
  { key: "receivables", label: "Outstanding receivables", format: "peso", better: "down", href: "/billing?tab=invoices&filter=unpaid" },
  { key: "new_patients", label: "New patients", format: "count", better: "up", href: "/patients" },
  { key: "returning_patients", label: "Returning patients", format: "count", better: "up", href: "/patients" },
  { key: "appointments", label: "Total appointments", format: "count", better: "up", href: "/calendar" },
  { key: "completion_rate", label: "Completion rate", format: "percent", better: "up", href: "/calendar" },
  { key: "no_show_rate", label: "No-show rate", format: "percent", better: "down", href: "/calendar" },
];

function revenueSeries(range: DateRange, previous: DateRange, now: PeriodData, before: PeriodData, s: Scope): RevenuePoint[] {
  const buckets = chartBuckets(range);
  const prevBuckets = chartBuckets(previous);
  const points = buckets.map((b) => ({ key: b.key, from: b.from, to: b.to, billed: 0, collected: 0, outstanding: 0, previousBilled: 0 }));
  for (const i of now.invoices) {
    const k = bucketIndex(buckets, clinicDateOf(i.issuedAt));
    if (k < 0) continue;
    points[k].billed += i.grandTotal.toNumber();
    points[k].outstanding += outstandingOn(i);
  }
  for (const p of now.payments) {
    const k = bucketIndex(buckets, clinicDateOf(p.receivedAt));
    if (k >= 0) points[k].collected += collected(p, s);
  }
  for (const i of before.invoices) {
    const k = bucketIndex(prevBuckets, clinicDateOf(i.issuedAt));
    if (k >= 0 && k < points.length) points[k].previousBilled += i.grandTotal.toNumber();
  }
  return points.map((p) => ({ ...p, billed: round2(p.billed), collected: round2(p.collected), outstanding: round2(p.outstanding), previousBilled: round2(p.previousBilled) }));
}

const isAfterHours = (hours: OpeningHours[], at: Date) => {
  const day = openingHoursOn(hours, clinicDateOf(at));
  if (!day || day.closed) return true;
  const minute = clinicMinutesOf(at);
  return minute < timeToMinutes(day.open) || minute >= timeToMinutes(day.close);
};

type MessageRow = Awaited<ReturnType<typeof reportsRepository.messages>>[number];

/** Average minutes from a patient's first unanswered message to the clinic's next reply in the same chat, or null with no replies. */
export function averageReplyMinutes(messages: MessageRow[]): number | null {
  const waits: number[] = [];
  let waiting: { conversationId: string; since: Date } | null = null;
  for (const m of messages) {
    if (waiting && waiting.conversationId !== m.conversationId) waiting = null;
    if (m.direction === "in" && !waiting) waiting = { conversationId: m.conversationId, since: m.sentAt };
    if (m.direction === "out" && waiting) {
      waits.push((m.sentAt.getTime() - waiting.since.getTime()) / 60_000);
      waiting = null;
    }
  }
  return waits.length ? round2(sum(waits) / waits.length) : null;
}

async function miaImpact(clinicId: string, range: DateRange, hours: OpeningHours[]): Promise<MiaImpact> {
  const { from, to } = instants(range);
  const [drafts, messages] = await Promise.all([reportsRepository.miaDrafts(clinicId, from, to), reportsRepository.messages(clinicId, from, to)]);
  const inRange = (d: Date | null) => !!d && d >= from && d < to;
  const sent = drafts.filter((d) => d.status === "used" && inRange(d.decidedAt)).length;

  const inbound = messages.filter((m) => m.direction === "in");
  return {
    metrics: [
      { label: "Chat replies Mia drafted", value: drafts.filter((d) => inRange(d.createdAt)).length, format: "count", kind: "measured" },
      { label: "Mia replies sent by staff", value: sent, format: "count", kind: "measured" },
      { label: "Chats handed to staff", value: drafts.filter((d) => inRange(d.createdAt) && d.handover).length, format: "count", kind: "measured" },
      { label: "After-hours messages", value: inbound.filter((m) => isAfterHours(hours, m.sentAt)).length, format: "count", kind: "measured" },
      { label: "Average reply time", value: averageReplyMinutes(messages), format: "minutes", kind: "measured" },
      { label: "Staff hours saved", value: round2((sent * MIA_CHAT_MINUTES) / MINUTES_PER_HOUR), format: "hours", kind: "estimate" },
    ],
    unavailable: ["Calls answered (no call records yet)", "Appointments booked by Mia (bookings are not tagged by who made them)", "Revenue from Mia bookings"],
    assumption: `Staff hours saved is an estimate: ${MIA_CHAT_MINUTES} minutes for each Mia reply staff sent.`,
    connected: isMiaConnected(),
  };
}

function sourceRows(now: PeriodData, leads: Awaited<ReturnType<typeof reportsRepository.leadsBySource>>): SourceRow[] {
  const sourceOf = new Map(now.newPatients.map((p) => [p.id, p.leads[0]?.source?.name ?? DIRECT]));
  const total = now.newPatients.length;
  const rows = new Map<string, SourceRow>();
  for (const label of sourceOf.values()) {
    const row = rows.get(label) ?? { label, patients: 0, share: 0, revenue: 0, conversion: null };
    row.patients += 1;
    rows.set(label, row);
  }
  for (const i of now.invoices) {
    const row = rows.get(sourceOf.get(i.patientId) ?? "");
    if (row) row.revenue = round2(row.revenue + netSales(i));
  }
  for (const row of rows.values()) {
    const fromSource = leads.filter((l) => (l.source?.name ?? DIRECT) === row.label);
    row.share = pct(row.patients, total) ?? 0;
    row.conversion = pct(fromSource.filter((l) => l.status === "won").length, fromSource.length);
  }
  return [...rows.values()].sort((a, b) => b.patients - a.patients);
}

function channelRows(appointments: AppointmentRow[]): ChannelRow[] {
  const booked = appointments.filter((a) => a.status !== CANCELLED);
  const rows = new Map<string, ChannelRow>();
  for (const a of booked) {
    const source = a.bookingSource ?? "front_desk";
    const row = rows.get(source) ?? { source, appointments: 0, share: 0, completed: 0 };
    row.appointments += 1;
    if (a.status === "completed") row.completed += 1;
    rows.set(source, row);
  }
  return [...rows.values()].map((r) => ({ ...r, share: pct(r.appointments, booked.length) ?? 0 })).sort((a, b) => b.appointments - a.appointments);
}

/** Opening hours over the period: the time one dentist or chair could be booked. */
function openHours(hours: OpeningHours[], range: DateRange) {
  let minutes = 0;
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) {
    const day = openingHoursOn(hours, d);
    if (day && !day.closed) minutes += Math.max(0, timeToMinutes(day.close) - timeToMinutes(day.open));
  }
  return round2(minutes / MINUTES_PER_HOUR);
}

function utilisation(id: string, name: string, detail: string | null, available: number, appts: AppointmentRow[]): UtilisationRow {
  const booked = round2(sum(appts.filter((a) => a.status !== CANCELLED && a.status !== NO_SHOW).map(hoursOf)));
  const occupied = round2(sum(appts.filter((a) => a.status === "completed").map(hoursOf)));
  const rate = pct(booked, available);
  const level = rate === null ? null : rate < LOW_UTILISATION ? "low" : rate > HIGH_UTILISATION ? "high" : "normal";
  return { id, name, detail, availableHours: available, bookedHours: booked, occupiedHours: occupied, utilisation: rate, level };
}

export function resolvePeriods(filters: ReportFilters, today = clinicToday()) {
  let range = resolveRange(filters.range, today, { from: filters.from, to: filters.to });
  if (daysIn(range) > MAX_RANGE_DAYS) range = { from: addDays(range.to, 1 - MAX_RANGE_DAYS), to: range.to };
  return { range, previous: compareRange(range, filters.range, filters.compare) };
}

/** Executive overview: KPIs against a comparison period, revenue over time, Mia, sources, booking channels and utilisation. */
export async function getOverviewReport(user: AuthUser, rawQuery: unknown): Promise<OverviewReport> {
  assertPermission(user, "reports.read");
  const filters = reportFiltersSchema.parse(rawQuery);
  const { range, previous } = resolvePeriods(filters);
  const clinicId = user.clinicId;

  const patients = filters.source ? await reportsRepository.patientIdsFromSource(clinicId, filters.source) : undefined;
  const scope: Scope = { dentistId: filters.dentist, serviceId: filters.service, method: filters.method, patients };
  const { from, to } = instants(range);
  const hoursLookup = clinicHours(clinicId);
  const [now, before, hours, mia, leads, dentists, chairs] = await Promise.all([
    periodData(clinicId, range, scope),
    periodData(clinicId, previous, scope),
    hoursLookup,
    hoursLookup.then((h) => miaImpact(clinicId, range, h)),
    reportsRepository.leadsBySource(clinicId, from, to),
    reportsRepository.dentists(clinicId),
    reportsRepository.chairs(clinicId),
  ]);
  const available = openHours(hours, range);

  return {
    range,
    compare: { ...previous, mode: filters.compare },
    chartUnit: chartUnit(range),
    // Money figures are left out while billing is off.
    kpis: KPI_META.filter((m) => BILLING_ENABLED || m.format !== "peso").map((m) => ({ ...m, value: now.figures[m.key], previous: before.figures[m.key], definition: KPI_DEFINITIONS[m.key] })),
    revenue: BILLING_ENABLED ? revenueSeries(range, previous, now, before, scope) : [],
    mia: BILLING_ENABLED ? mia : { ...mia, unavailable: mia.unavailable.filter((u) => !u.startsWith("Revenue")) },
    sources: sourceRows(now, leads).map((s) => (BILLING_ENABLED ? s : { ...s, revenue: 0 })),
    channels: channelRows(now.appointments),
    dentists: dentists
      .filter((d) => !filters.dentist || d.id === filters.dentist)
      .map((d) => utilisation(d.id, d.fullName, d.jobTitle, available, now.appointments.filter((a) => a.dentistId === d.id))),
    chairs: chairs.length ? chairs.map((c) => utilisation(c.id, c.name, null, available, now.appointments.filter((a) => a.chairId === c.id))) : null,
    generatedAt: new Date(),
  };
}

/** Choices for the filter bar. */
export async function getReportFilterOptions(user: AuthUser): Promise<ReportFilterOptions> {
  assertPermission(user, "reports.read");
  const [dentists, services, sources] = await Promise.all([reportsRepository.dentists(user.clinicId), reportsRepository.services(user.clinicId), reportsRepository.leadSources(user.clinicId)]);
  return {
    dentists: dentists.map((d) => ({ id: d.id, name: d.fullName })),
    services,
    sources,
    methods: [...PAYMENT_METHODS],
  };
}
