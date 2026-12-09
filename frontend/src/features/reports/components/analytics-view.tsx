import Link from "next/link";
import { peso } from "@/features/billing/format";
import { cn } from "@/lib/utils";
import { ScrollNav } from "./scroll-nav";
import type { AnalyticsChartId, AnalyticsPoint, AnalyticsSpan, AnalyticsUnit, Bar, PatientAnalytics } from "@backend/features/reports/reports.types";
import { reportsHref } from "../report-params";
import { compactPeso } from "./overview-view";
import { AnalyticsPdf } from "../pdf/analytics-pdf";
import { reportFileName } from "../pdf/pdf-format";
import { DownloadPdfButton } from "./download-pdf-button";
import { ReportDocument } from "./report-document";
import { BILLING_ENABLED } from "@backend/config/features";
import { BILLING_ANALYTICS_CHARTS } from "@backend/features/reports/reports.schema";

const SPANS: [AnalyticsSpan, string][] = [
  ["7d", "7D"],
  ["30d", "30D"],
  ["90d", "90D"],
  ["1y", "1YR"],
  ["custom", "Custom"],
];

const ALL_CHARTS: [AnalyticsChartId, string][] = [
  ["leads", "Leads created over time"],
  ["opportunities", "Opportunities over time"],
  ["funnel", "Status funnel"],
  ["source", "Lead source mix"],
  ["city", "City of residence"],
  ["tier", "Tier over time"],
  ["active", "Active vs non-active"],
  ["payer", "HMO and payment mix"],
  ["production", "Production trend"],
  ["treated", "Treated over time"],
];

const CHARTS = ALL_CHARTS.filter(([id]) => BILLING_ENABLED || !BILLING_ANALYTICS_CHARTS.includes(id));

const BLUE = "#2F64A8";
const GREY = "#B8C2CF";
const COLORS: Partial<Record<AnalyticsChartId, string>> = { treated: "#2E9E63", production: "#F39A1E", payer: "#6B3FA0", city: "#2A9DB5", source: BLUE, funnel: BLUE };
const PLOT = 220;
const CAP_SPACE = 22;
const STAGGER_MS = 35;
const MAX_LABELLED_COLUMNS = 14;

