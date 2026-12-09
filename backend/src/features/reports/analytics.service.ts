import "server-only";
import { addDays, addMonths, clinicDateOf, clinicInstant, clinicToday } from "@backend/config/clinic";
import { round2 } from "@backend/features/billing/billing.calc";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { bucketIndex, dayBuckets, daysIn, monthBuckets, weekBuckets, type Bucket, type DateRange } from "./reports.period";
import { reportsRepository } from "./reports.repository";
import { BILLING_ANALYTICS_CHARTS, MAX_RANGE_DAYS, analyticsQuerySchema } from "./reports.schema";
import { REACHED_ACTIVITIES } from "./reports.service";
import type { AnalyticsChartId, AnalyticsData, AnalyticsPoint, AnalyticsSpan, AnalyticsUnit, Bar, PatientAnalytics } from "./reports.types";
import { BILLING_ENABLED } from "@backend/config/features";

const SPAN_DAYS: Record<Exclude<AnalyticsSpan, "custom">, number> = { "7d": 7, "30d": 30, "90d": 90, "1y": 365 };
/** Ranges up to these lengths are charted per day, then per week; longer ones per month. */
const DAILY_UP_TO_DAYS = 14;
const WEEKLY_UP_TO_DAYS = 120;
/** A patient with a completed visit in this many months is active. */
const ACTIVE_MONTHS = 12;
const UNKNOWN_SOURCE = "Unknown platform";
const SELF_PAY = "Self-pay";
const NO_CITY = "Not recorded";

const UNAVAILABLE: Partial<Record<AnalyticsChartId, string>> = {
  opportunities: "Opportunities (recalls due, unfinished treatment plans, referral asks) aren't recorded as their own records yet, so there is nothing to chart.",
  tier: "Patients don't have a Regular or Prime tier yet.",
};

/** The span's last N days up to today, or the custom dates (capped at the longest report range). */
export function analyticsRange(span: AnalyticsSpan, today: string, custom: Partial<DateRange> = {}): DateRange {
  if (span === "custom" && custom.from && custom.to && custom.from <= custom.to) {
    return daysIn(custom as DateRange) > MAX_RANGE_DAYS ? { from: addDays(custom.to, 1 - MAX_RANGE_DAYS), to: custom.to } : { from: custom.from, to: custom.to };
  }
  const days = span === "custom" ? SPAN_DAYS["7d"] : SPAN_DAYS[span];
  return { from: addDays(today, 1 - days), to: today };
}

export const analyticsUnit = (range: DateRange): AnalyticsUnit => (daysIn(range) <= DAILY_UP_TO_DAYS ? "day" : daysIn(range) <= WEEKLY_UP_TO_DAYS ? "week" : "month");

const bucketsFor = (range: DateRange, unit: AnalyticsUnit) => (unit === "day" ? dayBuckets(range) : unit === "week" ? weekBuckets(range) : monthBuckets(range));

/** Totals each dated value into its bucket. */
function perBucket(buckets: Bucket[], items: { date: string; value: number }[]): AnalyticsPoint[] {
  const points = buckets.map((b) => ({ ...b, value: 0 }));
  for (const item of items) {
    const i = bucketIndex(buckets, item.date);
    if (i >= 0) points[i].value = round2(points[i].value + item.value);
  }
  return points;
}

