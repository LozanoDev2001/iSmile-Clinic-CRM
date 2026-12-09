import { peso } from "@/features/billing/format";
import type { CooReport } from "@backend/features/reports/reports.types";
import { BILLING_ENABLED } from "@backend/config/features";
import { formatStamp, monthPeriod, periodText } from "../report-pdf";
import { PdfDocument } from "./pdf-document";
import { formatMetric, fullMonth, periodLabel, shareOf } from "./pdf-format";
import { PDF_COLORS, PdfAbout, PdfBarChart, PdfBlock, PdfColumnChart, HALF_CHART_WIDTH, PdfColumns, PdfEmpty, PdfFindings, PdfInsight, PdfKpiCard, PdfKpiGrid, PdfNote, PdfSection, PdfTable, type PdfKpi } from "./pdf-kit";

export interface CooNote {
  title: string;
  detail: string;
  tag: string;
}

/** The trend chart's width in the right-hand column, in chart units. */
const MONTH_SHORT = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const monthShort = (m: string) => MONTH_SHORT.format(new Date(`${m}-01T00:00:00Z`));
const percentOrDash = (part: number, whole: number) => {
  const share = shareOf(part, whole);
  return share === null ? "—" : `${Math.round(share)}%`;
};

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("en-PH")}`;

/** The monthly COO review as a management report: verified figures first, then what moved, acquisition and the front desk. */
export function CooPdf({ report: r, well, improve, clinicName }: { report: CooReport; well: CooNote[]; improve: CooNote[]; clinicName: string }) {
  const monthName = periodLabel(fullMonth(r.month));
  const compareName = periodLabel(fullMonth(r.compareMonth));
  const periodName = `${monthName}${r.toDate ? " (month to date)" : ""}`;
  const kpis: PdfKpi[] = [
    ...r.kpis.map((k) => ({ ...k, compareLabel: compareName, description: k.detail })),
    ...(BILLING_ENABLED ? [{ label: "Production", value: r.production.value, previous: r.production.previous, format: "peso", better: "up", compareLabel: compareName, description: "Sales invoices issued, VAT included" } satisfies PdfKpi] : []),
  ];
  const leads = r.kpis.find((k) => k.key === "new_leads")?.value ?? 0;
  return (
    <PdfDocument meta={{ title: "Monthly COO Report", clinicName: r.clinicName || clinicName, period: fullMonth(r.month), compare: fullMonth(r.compareMonth), generatedAt: r.generatedAt, preparedFor: r.preparedFor }}>
      <PdfSection eyebrow="Section 01" title="Operational overview" intro={`${periodName} compared with ${compareName}, from the clinic's lead and appointment records.`}>
        <Focus r={r} compareName={compareName} />
        <PdfBlock title="Scorecard" note={`${monthName} against ${compareName}`} keep={false}>
          <PdfKpiGrid items={kpis} />
        </PdfBlock>
        <PdfInsight>
          <b>Bottom line.</b> {monthName}
          {r.toDate ? " so far" : ""}: {formatMetric("count", leads)} new lead{leads === 1 ? "" : "s"},{" "}
          {r.focus.value === null ? "no leads to measure the booking rate" : `a ${formatMetric("percent", r.focus.value)} booking rate (${r.focus.booked} of ${r.focus.leads} leads)`}
          {BILLING_ENABLED ? ` and ${peso(r.production.value)} in production.` : "."}
        </PdfInsight>
      </PdfSection>
      <PdfSection eyebrow="Section 02" title="Performance review" intro={`Scorecard figures that moved against ${compareName}. These are verified figures, not recommendations.`}>
        <PdfColumns>
          <PdfBlock title="What went well" keep={false}>
            <PdfFindings items={well.map((n) => ({ title: `${n.title} (${n.tag})`, detail: n.detail }))} tone="good" empty={`Nothing improved on ${compareName}.`} />
          </PdfBlock>
          <PdfBlock title="Risks and concerns" keep={false}>
            <PdfFindings items={improve.map((n) => ({ title: `${n.title} (${n.tag})`, detail: n.detail }))} tone="bad" empty={`Nothing slipped against ${compareName}.`} />
          </PdfBlock>
        </PdfColumns>
        <PdfNote>This report does not generate recommendations. The crwdForce consultant report lists Mia&apos;s recommended actions for a chosen period.</PdfNote>
      </PdfSection>
      <Acquisition r={r} monthName={monthName} compareName={compareName} />
      <Training t={r.training} />
      <PdfAbout
        rows={[
          ["Reporting period", `${periodText(monthPeriod(r.month))}${r.toDate ? " (month to date)" : ""}`],
          ["Comparison period", periodText(fullMonth(r.compareMonth))],
          ["Prepared for", r.preparedFor],
          ["Data sources", `iSmile CRM: leads, calls, appointments${BILLING_ENABLED ? ", invoices" : ""} and Front Desk Academy drills`],
          ["Generated", formatStamp(r.generatedAt)],
        ]}
        notes={["Lead-to-booking rate is leads created in the month that booked a visit ÷ all leads created that month.", ...r.kpis.map((k) => `${k.label}: ${k.detail}`)]}
      />
    </PdfDocument>
  );
}