const card = "report-card flex min-w-0 flex-col gap-3 rounded-[24px] bg-gradient-to-b from-white to-[#FAFCFF] p-5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]";
const dayMonth = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "UTC" });
const dayMonthYear = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const count = (n: number) => n.toLocaleString("en-PH");
const percentOf = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toLocaleString("en-PH", { maximumFractionDigits: 1 })}%` : "—");

const PER: Record<AnalyticsUnit, string> = { day: "per day", week: "per week", month: "per month" };

const columnLabel = (p: AnalyticsPoint, unit: AnalyticsUnit) => (unit === "month" ? monthShort.format(asDate(p.key)) : dayMonth.format(asDate(p.from)));
const columnName = (p: AnalyticsPoint, unit: AnalyticsUnit) =>
  unit === "month" ? monthLong.format(asDate(p.key)) : p.from === p.to ? dayMonthYear.format(asDate(p.from)) : `${dayMonth.format(asDate(p.from))} – ${dayMonthYear.format(asDate(p.to))}`;

interface ChartText {
  sub: string;
  note: string;
  legend?: [string, string][];
}

/** Subtitle, note and legend for the chosen chart, worked out from its figures. */
function chartText(r: PatientAnalytics): ChartText {
  const total = r.data.kind === "columns" ? r.data.points.reduce((s, p) => s + p.value, 0) : r.data.kind === "rows" ? r.data.rows.reduce((s, b) => s + b.value, 0) : 0;
  const per = PER[r.unit];
  const row = (label: string) => (r.data.kind === "rows" ? (r.data.rows.find((b) => b.label === label)?.value ?? 0) : 0);
  switch (r.chart) {
    case "leads":
      return { sub: `${count(total)} in range · ${per}`, note: "Every lead added in Leads, counted on the day it was created." };
    case "funnel":
      return {
        sub: "Where the leads in range are now",
        note: `Booking rate ${percentOf(row("Booked"), r.leads)} and lead conversion ${percentOf(row("Treated"), r.leads)}. Contacted means a call was logged or the lead moved on; treated means the booked first visit was completed.`,
      };
    case "source":
      return { sub: `${count(r.leads)} leads in range · share of all leads`, note: "Each bar is that platform's share of the leads in range. Leads with no platform recorded are counted as Unknown platform." };
    case "city":
      return { sub: "Where the leads in range live", note: "From the city picked when the lead was added. Leads added before the city field, or with none picked, are counted as Not recorded." };
    case "active":
      return {
        sub: `Patients on file at the end of each ${r.unit}`,
        note: "Non-active patients have no completed visit in the last 12 months.",
        legend: [
          ["Active (visit in the last 12 months)", BLUE],
          ["Non-active", GREY],
        ],
      };
    case "payer":
      return { sub: `${count(total)} patient${total === 1 ? "" : "s"} with a completed visit in range`, note: "Each patient is counted once, under the HMO on their file; patients without one are self-pay." };
    case "production":
      return { sub: `${peso(total)} in range · ${per} · VAT included`, note: "Production is the total of sales invoices issued, VAT included. Cancelled invoices are left out." };
    case "treated":
      return { sub: `${count(total)} in range · ${per}`, note: "Treated means the lead's booked first visit was completed. No-shows and cancellations are not counted." };
    default:
      return { sub: "Not tracked yet", note: "" };
  }
}

function Columns({ points, unit, color, peso: isPeso }: { points: AnalyticsPoint[]; unit: AnalyticsUnit; color: string; peso: boolean }) {
  const max = Math.max(1, ...points.map((p) => p.value + (p.second ?? 0)));
  const labelled = points.length <= MAX_LABELLED_COLUMNS;
  const format = (n: number) => (isPeso ? compactPeso(n) : count(n));
  const minWidth = points.length * 24;
  return (
    <div className="overflow-x-auto">
      <ol aria-label="Chart" className="flex items-end gap-1.5 border-b border-[#E3E7ED]" style={{ height: PLOT, minWidth }}>
        {points.map((p, i) => {
          const total = p.value + (p.second ?? 0);
          const height = total ? Math.max(4, (total / max) * (PLOT - CAP_SPACE)) : 0;
          const name = columnName(p, unit);
          const detail = p.second === undefined ? format(p.value) : `${count(p.value)} active · ${count(p.second)} non-active`;
          return (
            <li key={p.key} tabIndex={0} aria-label={`${name}: ${detail}`} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end outline-none">
              {labelled ? <span className={cn("mb-1 text-[11px] font-medium tabular-nums", total ? "text-[#0E2A47]" : "text-[#A9B6C6]")}>{format(total)}</span> : null}
              <span className="report-rise flex w-[64%] max-w-[64px] min-w-[5px] flex-col overflow-hidden rounded-t-[8px]" style={{ height, animationDelay: `${i * STAGGER_MS}ms` }} aria-hidden>
                {p.second ? <span style={{ height: `${(p.second / total) * 100}%`, background: GREY }} /> : null}
                <span className="grow" style={{ background: color }} />
              </span>
              <span
                role="tooltip"
                className="pointer-events-none invisible absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2 rounded-lg bg-[#0E2A47] px-2.5 py-1.5 text-[11px] whitespace-nowrap text-white opacity-0 shadow-lg group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
              >
                <strong className="block">{name}</strong>
                {p.second === undefined ? (isPeso ? peso(p.value) : count(p.value)) : detail}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex gap-1.5 pt-2" style={{ minWidth }} aria-hidden>
        {points.map((p, i) => (
          <span key={p.key} className="flex-1 truncate text-center text-[11px] font-medium text-[#5E6B7E]">
            {labelled || i % Math.ceil(points.length / MAX_LABELLED_COLUMNS) === 0 ? columnLabel(p, unit) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Bars sized as a share of `base`: the total for a mix, the first stage for a funnel. */
function Rows({ rows, color, base }: { rows: Bar[]; color: string; base: number }) {
  if (!rows.length || !base) return <p className="py-6 text-center text-sm text-[#5E6B7E]">Nothing in this range yet.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((b) => {
        const share = percentOf(b.value, base);
        return (
          <li key={b.label} aria-label={`${b.label}: ${count(b.value)}, ${share}`} className="grid grid-cols-[minmax(90px,140px)_minmax(0,1fr)_88px] items-center gap-3 text-[13px]">
            <span className="truncate text-[#46566B]">{b.label}</span>
            <span className="h-2.5 rounded-full bg-[#EEF1F5]" aria-hidden>
              <span className="report-grow block h-full rounded-full" style={{ width: `${(b.value / base) * 100}%`, background: color }} />
            </span>
            <span className="text-right tabular-nums" aria-hidden>
              <span className="font-medium text-[#0E2A47]">{count(b.value)}</span>
              <span className="text-[#5E6B7E]"> · {share}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Patient analytics: one chart at a time over a rolling span, from the same leads and patient records as the dashboard. */
export function AnalyticsView({ report: r, clinicName }: { report: PatientAnalytics; clinicName: string }) {
  const params = { tab: "analytics", span: r.span, chart: r.chart, ...(r.span === "custom" ? r.range : {}) };
  const title = CHARTS.find(([id]) => id === r.chart)?.[1] ?? "";
  const text = chartText(r);
  const color = COLORS[r.chart] ?? BLUE;
  const days = Math.round((Date.parse(r.range.to) - Date.parse(r.range.from)) / 86_400_000) + 1;
  const rangeText = `${dayMonth.format(asDate(r.range.from))} – ${dayMonthYear.format(asDate(r.range.to))} · ${days} day${days === 1 ? "" : "s"} · ${count(r.leads)} lead${r.leads === 1 ? "" : "s"} in range`;

  return (
    <ReportDocument
      title={`Patient analytics · ${title}`}
      period={r.range}
      details={[SPANS.find(([s]) => s === r.span)?.[1] ?? r.span, `${count(r.leads)} leads in range`]}
      pdf={<AnalyticsPdf report={r} text={{ ...text, title, color }} clinicName={clinicName} generatedAt={new Date()} />}
    >
      <section className={cn(card, "gap-4")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-lg font-medium text-[#0E2A47]">Patient analytics</h2>
            <p className="text-[13px] text-[#5E6B7E]">Trends and breakdowns from the same leads and patient records. For day-to-day KPIs use the Overview.</p>
          </div>
          <DownloadPdfButton fileName={reportFileName(clinicName, `Analytics ${title}`, r.range)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <nav aria-label="Range" className="flex rounded-full bg-[#F1F4F8] p-1 print:hidden">
            {SPANS.map(([span, label]) => (
              <Link
                key={span}
                href={reportsHref({ tab: "analytics", chart: r.chart }, { span })}
                aria-current={r.span === span ? "page" : undefined}
                className={cn("inline-flex h-8 items-center rounded-full px-3.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#1D5296]/40", r.span === span ? "bg-[#0E2A47] font-semibold text-white" : "text-[#46566B] hover:text-[#0E2A47]")}
              >
                {label}
              </Link>
            ))}
          </nav>
          {r.span === "custom" ? (
            <form method="get" action="/reports" className="flex flex-wrap items-center gap-2 print:hidden">
              <input type="hidden" name="tab" value="analytics" />
              <input type="hidden" name="span" value="custom" />
              <input type="hidden" name="chart" value={r.chart} />
              <input type="date" name="from" aria-label="From" defaultValue={r.range.from} required className="h-8 rounded-full border border-[#D5DCE5] bg-white px-3 text-[13px]" />
              <input type="date" name="to" aria-label="To" defaultValue={r.range.to} required className="h-8 rounded-full border border-[#D5DCE5] bg-white px-3 text-[13px]" />
              <button type="submit" className="h-8 rounded-full bg-[#1D5296] px-4 text-[13px] font-medium text-white hover:brightness-110">
                Apply
              </button>
            </form>
          ) : null}
          <span className="text-xs text-[#5E6B7E] tabular-nums">{rangeText}</span>
        </div>
      </section>

      <ScrollNav label="Charts" className="gap-2 sm:flex-wrap print:hidden">
        {CHARTS.map(([id, label]) => (
          <Link
            key={id}
            href={reportsHref(params, { chart: id })}
            aria-current={r.chart === id ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#1D5296]/40",
              r.chart === id ? "border-[#0E2A47] bg-[#0E2A47] font-medium text-white" : "border-[#D5DCE5] bg-white text-[#0E2A47] hover:bg-[#F4F6F9]",
            )}
          >
            {label}
          </Link>
        ))}
      </ScrollNav>

      <section aria-labelledby="analytics-chart" className={card}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h3 id="analytics-chart" className="text-[15px] font-semibold text-[#0E2A47]">
              {title}
            </h3>
            <p className="text-xs text-[#5E6B7E]">{text.sub}</p>
          </div>
          {text.legend ? (
            <ul className="flex flex-wrap gap-3 text-xs text-[#46566B]">
              {text.legend.map(([label, c]) => (
                <li key={label} className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[3px]" style={{ background: c }} aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {r.data.kind === "columns" ? <Columns points={r.data.points} unit={r.unit} color={color} peso={r.chart === "production"} /> : null}
        {r.data.kind === "rows" ? <Rows rows={r.data.rows} color={color} base={r.chart === "funnel" ? (r.data.rows[0]?.value ?? 0) : r.data.rows.reduce((s, b) => s + b.value, 0)} /> : null}
        {r.data.kind === "unavailable" ? <p className="rounded-2xl bg-[#F4F6F9] px-4 py-6 text-center text-sm text-[#46566B]">{r.data.reason}</p> : null}
        {text.note ? <p className="rounded-xl bg-[#F4F6F9] px-3 py-2 text-xs text-[#46566B]">{text.note}</p> : null}
      </section>
    </ReportDocument>
  );
}
