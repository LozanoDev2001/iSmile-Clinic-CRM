import { peso } from "@/features/billing/format";
import type { ReportPeriod } from "../report-pdf";

export type MetricFormat = "count" | "percent" | "peso" | "minutes" | "hours";
export type Tone = "good" | "bad" | "neutral";

export interface Comparable {
  value: number | null;
  /** null when the comparison period has no figure; left out when the metric is never compared. */
  previous?: number | null;
  format: MetricFormat;
  /** Which direction is good news; leave out when a move is neither. */
  better?: "up" | "down";
}

export interface Comparison {
  text: string;
  tone: Tone;
  direction: "up" | "down" | "flat";
}

/** Below this many, a count's percentage change overstates the move, so the absolute change is shown. */
export const SMALL_BASE = 10;

const decimal = (n: number) => n.toLocaleString("en-PH", { maximumFractionDigits: 1 });

export function formatMetric(format: MetricFormat, n: number) {
  if (format === "peso") return peso(n);
  if (format === "percent") return `${decimal(n)}%`;
  if (format === "minutes") return `${decimal(n)} min`;
  if (format === "hours") return `${decimal(n)} hrs`;
  return n.toLocaleString("en-PH");
}

/** The move against the comparison period, or null when the value can't be measured or is never compared. */
export function compareMetric(m: Comparable): Comparison | null {
  if (m.value === null || m.previous === undefined) return null;
  if (m.previous === null) return { text: "No comparison data", tone: "neutral", direction: "flat" };
  const diff = m.value - m.previous;
  if (diff === 0) return { text: "No change", tone: "neutral", direction: "flat" };
  const direction = diff > 0 ? "up" : "down";
  const tone: Tone = !m.better ? "neutral" : m.better === direction ? "good" : "bad";
  const sign = diff > 0 ? "+" : "−";
  const size = Math.abs(diff);
  if (m.format === "percent") return { text: `${sign}${decimal(size)} pts`, tone, direction };
  if (m.previous === 0) return { text: "New activity", tone, direction };
  if (m.format === "minutes" || m.format === "hours" || (m.format === "count" && m.previous < SMALL_BASE)) return { text: `${sign}${formatMetric(m.format, size)}`, tone, direction };
  return { text: `${sign}${decimal((size / m.previous) * 100)}%`, tone, direction };
}

const MONTH_YEAR = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY_MONTH = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const lastDayOf = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).toISOString().slice(0, 10);

/** A YYYY-MM month from its first day to its last. */
export const fullMonth = (month: string): ReportPeriod => ({ from: `${month}-01`, to: lastDayOf(`${month}-01`) });

type PeriodKind = { kind: "month" } | { kind: "quarter"; quarter: number } | { kind: "year" } | { kind: "days" };

function periodKind({ from, to }: ReportPeriod): PeriodKind {
  if (from.slice(8) !== "01" || to !== lastDayOf(to)) return { kind: "days" };
  const startMonth = Number(from.slice(5, 7));
  const months = (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - startMonth + 1;
  if (months === 1) return { kind: "month" };
  if (months === 3 && startMonth % 3 === 1) return { kind: "quarter", quarter: (startMonth + 2) / 3 };
  if (months === 12 && startMonth === 1) return { kind: "year" };
  return { kind: "days" };
}

/** "December 2026", "Q4 2026", "2026", or "1 Dec – 15 Dec 2026". */
export function periodLabel(period: ReportPeriod) {
  const p = periodKind(period);
  const year = period.from.slice(0, 4);
  if (p.kind === "month") return MONTH_YEAR.format(asDate(period.from));
  if (p.kind === "quarter") return `Q${p.quarter} ${year}`;
  if (p.kind === "year") return year;
  if (period.from === period.to) return DAY_MONTH_YEAR.format(asDate(period.from));
  const sameYear = period.from.slice(0, 4) === period.to.slice(0, 4);
  return `${(sameYear ? DAY_MONTH : DAY_MONTH_YEAR).format(asDate(period.from))} – ${DAY_MONTH_YEAR.format(asDate(period.to))}`;
}

/** The period as the cover shows it: a whole year reads "Annual Report 2026". */
export function coverPeriodLabel(period: ReportPeriod) {
  return periodKind(period).kind === "year" ? `Annual Report ${period.from.slice(0, 4)}` : periodLabel(period);
}

const OVERVIEW_BY_KIND: Partial<Record<PeriodKind["kind"], string>> = { quarter: "Quarterly Performance", year: "Annual Performance" };

/** "iSmile_Overview_December_2026", "iSmile_Quarterly_Performance_Q4_2026"; the browser adds ".pdf" when saving. */
export function reportFileName(clinicName: string, section: string, period: ReportPeriod) {
  const slug = (s: string) => s.replace(/[^A-Za-z0-9-]+/g, "_").replace(/^_|_$/g, "");
  const kind = periodKind(period).kind;
  const when = kind === "days" ? `${period.from}_to_${period.to}` : periodLabel(period);
  const name = section === "Overview" ? (OVERVIEW_BY_KIND[kind] ?? section) : section;
  return `${slug(clinicName) || "iSmile"}_${slug(name)}_${slug(when)}`;
}

/** True while the period has not ended, so its figures are period-to-date. */
export const isPeriodToDate = (period: ReportPeriod, today: string) => today <= period.to;

/** A CSS string literal that is safe inside a <style> element. */
export const cssString = (s: string) => `"${s.replace(/[\\"]/g, "\\$&").replace(/[\n\r]/g, " ").replace(/</g, "\\3c ")}"`;

/** Share of a whole as a percentage, or null when there is nothing to share. */
export const shareOf = (part: number, whole: number) => (whole ? (part / whole) * 100 : null);
