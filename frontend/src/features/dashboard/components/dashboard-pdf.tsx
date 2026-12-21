import { addDays } from "@/config/clinic";
import { BILLING_ENABLED } from "@backend/config/features";
import type { BillingOverview } from "@backend/features/billing/billing.types";
import type { ClinicKpi, ClinicKpis, LeadPerformance, OwnerMonth } from "@backend/features/dashboard/dashboard.types";
import type { PatientStats } from "@backend/features/patients/patients.types";
import { formatStamp, periodText, type ReportPeriod } from "@/features/reports/report-pdf";
import { PdfDocument } from "@/features/reports/pdf/pdf-document";
import { formatMetric, fullMonth, periodLabel, shareOf } from "@/features/reports/pdf/pdf-format";
import { PdfAbout, PdfBlock, PdfColumnChart, PdfColumns, HALF_CHART_WIDTH, PdfFindings, PdfInsight, PdfKpiGrid, PdfNote, PdfSection, PdfTable, type PdfKpi } from "@/features/reports/pdf/pdf-kit";
import { kpiMoves } from "@/features/reports/pdf/overview-insights";

const SECONDS_PER_MINUTE = 60;
const DAY = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const dayLabel = (d: string) => DAY.format(new Date(`${d}T00:00:00Z`));
const monthLabel = (m: string) => MONTH.format(new Date(`${m}-01T00:00:00Z`));

interface DashboardPdfProps {
  /** True for the owner dashboard; false for the front desk's KPI-only view. */
  owner: boolean;
  clinicName: string;
  preparedFor: string;
  kpis: ClinicKpis;
  leads: LeadPerformance | null;
  month: OwnerMonth | null;
  billing: BillingOverview | null;
  patients: PatientStats | null;
  generatedAt: Date;
}

/** The KPI window's comparison: the same number of days just before it. */
const kpiComparePeriod = (k: ClinicKpis): ReportPeriod => ({ from: addDays(k.from, -k.days), to: addDays(k.from, -1) });

type DashboardKpi = PdfKpi & { key: string; definition: string };

/** Response time is stored in seconds; the PDF reports it in minutes. */
function toPdfKpi(k: ClinicKpi, compareLabel: string): DashboardKpi {
  const format = k.format === "seconds" ? "minutes" : k.format;
  const scale = (n: number | null) => (n === null || format !== "minutes" ? n : n / SECONDS_PER_MINUTE);
  return {
    key: k.key,
    label: k.label,
    value: scale(k.value),
    previous: scale(k.previous),
    format,
    better: k.lowerIsBetter ? "down" : "up",
    description: k.detail.charAt(0).toUpperCase() + k.detail.slice(1),
    definition: k.info,
    compareLabel,
  };
}

export function DashboardPdf({ owner, clinicName, preparedFor, kpis, leads, month, billing, patients, generatedAt }: DashboardPdfProps) {
  const period = { from: kpis.from, to: kpis.to };
  const compare = kpiComparePeriod(kpis);
  const cards = kpis.kpis.map((k) => toPdfKpi(k, `the ${kpis.days} days before`));
  const monthPeriod = month ? fullMonth(month.month) : null;
  return (
    <PdfDocument meta={{ title: owner ? "Clinic Dashboard Report" : "Front Desk Dashboard Report", clinicName, period, compare, generatedAt, preparedFor }}>
      <Indicators cards={cards} period={period} compare={compare} days={kpis.days} />
      <Changes cards={cards} leads={leads} />
      {month && monthPeriod ? <ThisMonth month={month} billing={billing} patients={patients} period={monthPeriod} /> : null}
      <PdfAbout
        rows={[
          ["KPI period", `${periodText(period)} (${kpis.days} days, to date)`],
          ["Comparison period", periodText(compare)],
          ...(monthPeriod ? [["Monthly figures", `${periodLabel(monthPeriod)}, month to date`] as [string, string]] : []),
          ["Data sources", `iSmile CRM: leads, appointments, patient messages${month ? ", patients" : ""}${billing ? " and invoices" : ""}`],
          ["Generated", formatStamp(generatedAt)],
        ]}
        notes={cards.map((k) => `${k.label}: ${k.definition}`)}
      />
    </PdfDocument>
  );
}

function Indicators({ cards, period, compare, days }: { cards: DashboardKpi[]; period: ReportPeriod; compare: ReportPeriod; days: number }) {
  const leads = cards.find((k) => k.key === "leads");
  const bookingRate = cards.find((k) => k.key === "booking-rate");
  return (
    <PdfSection eyebrow="Section 01" title="Leading indicators" intro={`The last ${days} days (${periodText(period)}) compared with the ${days} days before (${periodText(compare)}).`}>
      {leads?.value != null ? (
        <PdfInsight>
          <strong>Bottom line.</strong> {formatMetric("count", leads.value)} new {leads.value === 1 ? "lead" : "leads"} in the period
          {bookingRate?.value != null ? `, and ${formatMetric("percent", bookingRate.value)} of them booked a visit.` : "."}
        </PdfInsight>
      ) : null}
      <PdfKpiGrid items={cards} />
    </PdfSection>
  );
}

