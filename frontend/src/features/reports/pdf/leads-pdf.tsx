import type { LeadsReport } from "@backend/features/reports/reports.types";
import { BILLING_ENABLED } from "@backend/config/features";
import { formatStamp, monthPeriod, periodText } from "../report-pdf";
import { PdfDocument } from "./pdf-document";
import { formatMetric, fullMonth, periodLabel, shareOf } from "./pdf-format";
import { PDF_COLORS, PdfAbout, PdfBarChart, PdfBlock, PdfEmpty, PdfInsight, PdfKpiGrid, PdfNote, PdfSection, PdfShareBar, PdfTable, type PdfKpi } from "./pdf-kit";

const winRate = (won: number, lost: number) => shareOf(won, won + lost);
const percentOrDash = (n: number | null) => (n === null ? "—" : formatMetric("percent", n));
// The last column of the lead tables is the won value, left out while billing is off.
const withValue = <T,>(cells: T[]): T[] => (BILLING_ENABLED ? cells : cells.slice(0, -1));

export function LeadsPdf({ report: r, toDate, clinicName, generatedAt }: { report: LeadsReport; toDate: boolean; clinicName: string; generatedAt: Date }) {
  const p = r.previous;
  const compare = fullMonth(p.month);
  const compareLabel = periodLabel(compare);
  const rate = winRate(r.won, r.lost);
  const consults = r.funnel.find((f) => f.label === "Consult booked")?.value ?? 0;
  const kpis: PdfKpi[] = [
    { label: "Leads received", value: r.received, previous: p.received, format: "count", better: "up", compareLabel, description: "Enquiries that came in this month" },
    { label: "Won", value: r.won, previous: p.won, format: "count", better: "up", compareLabel, description: "Leads closed as won this month" },
    { label: "Terminated", value: r.lost, previous: p.lost, format: "count", better: "down", compareLabel, description: "Leads closed as terminated this month" },
    { label: "Win rate", value: rate, previous: winRate(p.won, p.lost), format: "percent", better: "up", compareLabel, description: "Won ÷ (won + terminated)" },
    BILLING_ENABLED
      ? { label: "Won value", value: r.wonValue, previous: p.wonValue, format: "peso", better: "up", compareLabel, description: "Accepted treatment value of won leads" }
      : { label: "Consults booked", value: consults, format: "count", description: "From this month's leads" },
    {
      label: "Still open",
      value: r.stillOpen,
      format: "count",
      description: `Of this month's leads${r.avgDaysToWin === null ? "" : ` · average ${formatMetric("count", Math.round(r.avgDaysToWin * 10) / 10)} days to win`}`,
    },
  ];
  const sources = r.bySource.filter((s) => s.received > 0).sort((a, b) => b.received - a.received);
  const team = r.byStaff.reduce((t, s) => ({ assigned: t.assigned + s.assigned, calls: t.calls + s.calls }), { assigned: 0, calls: 0 });
  const monthName = `${periodLabel(fullMonth(r.month))}${toDate ? " (month to date)" : ""}`;
  return (
    <PdfDocument meta={{ title: "Monthly Leads Report", clinicName, period: fullMonth(r.month), compare, generatedAt }}>
      <PdfSection eyebrow="Section 01" title="Executive summary" intro={`${monthName} compared with ${compareLabel}.${toDate ? " The month has not ended yet, so figures are month-to-date." : ""}`}>
        <PdfInsight>
          <strong>Bottom line.</strong> {formatMetric("count", r.received)} {r.received === 1 ? "lead" : "leads"} received; {formatMetric("count", r.won)} won and {formatMetric("count", r.lost)} terminated
          {rate === null ? "." : `, a ${formatMetric("percent", rate)} win rate.`}
        </PdfInsight>
        <PdfKpiGrid items={kpis} />
      </PdfSection>
      <PdfSection eyebrow="Section 02" title="Lead sources" intro="Where this month's enquiries came from, and how each platform's leads closed.">
        <PdfBlock title="Leads received by platform">
          {sources.length ? <PdfShareBar parts={sources.map((s) => ({ label: s.source, share: shareOf(s.received, r.received) ?? 0, display: `${formatMetric("count", s.received)} · ${percentOrDash(shareOf(s.received, r.received))}` }))} /> : <PdfEmpty>No enquiries were received this month.</PdfEmpty>}
        </PdfBlock>
        <PdfBlock title="Performance by platform" keep={false}>
          <PdfTable
            head={withValue(["Platform", "Received", "Won", "Terminated", "Win rate", "Won value"])}
            align={withValue(["left", "right", "right", "right", "right", "right"])}
            rows={[...r.bySource].sort((a, b) => b.received - a.received).map((s) => withValue([s.source, s.received, s.won, s.lost, percentOrDash(winRate(s.won, s.lost)), formatMetric("peso", s.value)]))}
            total={withValue(["Total", r.received, r.won, r.lost, percentOrDash(rate), formatMetric("peso", r.wonValue)])}
            empty="No leads were received or closed this month."
          />
          <PdfNote>Received counts this month&apos;s enquiries; won and terminated count leads closed this month, whenever they first came in.</PdfNote>
        </PdfBlock>
      </PdfSection>
      <PdfSection eyebrow="Section 03" title="Conversion and team" intro="How far this month's leads have progressed, and who worked them.">
        <PdfBlock title="Lead conversion funnel" note="Progress of leads received this month">
          {r.received ? (
            <PdfBarChart bars={r.funnel.map((b, i) => ({ label: b.label, value: b.value, color: i === r.funnel.length - 1 ? PDF_COLORS.green : undefined, display: `${formatMetric("count", b.value)} · ${percentOrDash(shareOf(b.value, r.received))}` }))} max={r.received} />
          ) : (
            <PdfEmpty>No leads were received this month.</PdfEmpty>
          )}
        </PdfBlock>
        <PdfBlock title="Team performance" note="Who was assigned and how their calls ended" keep={false}>
          <PdfTable
            head={withValue(["Team member", "Assigned", "Calls", "Won", "Terminated", "Win rate", "Won value"])}
            align={withValue(["left", "right", "right", "right", "right", "right", "right"])}
            rows={r.byStaff.map((s) => withValue([s.name, s.assigned, s.calls, s.won, s.lost, percentOrDash(winRate(s.won, s.lost)), formatMetric("peso", s.value)]))}
            total={withValue(["Total", team.assigned, team.calls, r.won, r.lost, percentOrDash(rate), formatMetric("peso", r.wonValue)])}
            empty="No calls were logged and no leads were closed this month."
          />
        </PdfBlock>
      </PdfSection>
      {r.lost ? (
        <PdfSection eyebrow="Section 04" title="Termination analysis" intro={`${formatMetric("count", r.lost)} ${r.lost === 1 ? "lead was" : "leads were"} terminated this month, by recorded reason.`}>
          <PdfBlock title="Termination reasons">
            <PdfBarChart bars={[...r.lostReasons].sort((a, b) => b.value - a.value).map((b) => ({ label: b.label, value: b.value, color: PDF_COLORS.red, display: `${formatMetric("count", b.value)} · ${percentOrDash(shareOf(b.value, r.lost))}` }))} max={r.lost} />
          </PdfBlock>
        </PdfSection>
      ) : null}
      <PdfAbout
        rows={[
          ["Reporting period", `${periodText(monthPeriod(r.month))}${toDate ? " (month to date)" : ""}`],
          ["Comparison period", `${periodText(compare)} (full month)`],
          ["Data sources", "iSmile CRM: leads, lead activity and call logs"],
          ["Generated", formatStamp(generatedAt)],
        ]}
        notes={[
          "Leads received counts enquiries that came in during the month.",
          "Won and terminated count leads closed during the month, whenever they first came in.",
          "Win rate is won ÷ (won + terminated).",
          ...(BILLING_ENABLED ? ["Won value is the accepted treatment value; amounts billed appear in Billing as treatment is invoiced."] : []),
        ]}
      />
    </PdfDocument>
  );
}