function tally(labels: string[]): Bar[] {
  const totals = new Map<string, number>();
  for (const label of labels) totals.set(label, (totals.get(label) ?? 0) + 1);
  return [...totals].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

export type LeadRow = Awaited<ReturnType<typeof reportsRepository.analyticsLeads>>[number];

export const booked = (l: LeadRow) => !!l.appointmentId || l.leadActivities.some((a) => a.activityType === "book_consult");
export const reached = (l: LeadRow) => booked(l) || l.status === "won" || l.attempts > 0 || l.leadActivities.length > 0;

function leadChart(chart: AnalyticsChartId, leads: LeadRow[], buckets: Bucket[]): AnalyticsData {
  if (chart === "source") return { kind: "rows", rows: tally(leads.map((l) => l.source?.name ?? UNKNOWN_SOURCE)) };
  if (chart === "city") return { kind: "rows", rows: tally(leads.map((l) => l.contact.city ?? NO_CITY)) };
  if (chart === "funnel") {
    return {
      kind: "rows",
      rows: [
        { label: "New leads", value: leads.length },
        { label: "Contacted", value: leads.filter(reached).length },
        { label: "Booked", value: leads.filter(booked).length },
        { label: "Treated", value: leads.filter((l) => l.appointment?.status === "completed").length },
      ],
    };
  }
  return { kind: "columns", points: perBucket(buckets, leads.map((l) => ({ date: clinicDateOf(l.createdAt), value: 1 }))) };
}

/** Patients on file at the end of each bucket, split by whether they had a completed visit in the 12 months before. */
async function activeChart(clinicId: string, range: DateRange, buckets: Bucket[]): Promise<AnalyticsData> {
  const end = clinicInstant(addDays(range.to, 1));
  const [patients, visits] = await Promise.all([
    reportsRepository.patientsCreatedBefore(clinicId, end),
    reportsRepository.completedVisits(clinicId, clinicInstant(addMonths(range.from, -ACTIVE_MONTHS)), end),
  ]);
  const visitDates = visits.map((v) => ({ patientId: v.patientId, date: clinicDateOf(v.startsAt) }));
  return {
    kind: "columns",
    points: buckets.map((b) => {
      const since = addMonths(b.to, -ACTIVE_MONTHS);
      const onFile = patients.filter((p) => clinicDateOf(p.createdAt) <= b.to).length;
      const active = new Set(visitDates.filter((v) => v.date > since && v.date <= b.to).map((v) => v.patientId)).size;
      return { ...b, value: active, second: Math.max(0, onFile - active) };
    }),
  };
}

async function chartData(clinicId: string, chart: AnalyticsChartId, range: DateRange, buckets: Bucket[], leads: LeadRow[] | null): Promise<AnalyticsData> {
  const unavailable = UNAVAILABLE[chart];
  if (unavailable) return { kind: "unavailable", reason: unavailable };
  if (leads) return leadChart(chart, leads, buckets);
  const from = clinicInstant(range.from);
  const to = clinicInstant(addDays(range.to, 1));
  if (chart === "active") return activeChart(clinicId, range, buckets);
  if (chart === "payer") {
    const visits = await reportsRepository.completedVisits(clinicId, from, to);
    const payerOf = new Map(visits.map((v) => [v.patientId, v.patient.payer?.name ?? SELF_PAY]));
    return { kind: "rows", rows: tally([...payerOf.values()]) };
  }
  if (chart === "production") {
    const invoices = await reportsRepository.overviewInvoices(clinicId, from, to);
    const issued = invoices.filter((i) => i.status !== "void").map((i) => ({ date: clinicDateOf(i.issuedAt), value: i.grandTotal.toNumber() }));
    return { kind: "columns", points: perBucket(buckets, issued) };
  }
  const treated = await reportsRepository.leadsTreated(clinicId, from, to);
  return { kind: "columns", points: perBucket(buckets, treated.flatMap((l) => (l.appointment ? [{ date: clinicDateOf(l.appointment.startsAt), value: 1 }] : []))) };
}

const LEAD_CHARTS: AnalyticsChartId[] = ["leads", "funnel", "source", "city"];

/** Patient analytics: one chart of leads or patients over the chosen span. */
export async function getPatientAnalytics(user: AuthUser, rawQuery: unknown): Promise<PatientAnalytics> {
  assertPermission(user, "reports.read");
  const parsed = analyticsQuerySchema.parse(rawQuery);
  const query = !BILLING_ENABLED && BILLING_ANALYTICS_CHARTS.includes(parsed.chart) ? { ...parsed, chart: "leads" as const } : parsed;
  const range = analyticsRange(query.span, clinicToday(), { from: query.from, to: query.to });
  const unit = analyticsUnit(range);
  const buckets = bucketsFor(range, unit);
  const from = clinicInstant(range.from);
  const to = clinicInstant(addDays(range.to, 1));
  const leads = LEAD_CHARTS.includes(query.chart) ? await reportsRepository.analyticsLeads(user.clinicId, from, to, REACHED_ACTIVITIES) : null;
  const [leadCount, data] = await Promise.all([leads ? leads.length : reportsRepository.leadsCreatedCount(user.clinicId, from, to), chartData(user.clinicId, query.chart, range, buckets, leads)]);
  return { span: query.span, range, unit, leads: leadCount, chart: query.chart, data };
}