function Changes({ cards, leads }: { cards: DashboardKpi[]; leads: LeadPerformance | null }) {
  const moves = kpiMoves(cards);
  return (
    <PdfSection eyebrow="Section 02" title="What changed" intro={leads ? `How the indicators moved, and the leads created each day from ${periodText(leads)}.` : "How the indicators moved against the days before."}>
      <PdfColumns>
        <PdfBlock title="Improved" note="Moved the better way against the days before" keep={false}>
          <PdfFindings items={moves.improved} tone="good" empty="No figure improved on the days before." />
        </PdfBlock>
        <PdfBlock title="Declined" note="Moved the worse way against the days before" keep={false}>
          <PdfFindings items={moves.declined} tone="bad" empty="No figure declined against the days before." />
        </PdfBlock>
      </PdfColumns>
      {leads ? <LeadFlow leads={leads} /> : null}
    </PdfSection>
  );
}

function LeadFlow({ leads }: { leads: LeadPerformance }) {
  const sum = (pick: (d: LeadPerformance["days"][number]) => number) => leads.days.reduce((n, d) => n + pick(d), 0);
  const total = sum((d) => d.total);
  const converted = sum((d) => d.converted);
  const terminated = sum((d) => d.terminated);
  const share = (n: number) => {
    const s = shareOf(n, total);
    return s === null ? "—" : formatMetric("percent", s);
  };
  return (
    <PdfColumns>
      <PdfBlock title="Leads per day" note="Converted leads in blue, the rest in grey">
        <PdfColumnChart label="Leads per day" points={leads.days.map((d) => ({ label: dayLabel(d.date), value: d.converted, second: Math.max(0, d.total - d.converted) }))} width={HALF_CHART_WIDTH} />
      </PdfBlock>
      <PdfBlock title="Outcome of the period's leads">
        <PdfTable
          head={["Outcome", "Leads", "Share"]}
          align={["left", "right", "right"]}
          rows={[
            ["Converted", converted, share(converted)],
            ["Terminated", terminated, share(terminated)],
            ["Still open", total - converted - terminated, share(total - converted - terminated)],
          ]}
          total={["Total", total, total ? "100%" : "—"]}
          empty="No leads were created in this period."
        />
        <PdfNote>Each lead is counted on the day it was created, with its outcome as it stands now.</PdfNote>
      </PdfBlock>
    </PdfColumns>
  );
}

function ThisMonth({ month, billing, patients, period }: { month: OwnerMonth; billing: BillingOverview | null; patients: PatientStats | null; period: ReportPeriod }) {
  const current = month.trend.at(-1);
  const previous = month.trend.at(-2);
  const lastMonth = previous ? monthLabel(previous.month) : undefined;
  const activity: PdfKpi[] = [
    { label: "Patient visits", value: month.visits, format: "count", description: `${formatMetric("count", month.patientsSeen)} ${month.patientsSeen === 1 ? "patient" : "patients"} seen` },
    ...(patients ? [{ label: "New patient files", value: patients.createdSince, format: "count" as const, description: `${formatMetric("count", patients.total)} patients on file in total` }] : []),
  ];
  const money: PdfKpi[] =
    billing && current
      ? [
          { label: "Net revenue", value: current.revenue, previous: previous?.revenue ?? null, format: "peso", better: "up", compareLabel: lastMonth ? `${lastMonth} (full month)` : undefined, description: "Billed less VAT, void invoices left out" },
          { label: "Collected", value: billing.collectedThisMonth, previous: billing.collectedLastMonthToDate, format: "peso", better: "up", compareLabel: lastMonth ? `the same days of ${lastMonth}` : undefined, description: "Payments received this month" },
          { label: "Owed to the clinic", value: billing.unpaidBalance + billing.hmoPending, format: "peso", description: "Unpaid patient and HMO balances today" },
        ]
      : [];
  const showMoney = BILLING_ENABLED && billing !== null;
  return (
    <PdfSection eyebrow="Section 03" title="This month" intro={`${periodLabel(period)} so far, from the calendar${showMoney ? " and billing" : ""}.`}>
      <PdfKpiGrid items={[...activity, ...money]} />
      {showMoney && billing ? (
        <>
          <PdfColumns>
            <PdfBlock title="Net revenue by month">
              <PdfColumnChart label="Net revenue by month" format="peso" width={HALF_CHART_WIDTH} points={month.trend.map((m) => ({ label: monthLabel(m.month), value: m.revenue }))} />
            </PdfBlock>
            <PdfBlock title="Cash position">
              <PdfTable
                head={["Item", "Amount"]}
                align={["left", "right"]}
                rows={[
                  ["Owed by patients", formatMetric("peso", billing.unpaidBalance)],
                  ["Owed by HMOs", formatMetric("peso", billing.hmoPending)],
                  ["Collected today", formatMetric("peso", billing.collectedToday)],
                  ["Collected this month", formatMetric("peso", billing.collectedThisMonth)],
                ]}
                empty="No billing figures yet."
              />
            </PdfBlock>
          </PdfColumns>
          {billing.pendingVoids.length ? (
            <PdfInsight>
              {billing.pendingVoids.length} invoice {billing.pendingVoids.length === 1 ? "void is" : "voids are"} waiting for approval.
            </PdfInsight>
          ) : null}
        </>
      ) : null}
      <PdfBlock title="Dentist activity" note="Completed visits this month">
        <PdfTable
          head={["Dentist", "Visits", ...(showMoney ? ["Net revenue"] : [])]}
          align={["left", "right", "right"]}
          rows={[...month.team].sort((a, b) => b.visits - a.visits).map((d) => [d.name, d.visits, ...(showMoney ? [formatMetric("peso", d.revenue)] : [])])}
          empty="No visits completed this month yet."
        />
      </PdfBlock>
    </PdfSection>
  );
}
