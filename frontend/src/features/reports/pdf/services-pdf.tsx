import { peso } from "@/features/billing/format";
import type { ServicesReport } from "@backend/features/reports/reports.types";
import { BILLING_ENABLED } from "@backend/config/features";
import { formatStamp, monthPeriod, periodText } from "../report-pdf";
import { PdfDocument } from "./pdf-document";
import { formatMetric, fullMonth, periodLabel, shareOf } from "./pdf-format";
import { PdfAbout, PdfBarChart, PdfBlock, PdfEmpty, PdfKpiGrid, PdfNote, PdfSection, PdfTable, type PdfKpi } from "./pdf-kit";

/** Ranked charts show the leaders; the tables below them list every service. */
const CHART_ROWS = 10;
const PERCENT = 100;
const MINUTES_PER_HOUR = 60;

const chairTime = (minutes: number) => `${Math.floor(minutes / MINUTES_PER_HOUR)}h ${String(minutes % MINUTES_PER_HOUR).padStart(2, "0")}m`;

export function ServicesPdf({ report: r, toDate, clinicName, generatedAt }: { report: ServicesReport; toDate: boolean; clinicName: string; generatedAt: Date }) {
  const period = monthPeriod(r.month);
  const periodName = `${periodLabel(fullMonth(r.month))}${toDate ? " (month to date)" : ""}`;
  const booked = [...r.bookings.byService].sort((a, b) => b.bookings - a.bookings);
  const kpis: PdfKpi[] = [
    { label: "Appointments", value: r.bookings.total, format: "count", description: "Booked, excluding cancellations and no-shows" },
    { label: "Average appointment", value: r.bookings.total ? r.bookings.averageMinutes : null, format: "minutes", description: "Booked minutes per appointment" },
    ...(BILLING_ENABLED
      ? ([
          { label: "Service revenue", value: r.revenue, format: "peso", description: "After discounts, without VAT" },
          { label: "Procedures performed", value: r.procedures, format: "count", description: "Dental services invoiced" },
        ] satisfies PdfKpi[])
      : []),
  ];
  return (
    <PdfDocument meta={{ title: "Services Performance Report", clinicName, period: fullMonth(r.month), generatedAt }}>
      <PdfSection eyebrow="Services performance" title="Services" intro={`How each service was booked${BILLING_ENABLED ? " and billed" : ""} in ${periodName}.`}>
        <PdfKpiGrid items={kpis} columns={kpis.length === 2 ? 2 : 3} />
        {booked.length ? (
          <>
            <PdfBlock title="Most booked services" note={booked.length > CHART_ROWS ? `Top ${CHART_ROWS} of ${booked.length} services by bookings` : "Services by bookings"}>
              <PdfBarChart bars={booked.slice(0, CHART_ROWS).map((b) => ({ label: b.label, value: b.bookings, display: `${formatMetric("count", b.bookings)} · ${Math.round(b.share * PERCENT)}%` }))} />
            </PdfBlock>
            <PdfBlock title="Bookings by service" keep={false}>
              <PdfTable
                head={["Service", "Bookings", "Share of visits", "Chair time", "Average visit"]}
                rows={booked.map((b) => [b.label, formatMetric("count", b.bookings), `${Math.round(b.share * PERCENT)}%`, chairTime(b.bookedMinutes), formatMetric("minutes", b.averageMinutes)])}
                empty=""
              />
              <PdfNote>A visit with several services counts once for each, so shares can add up to more than 100%.</PdfNote>
            </PdfBlock>
          </>
        ) : (
          <PdfEmpty>No appointments with services were recorded during the selected reporting period.</PdfEmpty>
        )}
        {BILLING_ENABLED ? <Revenue r={r} /> : null}
      </PdfSection>
      <PdfAbout
        rows={[
          ["Reporting period", `${periodText(period)}${toDate ? " (month to date)" : ""}`],
          ["Comparison period", "Not applicable to this report"],
          ["Data sources", BILLING_ENABLED ? "iSmile CRM: calendar bookings and issued invoices" : "iSmile CRM: calendar bookings"],
          ["Generated", formatStamp(generatedAt)],
        ]}
        notes={["Bookings come from the calendar and leave out cancelled appointments and no-shows.", ...(BILLING_ENABLED ? ["Revenue comes from issued invoices, after discounts and without VAT."] : [])]}
      />
    </PdfDocument>
  );
}

function Revenue({ r }: { r: ServicesReport }) {
  const rows = (list: ServicesReport["byService"]) => list.map((x) => [x.label, formatMetric("count", x.count), peso(x.revenue), formatMetric("percent", shareOf(x.revenue, r.revenue) ?? 0)]);
  const ranked = r.byService;
  const units = ranked.reduce((n, x) => n + x.count, 0);
  if (!ranked.length) return <PdfEmpty>No service revenue was invoiced during the selected reporting period.</PdfEmpty>;
  return (
    <>
      <PdfBlock title="Revenue by service" note={ranked.length > CHART_ROWS ? `Top ${CHART_ROWS} of ${ranked.length} services` : undefined}>
        <PdfBarChart bars={ranked.slice(0, CHART_ROWS).map((x) => ({ label: x.label, value: x.revenue, display: peso(x.revenue) }))} format="peso" />
      </PdfBlock>
      <PdfBlock keep={false}>
        <PdfTable head={["Service or item", "Units", "Revenue", "Share"]} rows={rows(ranked)} total={["Total", formatMetric("count", units), peso(r.revenue), "100%"]} empty="" />
      </PdfBlock>
      <PdfBlock title="Revenue by category" keep={false}>
        <PdfTable head={["Category", "Units", "Revenue", "Share"]} rows={rows(r.byCategory)} empty="No revenue by category." />
      </PdfBlock>
      <PdfBlock title="Revenue and procedures by dentist" keep={false}>
        <PdfTable head={["Dentist", "Procedures", "Revenue", "Share"]} rows={rows(r.byDentist)} empty="No revenue by dentist." />
      </PdfBlock>
      <PdfBlock title="HMO versus self-paying" keep={false}>
        <PdfTable head={["Paid by", "Invoices", "Billed"]} rows={r.payerMix.map((p) => [p.label, formatMetric("count", p.invoices), peso(p.total)])} empty="No invoices yet." />
      </PdfBlock>
    </>
  );
}
