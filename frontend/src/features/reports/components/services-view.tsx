import { cn } from "@/lib/utils";
import type { ServicesReport } from "@backend/features/reports/reports.types";
import { monthPeriod } from "../report-pdf";
import { fullMonth, reportFileName } from "../pdf/pdf-format";
import { ServicesPdf } from "../pdf/services-pdf";
import { DownloadPdfButton } from "./download-pdf-button";
import { ReportDocument } from "./report-document";
import { AmountTable, KpiCard, MonthNav, type Kpi } from "./sales-view";
import { BILLING_ENABLED } from "@backend/config/features";

const SERVICES_TITLE = "Services report";
const PERCENT = 100;
const card = "report-card flex min-w-0 flex-col gap-3 rounded-[24px] bg-gradient-to-b from-white to-[#FAFCFF] p-5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]";
const th = "py-2 text-[11px] font-medium tracking-[0.06em] text-[#5E6B7E] uppercase";

const hoursText = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;

/** Monthly revenue and bookings by service, category and dentist; revenue is after discounts and without VAT, from issued invoices. Bookings only while billing is off. */
export function ServicesView({ report: r, thisMonth, clinicName }: { report: ServicesReport; thisMonth: string; clinicName: string }) {
  const period = monthPeriod(r.month);
  const toDate = r.month === thisMonth;
  const hmoShare = r.payerMix[0];
  const allInvoices = r.payerMix.reduce((n, p) => n + p.invoices, 0);
  const bookingKpis: Kpi[] = [
    { label: "Appointments", value: r.bookings.total, peso: false, sub: "Booked, excluding cancellations and no-shows" },
    { label: "Average appointment", value: r.bookings.averageMinutes, peso: false, sub: "Minutes per booking" },
  ];
  const kpis: Kpi[] = BILLING_ENABLED
    ? [
        { label: "Service revenue", value: r.revenue, peso: true, sub: "After discounts, without VAT" },
        { label: "Procedures performed", value: r.procedures, peso: false, sub: "Dental services invoiced" },
        ...bookingKpis,
        { label: "HMO bills", value: hmoShare.invoices, peso: false, sub: allInvoices ? `${Math.round((hmoShare.invoices / allInvoices) * PERCENT)}% of ${allInvoices} invoices` : "No invoices yet" },
      ]
    : bookingKpis;
  const revenueRows = (rows: ServicesReport["byService"]) => rows.map((x) => ({ label: x.label, invoices: x.count, amount: x.revenue }));

  return (
    <ReportDocument
      title={SERVICES_TITLE}
      period={period}
      details={[toDate ? "Month to date" : "Closed month"]}
      pdf={<ServicesPdf report={r} toDate={toDate} clinicName={clinicName} generatedAt={new Date()} />}
    >
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <MonthNav tab="services" month={r.month} thisMonth={thisMonth} />
        <span className="text-xs text-[#5E6B7E]">{BILLING_ENABLED ? "Revenue from issued invoices · bookings from the calendar" : "Bookings from the calendar"}</span>
        <DownloadPdfButton fileName={reportFileName(clinicName, "Services", fullMonth(r.month))} className="ml-auto" />
      </div>
      <div className={cn("grid grid-cols-2 gap-3", BILLING_ENABLED && "lg:grid-cols-5 print:grid-cols-5!")}>
        {kpis.map((k, i) => (
          <KpiCard key={k.label} k={k} i={i} />
        ))}
      </div>
      {BILLING_ENABLED ? (
        <div className="grid gap-4 xl:grid-cols-3 xl:items-start print:grid-cols-3! print:items-start">
          <AmountTable title="Revenue by service" head={["Service or item", "Units", "Revenue"]} rows={revenueRows(r.byService)} />
          <AmountTable title="Revenue by category" head={["Category", "Units", "Revenue"]} rows={revenueRows(r.byCategory)} />
          <AmountTable title="Revenue and procedures by dentist" head={["Dentist", "Procedures", "Revenue"]} rows={revenueRows(r.byDentist)} />
        </div>
      ) : null}
      <div className={cn("grid gap-4", BILLING_ENABLED && "xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:items-start print:grid-cols-[2fr_1fr]! print:items-start")}>
        <section aria-label="Bookings by service" className={card}>
          <h2 className="text-[15px] font-semibold text-[#0E2A47]">Most booked services and utilisation</h2>
          {r.bookings.byService.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-[13px]">
                <thead>
                  <tr className="border-b-[1.5px] border-[#0E2A47]">
                    <th className={cn(th, "text-left")}>Service</th>
                    <th className={cn(th, "text-right")}>Bookings</th>
                    <th className={cn(th, "text-right")}>Share of visits</th>
                    <th className={cn(th, "text-right")}>Chair time</th>
                    <th className={cn(th, "text-right")}>Average visit</th>
                  </tr>
                </thead>
                <tbody>
                  {r.bookings.byService.map((b) => (
                    <tr key={b.label} className="border-b border-[#EDF0F4] last:border-0">
                      <td className="py-2.5">{b.label}</td>
                      <td className="py-2.5 text-right tabular-nums">{b.bookings}</td>
                      <td className="py-2.5 text-right tabular-nums">{Math.round(b.share * PERCENT)}%</td>
                      <td className="py-2.5 text-right tabular-nums">{hoursText(b.bookedMinutes)}</td>
                      <td className="py-2.5 text-right tabular-nums">{b.averageMinutes} min</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-4 text-sm text-[#5E6B7E]">No appointments with services this month.</p>
          )}
          <p className="text-[11px] text-[#5E6B7E]">A visit with several services counts once for each, so shares can add up to more than 100%.</p>
        </section>
        {BILLING_ENABLED ? (
          <AmountTable title="HMO versus self-paying" head={["Paid by", "Invoices", "Billed"]} rows={r.payerMix.map((p) => ({ label: p.label, invoices: p.invoices, amount: p.total }))} />
        ) : null}
      </div>
    </ReportDocument>
  );
}