function Focus({ r, compareName }: { r: CooReport; compareName: string }) {
  const f = r.focus;
  const known = f.trend.filter((p): p is { month: string; value: number } => p.value !== null);
  const card: PdfKpi = { label: "Lead-to-booking rate · focus KPI", value: f.value, previous: f.previous, format: "percent", better: "up", compareLabel: compareName, description: f.value === null ? "No leads this month" : `${f.booked} of ${f.leads} leads booked a visit` };
  return (
    <PdfBlock title="Focus KPI">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-start gap-[16pt]">
        <PdfKpiCard k={card} />
        {known.length > 1 ? (
          <div className="flex flex-col gap-[4pt]">
            <span className="text-[9pt] font-medium text-(--pdf-muted)">3-month trend</span>
            <PdfColumnChart points={known.map((p) => ({ label: monthShort(p.month), value: p.value }))} format="percent" line label="Lead-to-booking rate over three months" width={HALF_CHART_WIDTH} />
          </div>
        ) : (
          <PdfNote>Not enough months with leads to show a trend.</PdfNote>
        )}
      </div>
    </PdfBlock>
  );
}

function Acquisition({ r, monthName, compareName }: { r: CooReport; monthName: string; compareName: string }) {
  const sources = [...r.sources].sort((a, b) => b.current - a.current);
  const cityTotal = r.cities.reduce((s, c) => s + c.value, 0);
  return (
    <PdfSection eyebrow="Section 03" title="Patient acquisition" intro="Where leads came from, where they live, and how far each platform's leads got.">
      {sources.length ? (
        <>
          <PdfBlock title="Leads by source" note={`${monthName} against ${compareName}`}>
            <PdfBarChart
              bars={sources.map((s) => ({ label: s.label, value: s.current, previous: s.previous, display: `${s.current} (was ${s.previous})` }))}
              legend={[
                [monthName, PDF_COLORS.blue],
                [compareName, PDF_COLORS.comparison],
              ]}
            />
          </PdfBlock>
          <PdfBlock keep={false}>
            <PdfTable
              head={["Source", compareName, monthName, "Change"]}
              rows={sources.map((s) => [s.label, formatMetric("count", s.previous), formatMetric("count", s.current), signed(s.current - s.previous)])}
              total={["Total", formatMetric("count", sources.reduce((n, s) => n + s.previous, 0)), formatMetric("count", sources.reduce((n, s) => n + s.current, 0)), ""]}
              empty=""
            />
          </PdfBlock>
        </>
      ) : (
        <PdfEmpty>No leads were recorded in either month.</PdfEmpty>
      )}
      <PdfBlock title="Where leads live" note={`City of residence · ${formatMetric("count", cityTotal)} leads`}>
        {cityTotal ? (
          <PdfBarChart bars={r.cities.map((c) => ({ label: c.label, value: c.value, display: `${c.value} · ${percentOrDash(c.value, cityTotal)}` }))} max={cityTotal} />
        ) : (
          <PdfEmpty>No leads this month.</PdfEmpty>
        )}
        <PdfNote>From the city picked when each lead was added; leads without one are counted as Not recorded.</PdfNote>
      </PdfBlock>
      {r.funnels.length ? (
        <PdfBlock title="Lead funnel by platform" note="This month's leads from each platform, by how far they got" keep={false}>
          <PdfTable
            head={["Platform", "Leads", "Contacted", "Booked", "Treated", "Lead → booked", "Booked → treated"]}
            rows={r.funnels.map((f) => [f.source, f.leads, f.contacted, f.booked, f.treated, percentOrDash(f.booked, f.leads), percentOrDash(f.treated, f.booked)])}
            empty=""
          />
        </PdfBlock>
      ) : null}
    </PdfSection>
  );
}

function Training({ t }: { t: CooReport["training"] }) {
  const accuracy = (r: { correct: number; answered: number }) => percentOrDash(r.correct, r.answered);
  const tiles: PdfKpi[] = [
    { label: "Drills completed", value: t.drills, format: "count", description: `${formatMetric("count", t.answers)} answers` },
    { label: "Team accuracy", value: t.accuracy === null ? null : Math.round(t.accuracy), format: "percent", description: "First-try answers" },
    { label: "Safety misses", value: t.safetyMisses, format: "count", description: "Wrong answers to safety questions" },
  ];
  return (
    <PdfSection eyebrow="Section 04" title="Staff efficiency" intro="Front Desk Academy drills answered by the front desk team this month.">
      {t.answers ? (
        <>
          <PdfKpiGrid items={tiles} />
          <PdfColumns>
            <PdfBlock title="Accuracy by staff" keep={false}>
              <PdfTable head={["Staff", "Correct", "Answered", "Accuracy"]} rows={t.byStaff.map((s) => [s.name, s.correct, s.answered, accuracy(s)])} empty="No answers by staff." />
            </PdfBlock>
            <PdfBlock title="Mastery by unit" keep={false}>
              <PdfTable head={["Unit", "Correct", "Answered", "Accuracy"]} rows={t.byTopic.map((u) => [u.topic, u.correct, u.answered, accuracy(u)])} empty="No answers by unit." />
            </PdfBlock>
          </PdfColumns>
        </>
      ) : (
        <PdfEmpty>No Front Desk Academy drills were answered this month.</PdfEmpty>
      )}
    </PdfSection>
  );
}
