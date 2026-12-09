import type { ConsultantMetric, ConsultantReport } from "@backend/features/reports/reports.types";
import { BILLING_ENABLED } from "@backend/config/features";
import { formatStamp, periodText } from "../report-pdf";
import { ConsultantAdvicePdf } from "./consultant-advice-pdf";
import { PdfDocument } from "./pdf-document";
import { compareMetric, formatMetric, periodLabel } from "./pdf-format";
import { PdfAbout, PdfBlock, PdfColumns, PdfFindings, PdfInsight, PdfSection, PdfTable } from "./pdf-kit";

const OUTCOME = { good: "Better", bad: "Worse", neutral: "No change" } as const;

/** "48, from 40 (+20%)"; the evidence line for a figure. */
function movement(m: ConsultantMetric) {
  if (m.value === null) return "Not available";
  const change = compareMetric(m);
  return `${formatMetric(m.format, m.value)}${m.previous === null ? "" : `, from ${formatMetric(m.format, m.previous)}`}${change && change.direction !== "flat" ? ` (${change.text})` : ""}`;
}

/** The consultant review as a consultancy report: assessment, supporting figures, findings, then Mia's action plan. */
export function ConsultantPdf({ report: r, summary, clinicName, generatedAt }: { report: ConsultantReport; summary: string; clinicName: string; generatedAt: Date }) {
  const evidence = Object.fromEntries(r.metrics.map((m) => [m.label, movement(m)]));
  return (
    <PdfDocument meta={{ title: "crwdForce Consultant Report", clinicName, period: r.range, compare: r.previous, generatedAt }}>
      <PdfSection eyebrow="Section 01" title="Executive assessment" intro={`${periodLabel(r.range)} compared with the same number of days before (${periodText(r.previous)}).`}>
        <PdfInsight>{summary}</PdfInsight>
        <PdfBlock title="Supporting metrics" note="Verified figures from the clinic's records" keep={false}>
          <PdfTable
            head={["Metric", "This period", "Previous period", "Change", "Outcome"]}
            rows={r.metrics.map((m) => {
              const change = compareMetric(m);
              return [m.label, m.value === null ? "—" : formatMetric(m.format, m.value), m.previous === null ? "—" : formatMetric(m.format, m.previous), change?.text ?? "—", change && m.previous !== null ? OUTCOME[change.tone] : "—"];
            })}
            empty="No figures for this period."
          />
        </PdfBlock>
      </PdfSection>
      <PdfSection eyebrow="Section 02" title="Key findings" intro="Figures that moved the better or the worse way, biggest relative move first.">
        <PdfColumns>
          <PdfBlock title="Strengths" keep={false}>
            <PdfFindings items={r.strengths.map((m) => ({ title: m.label, detail: movement(m) }))} tone="good" empty="No figure improved on the days before." />
          </PdfBlock>
          <PdfBlock title="Watch items" keep={false}>
            <PdfFindings items={r.watch.map((m) => ({ title: m.label, detail: movement(m) }))} tone="bad" empty="No figure slipped against the days before." />
          </PdfBlock>
        </PdfColumns>
      </PdfSection>
      <ConsultantAdvicePdf connected={r.miaConnected} evidence={evidence} />
      <PdfAbout
        rows={[
          ["Reporting period", periodText(r.range)],
          ["Comparison period", periodText(r.previous)],
          ["Data sources", `iSmile CRM: leads, calls and appointments${BILLING_ENABLED ? " and invoices" : ""}`],
          ["Generated", formatStamp(generatedAt)],
        ]}
        notes={["Sections 1 and 2 are calculated from the clinic's records. Section 3 is written by Mia, an AI consultant, and should be reviewed before acting on it."]}
      />
    </PdfDocument>
  );
}
