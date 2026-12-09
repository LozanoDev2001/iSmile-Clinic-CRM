import { peso } from "@/features/billing/format";
import { clinicToday } from "@/config/clinic";
import type { AnalyticsPoint, AnalyticsUnit, PatientAnalytics } from "@backend/features/reports/reports.types";
import { formatStamp, periodText } from "../report-pdf";
import { PdfDocument } from "./pdf-document";
import { formatMetric, isPeriodToDate, shareOf } from "./pdf-format";
import { PdfAbout, PdfBarChart, PdfBlock, PdfColumnChart, PdfEmpty, PdfLegend, PdfNote, PdfSection, PdfTable } from "./pdf-kit";

const DAY_MONTH = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const axisLabel = (p: AnalyticsPoint, unit: AnalyticsUnit) => (unit === "month" ? MONTH.format(asDate(p.key)) : DAY_MONTH.format(asDate(p.from)));
const rowLabel = (p: AnalyticsPoint, unit: AnalyticsUnit) => (unit === "month" ? MONTH.format(asDate(p.key)) : p.from === p.to ? DAY_MONTH_YEAR.format(asDate(p.from)) : `${DAY_MONTH.format(asDate(p.from))} – ${DAY_MONTH_YEAR.format(asDate(p.to))}`);
const UNIT_NAMES: Record<AnalyticsUnit, string> = { day: "Day", week: "Week", month: "Month" };

export interface AnalyticsPdfText {
  title: string;
  sub: string;
  note: string;
  legend?: [string, string][];
  color: string;
}

/** The chosen analytics chart as a report page: the chart, its figures as a table, and how it is counted. */
export function AnalyticsPdf({ report: r, text, clinicName, generatedAt }: { report: PatientAnalytics; text: AnalyticsPdfText; clinicName: string; generatedAt: Date }) {
  const toDate = isPeriodToDate(r.range, clinicToday());
  const isPeso = r.chart === "production";
  const figure = (n: number) => (isPeso ? peso(n) : formatMetric("count", n));
  return (
    <PdfDocument meta={{ title: "Clinic Analytics Report", clinicName, period: r.range, details: [text.title], generatedAt }}>
      <PdfSection eyebrow="Analytics & trends" title={text.title} intro={`${text.sub}. ${periodText(r.range)}${toDate ? ", period to date" : ""}.`}>
        {r.data.kind === "unavailable" ? <PdfEmpty>{r.data.reason}</PdfEmpty> : null}
        {r.data.kind === "columns" ? (
          r.data.points.some((p) => p.value || p.second) ? (
            <>
              <PdfBlock>
                {text.legend ? <PdfLegend items={text.legend} /> : null}
                <PdfColumnChart points={r.data.points.map((p) => ({ label: axisLabel(p, r.unit), value: p.value, second: p.second }))} format={isPeso ? "peso" : "count"} color={text.color} label={text.title} />
              </PdfBlock>
              <PdfBlock title="Figures" keep={false}>
                <PdfTable
                  head={[UNIT_NAMES[r.unit], ...(text.legend ? text.legend.map(([label]) => label) : [isPeso ? "Amount" : "Count"])]}
                  rows={r.data.points.map((p) => [rowLabel(p, r.unit), figure(p.value), ...(p.second === undefined ? [] : [figure(p.second)])])}
                  empty=""
                />
              </PdfBlock>
            </>
          ) : (
            <PdfEmpty>No activity was recorded for this chart during the selected reporting period.</PdfEmpty>
          )
        ) : null}
        {r.data.kind === "rows" ? <Rows rows={r.data.rows} funnel={r.chart === "funnel"} color={text.color} /> : null}
        {text.note ? <PdfNote>{text.note}</PdfNote> : null}
      </PdfSection>
      <PdfAbout
        rows={[
          ["Reporting period", `${periodText(r.range)}${toDate ? " (period to date)" : ""}`],
          ["Comparison period", "Not applicable to this chart"],
          ["Leads in range", formatMetric("count", r.leads)],
          ["Data sources", "iSmile CRM: leads and patient records"],
          ["Generated", formatStamp(generatedAt)],
        ]}
        notes={[`Figures are grouped ${r.unit === "day" ? "by day" : `by ${r.unit}`} to suit the length of the period.`]}
      />
    </PdfDocument>
  );
}

/** A mix or funnel: bars sized against the total (or the funnel's first step) with the share written out. */
function Rows({ rows, funnel, color }: { rows: { label: string; value: number }[]; funnel: boolean; color: string }) {
  const base = funnel ? (rows[0]?.value ?? 0) : rows.reduce((s, b) => s + b.value, 0);
  if (!rows.length || !base) return <PdfEmpty>No activity was recorded for this chart during the selected reporting period.</PdfEmpty>;
  const share = (v: number) => formatMetric("percent", shareOf(v, base) ?? 0);
  return (
    <>
      <PdfBlock>
        <PdfBarChart bars={rows.map((b) => ({ label: b.label, value: b.value, color, display: `${formatMetric("count", b.value)} · ${share(b.value)}` }))} max={base} />
      </PdfBlock>
      <PdfBlock title="Figures" keep={false}>
        <PdfTable head={["", "Count", funnel ? "Of first step" : "Share"]} rows={rows.map((b) => [b.label, formatMetric("count", b.value), share(b.value)])} empty="" />
      </PdfBlock>
    </>
  );
}
