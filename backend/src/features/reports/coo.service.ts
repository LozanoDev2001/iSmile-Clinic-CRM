import "server-only";
import { addDays, clinicDateOf, clinicInstant, clinicToday } from "@backend/config/clinic";
import { ACADEMY_QUESTIONS } from "@backend/features/academy/academy.questions";
import { ACADEMY_DRILL_SIZE } from "@backend/features/academy/academy.schema";
import { round2 } from "@backend/features/billing/billing.calc";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { booked, reached, type LeadRow } from "./analytics.service";
import { averageReplyMinutes } from "./overview.service";
import { reportsRepository } from "./reports.repository";
import { cooQuerySchema } from "./reports.schema";
import { REACHED_ACTIVITIES, addMonths } from "./reports.service";
import type { Bar, CooFunnel, CooKpi, CooKpiKey, CooReport } from "./reports.types";
import { BILLING_ENABLED } from "@backend/config/features";

/** Scorecard lines, and which direction is better, so a change reads as an improvement or a slip. */
const COO_KPIS: Record<CooKpiKey, Pick<CooKpi, "label" | "better" | "format">> = {
  new_leads: { label: "New leads", better: "up", format: "count" },
  booking_rate: { label: "Lead-to-booking rate", better: "up", format: "percent" },
  no_show_rate: { label: "No-show rate", better: "down", format: "percent" },
  response_minutes: { label: "Response time", better: "down", format: "minutes" },
  referrals: { label: "Patient referrals", better: "up", format: "count" },
};
const MONTHS_SHOWN = 3;
// The platforms the COO follows through to treatment; Meta is the Facebook Page (with Messenger), Instagram and WhatsApp.
const FUNNEL_PLATFORMS = [
  { label: "Website", sources: ["website"] },
  { label: "Meta", sources: ["facebook", "messenger", "instagram", "whatsapp"] },
  { label: "Walk-in", sources: ["walk-in"] },
];
const REFERRAL_SOURCE = /referr/i;
const SAFETY_TOPIC = "Safety and privacy";
const UNKNOWN_SOURCE = "Unknown platform";
const NO_CITY = "Not recorded";

const pct = (part: number, whole: number) => (whole ? round2((part / whole) * 100) : null);
const monthStart = (month: string) => clinicInstant(`${month}-01`);
const sourceOf = (l: LeadRow) => l.source?.name ?? UNKNOWN_SOURCE;
const topicOf = new Map(ACADEMY_QUESTIONS.map((q) => [q.id, q.topic]));

