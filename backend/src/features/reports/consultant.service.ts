import "server-only";
import { z } from "zod";
import { addDays, clinicInstant, clinicToday } from "@backend/config/clinic";
import { isMiaConnected, requestJson } from "@backend/features/crwdforce/crwdforce.claude";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { analyticsRange } from "./analytics.service";
import { periodFigures } from "./coo.service";
import { daysIn, type DateRange } from "./reports.period";
import { reportsRepository } from "./reports.repository";
import { consultantQuerySchema } from "./reports.schema";
import { REACHED_ACTIVITIES } from "./reports.service";
import type { ConsultantAdvice, ConsultantKey, ConsultantMetric, ConsultantReport } from "./reports.types";
import { BILLING_ENABLED } from "@backend/config/features";

const METRICS: Record<ConsultantKey, Pick<ConsultantMetric, "label" | "format" | "better">> = {
  leads: { label: "Total leads", format: "count", better: "up" },
  booking_rate: { label: "Booking rate", format: "percent", better: "up" },
  conversion: { label: "Lead conversion", format: "percent", better: "up" },
  no_show_rate: { label: "No-show rate", format: "percent", better: "down" },
  response_minutes: { label: "Response time", format: "minutes", better: "down" },
  production: { label: "Production", format: "peso", better: "up" },
};
/** Strengths and watch items shown, each. */
const MOVES_SHOWN = 3;
const MAX_ACTIONS = 3;

const instants = (r: DateRange) => ({ from: clinicInstant(r.from), to: clinicInstant(addDays(r.to, 1)) });

/** Relative size of a move, so leads, rates and pesos can be ranked together; a move from zero counts as 100%. */
const moveSize = (m: ConsultantMetric) => (m.value === null || m.previous === null ? 0 : m.previous ? Math.abs(m.value - m.previous) / Math.abs(m.previous) : 1);
const isBetter = (m: ConsultantMetric) => (m.better === "up" ? (m.value ?? 0) > (m.previous ?? 0) : (m.value ?? 0) < (m.previous ?? 0));

async function figuresFor(clinicId: string, range: DateRange, now: Date) {
  const { from, to } = instants(range);
  const leads = await reportsRepository.analyticsLeads(clinicId, from, to, REACHED_ACTIVITIES);
  return periodFigures(clinicId, from, to, leads, now);
}

/** Mia's review of the chosen period against the same number of days before it, from the clinic's own records. */
export async function getConsultantReport(user: AuthUser, rawQuery: unknown): Promise<ConsultantReport> {
  assertPermission(user, "reports.read");
  const query = consultantQuerySchema.parse(rawQuery);
  const range = analyticsRange(query.span, clinicToday(), { from: query.from, to: query.to });
  const days = daysIn(range);
  const previous = { from: addDays(range.from, -days), to: addDays(range.from, -1) };
  const now = new Date();
  const [current, before] = await Promise.all([figuresFor(user.clinicId, range, now), figuresFor(user.clinicId, previous, now)]);

  const values: Record<ConsultantKey, [number | null, number | null]> = {
    leads: [current.leads, before.leads],
    booking_rate: [current.bookingRate, before.bookingRate],
    conversion: [current.conversion, before.conversion],
    no_show_rate: [current.noShowRate, before.noShowRate],
    response_minutes: [current.response, before.response],
    production: [current.production, before.production],
  };
  const keys = (Object.keys(METRICS) as ConsultantKey[]).filter((key) => BILLING_ENABLED || key !== "production");
  const metrics = keys.map((key) => ({ key, ...METRICS[key], value: values[key][0], previous: values[key][1] }));
  const moved = metrics.filter((m) => m.value !== null && m.previous !== null && m.value !== m.previous).sort((a, b) => moveSize(b) - moveSize(a));

  return {
    span: query.span,
    range,
    previous,
    metrics,
    strengths: moved.filter(isBetter).slice(0, MOVES_SHOWN),
    watch: moved.filter((m) => !isBetter(m)).slice(0, MOVES_SHOWN),
    miaConnected: isMiaConnected(),
  };
}

const adviceSchema = z.object({ actions: z.array(z.object({ metric: z.string().min(1).max(60), action: z.string().min(1).max(600) })).max(MAX_ACTIONS) });

const ADVICE_JSON_SCHEMA = {
  type: "object",
  properties: {
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: { metric: { type: "string" }, action: { type: "string" } },
        required: ["metric", "action"],
        additionalProperties: false,
      },
    },
  },
  required: ["actions"],
  additionalProperties: false,
};

const ADVICE_SYSTEM = `You are Mia, the operations consultant for a dental clinic in Metro Manila, Philippines. You receive the clinic's own figures for a period and for the same number of days before it.
Recommend up to ${MAX_ACTIONS} next steps for the front desk and clinic team, one per figure, starting with the figure that needs the most attention.
Rules:
- Base every step only on the figures given. Do not invent numbers, patients, staff names, targets, tools or results.
- Quote the figure the step is about, with its value now and before.
- Each action is one or two plain sentences that the team can start this week. No medical or diagnostic advice.
- "metric" is the figure's label exactly as given.
- If nothing needs attention, return the steps that keep the strongest figures where they are.`;

/** Mia writes next steps from the period's figures; the figures are recomputed server-side, never taken from the browser. */
export async function getConsultantAdvice(user: AuthUser, rawQuery: unknown): Promise<ConsultantAdvice> {
  const report = await getConsultantReport(user, rawQuery);
  const figures = {
    period: report.range,
    comparedWith: report.previous,
    figures: report.metrics.map((m) => ({ label: m.label, now: m.value, before: m.previous, unit: m.format, betterWhen: m.better === "up" ? "higher" : "lower" })),
    improved: report.strengths.map((m) => m.label),
    worsened: report.watch.map((m) => m.label),
  };
  const result = await requestJson(ADVICE_SYSTEM, JSON.stringify(figures), ADVICE_JSON_SCHEMA, adviceSchema, {
    failed: "Mia couldn't write recommendations just now. Try again.",
    refused: "Mia couldn't write recommendations for this period.",
    cutOff: "Mia's recommendations were cut off. Try again.",
    wrongShape: "Mia's recommendations came back in the wrong shape. Try again.",
  });
  return result.output;
}