function tally(labels: string[]): Bar[] {
  const totals = new Map<string, number>();
  for (const label of labels) totals.set(label, (totals.get(label) ?? 0) + 1);
  return [...totals].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

/** Lead, appointment, chat and invoice figures for [from, to); `leads` are the leads created in it. */
export async function periodFigures(clinicId: string, from: Date, to: Date, leads: LeadRow[], now: Date) {
  const [appointments, messages, invoices] = await Promise.all([
    reportsRepository.overviewAppointments(clinicId, from, to),
    reportsRepository.messages(clinicId, from, to),
    // Production comes from invoices, so it reads as zero while billing is off.
    BILLING_ENABLED ? reportsRepository.overviewInvoices(clinicId, from, to) : [],
  ]);
  const started = appointments.filter((a) => a.status !== "cancelled" && a.startsAt <= now);
  const noShows = started.filter((a) => a.status === "no_show").length;
  const bookedLeads = leads.filter(booked).length;
  const treated = leads.filter((l) => l.appointment?.status === "completed").length;
  return {
    leads: leads.length,
    booked: bookedLeads,
    bookingRate: pct(bookedLeads, leads.length),
    treated,
    conversion: pct(treated, leads.length),
    started: started.length,
    noShows,
    noShowRate: pct(noShows, started.length),
    response: averageReplyMinutes(messages),
    referrals: leads.filter((l) => REFERRAL_SOURCE.test(sourceOf(l))).length,
    production: round2(invoices.filter((i) => i.status !== "void").reduce((s, i) => s + i.grandTotal.toNumber(), 0)),
  };
}

type MonthFigures = Awaited<ReturnType<typeof periodFigures>>;
const monthFigures = (clinicId: string, month: string, leads: LeadRow[], now: Date) => periodFigures(clinicId, monthStart(month), monthStart(addMonths(month, 1)), leads, now);

function kpi(key: CooKpiKey, value: number | null, previous: number | null, detail: string): CooKpi {
  return { key, ...COO_KPIS[key], value, previous, detail };
}

function scorecard(now: MonthFigures, before: MonthFigures): CooKpi[] {
  return [
    kpi("new_leads", now.leads, before.leads, `${now.referrals} came from referrals.`),
    kpi("booking_rate", now.bookingRate, before.bookingRate, now.leads ? `${now.booked} of ${now.leads} leads booked a visit.` : "No leads this month."),
    kpi("no_show_rate", now.noShowRate, before.noShowRate, `${now.noShows} no-show${now.noShows === 1 ? "" : "s"} of ${now.started} appointment${now.started === 1 ? "" : "s"} that have started.`),
    kpi("response_minutes", now.response, before.response, now.response === null ? "No chats were replied to this month." : "From a patient's first unanswered message to the clinic's reply."),
    kpi("referrals", now.referrals, before.referrals, "Leads whose platform is Referral."),
  ];
}

function funnels(leads: LeadRow[]): CooFunnel[] {
  return FUNNEL_PLATFORMS.map(({ label, sources }) => {
    const mine = leads.filter((l) => sources.includes(sourceOf(l).toLowerCase()));
    return { source: label, leads: mine.length, contacted: mine.filter(reached).length, booked: mine.filter(booked).length, treated: mine.filter((l) => l.appointment?.status === "completed").length };
  });
}

async function training(clinicId: string, month: string): Promise<CooReport["training"]> {
  const day = (m: string) => new Date(`${m}-01T00:00:00Z`);
  const answers = await reportsRepository.academyAnswers(clinicId, day(month), day(addMonths(month, 1)));
  const perDrill = tally(answers.map((a) => `${a.userId}|${a.day.toISOString()}`));
  const group = (key: (a: (typeof answers)[number]) => string) => {
    const rows = new Map<string, { correct: number; answered: number }>();
    for (const a of answers) {
      const row = rows.get(key(a)) ?? { correct: 0, answered: 0 };
      row.answered += 1;
      if (a.correct) row.correct += 1;
      rows.set(key(a), row);
    }
    return [...rows];
  };
  const correct = answers.filter((a) => a.correct).length;
  return {
    drills: perDrill.filter((d) => d.value >= ACADEMY_DRILL_SIZE).length,
    answers: answers.length,
    accuracy: pct(correct, answers.length),
    safetyMisses: answers.filter((a) => !a.correct && topicOf.get(a.questionId) === SAFETY_TOPIC).length,
    byStaff: group((a) => a.user.fullName)
      .map(([name, r]) => ({ name, ...r }))
      .sort((a, b) => b.correct / b.answered - a.correct / a.answered),
    byTopic: group((a) => topicOf.get(a.questionId) ?? "Other").map(([topic, r]) => ({ topic, ...r })),
  };
}

/** Monthly COO review from the clinic's records: the focus KPI, a scorecard against the comparison month, marketing, front desk training. */
export async function getCooReport(user: AuthUser, rawQuery: unknown): Promise<CooReport> {
  assertPermission(user, "reports.read");
  const query = cooQuerySchema.parse(rawQuery);
  const today = clinicToday();
  const thisMonth = today.slice(0, 7);
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => addMonths(thisMonth, i + 1 - MONTHS_SHOWN));
  const month = query.month && query.month <= thisMonth ? query.month : thisMonth;
  const compareMonth = addMonths(month, query.compare === "previous_year" ? -12 : -1);
  const trendMonths = [addMonths(month, -2), addMonths(month, -1), month];
  const clinicId = user.clinicId;
  const now = new Date();

  const leadsIn = (m: string, rows: LeadRow[]) => rows.filter((l) => clinicDateOf(l.createdAt).slice(0, 7) === m);
  const windowLeads = reportsRepository.analyticsLeads(clinicId, monthStart(trendMonths[0]), monthStart(addMonths(month, 1)), REACHED_ACTIVITIES);
  const compareLeads = trendMonths.includes(compareMonth) ? windowLeads : reportsRepository.analyticsLeads(clinicId, monthStart(compareMonth), monthStart(addMonths(compareMonth, 1)), REACHED_ACTIVITIES);
  const [recent, compareRows, clinicName, team] = await Promise.all([windowLeads, compareLeads, reportsRepository.clinicName(clinicId), training(clinicId, month)]);
  const current = leadsIn(month, recent);
  const previous = leadsIn(compareMonth, compareRows);
  const [figures, before] = await Promise.all([monthFigures(clinicId, month, current, now), monthFigures(clinicId, compareMonth, previous, now)]);

  const previousSources = tally(previous.map(sourceOf));
  return {
    month,
    months,
    compare: query.compare,
    compareMonth,
    toDate: month === thisMonth && addDays(today, 1).slice(0, 7) === thisMonth,
    clinicName,
    preparedFor: user.name,
    generatedAt: now,
    focus: {
      value: figures.bookingRate,
      booked: figures.booked,
      leads: figures.leads,
      previous: before.bookingRate,
      trend: trendMonths.map((m) => {
        const rows = leadsIn(m, recent);
        return { month: m, value: pct(rows.filter(booked).length, rows.length) };
      }),
    },
    kpis: scorecard(figures, before),
    production: { value: figures.production, previous: before.production },
    sources: tally(current.map(sourceOf))
      .map((b) => ({ label: b.label, current: b.value, previous: previousSources.find((p) => p.label === b.label)?.value ?? 0 }))
      .concat(previousSources.filter((p) => !current.some((l) => sourceOf(l) === p.label)).map((p) => ({ label: p.label, current: 0, previous: p.value }))),
    cities: tally(current.map((l) => l.contact.city ?? NO_CITY)),
    funnels: funnels(current),
    training: team,
  };
}
