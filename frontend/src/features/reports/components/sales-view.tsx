import Link from "next/link";
import { methodLabel, peso } from "@/features/billing/format";
import { cn } from "@/lib/utils";
import { ScrollNav } from "./scroll-nav";
import type { Bar, SalesReport, SalesRow } from "@backend/features/reports/reports.types";
import { reportsHref } from "../report-params";
import { CountUp } from "./count-up";
import { monthPeriod, pdfFileName } from "../report-pdf";
import { DownloadPdfButton } from "./download-pdf-button";
import { ReportDocument } from "./report-document";
import { SalesInvoices } from "./sales-invoices";

const MONTHS_SHOWN = 4;
const SALES_TITLE = "Monthly sales report";
const STAGGER_MS = 40;

const card = "report-card flex min-w-0 flex-col gap-3 rounded-[24px] bg-gradient-to-b from-white to-[#FAFCFF] p-5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]";
const th = "py-2 text-[11px] font-medium tracking-[0.06em] text-[#5E6B7E] uppercase";
const asDate = (m: string) => new Date(`${m}-01T00:00:00Z`);
const monthName = (m: string) => new Intl.DateTimeFormat("en-PH", { month: "long", timeZone: "UTC" }).format(asDate(m));
const monthYear = (m: string) => new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" }).format(asDate(m));
const shift = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);

export interface Kpi {
  label: string;
  value: number;
  peso: boolean;
  sub: string;
  tone?: string;
}

export function KpiCard({ k, i }: { k: Kpi; i: number }) {
  return (
    <div className="report-card report-fade flex min-w-0 flex-col gap-1 rounded-[20px] bg-gradient-to-b from-white to-[#FAFCFF] px-3.5 py-3 sm:px-4 sm:py-3.5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]" style={{ animationDelay: `${i * STAGGER_MS}ms` }}>
      <span className="text-xs font-medium text-[#46566B]">{k.label}</span>
      <CountUp value={k.value} kind={k.peso ? "peso" : "count"} className={cn("text-lg sm:text-[22px] leading-tight tabular-nums", k.tone ?? "text-[#0E2A47]")} />
      <span className="text-[11px] text-[#5E6B7E]">{k.sub}</span>
    </div>
  );
}

/** Label, optional invoice count and an amount, one row each. */
export function AmountTable({ title, head, rows }: { title: string; head: string[]; rows: { label: string; invoices?: number; amount: number }[] }) {
  return (
    <section aria-label={title} className={card}>
      <h2 className="text-[15px] font-semibold text-[#0E2A47]">{title}</h2>
      {rows.length ? (
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b-[1.5px] border-[#0E2A47]">
              {head.map((h, i) => (
                <th key={h} className={cn(th, i === 0 ? "text-left" : "text-right")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.label} className="report-fade border-b border-[#EDF0F4] last:border-0" style={{ animationDelay: `${i * STAGGER_MS}ms` }}>
                <td className="py-2.5">{r.label}</td>
                {r.invoices === undefined ? null : <td className="py-2.5 text-right tabular-nums">{r.invoices}</td>}
                <td className="py-2.5 text-right tabular-nums">{peso(r.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="py-4 text-sm text-[#5E6B7E]">Nothing this month.</p>
      )}
    </section>
  );
}

const salesRows = (rows: SalesRow[]) => rows.map((r) => ({ label: r.label, invoices: r.invoices, amount: r.billed }));
const methodRows = (bars: Bar[]) => bars.map((b) => ({ label: methodLabel(b.label), amount: b.value }));

/** The last few months as links; the current month is marked "to date". */
export function MonthNav({ tab, month, thisMonth }: { tab: string; month: string; thisMonth: string }) {
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => shift(thisMonth, i + 1 - MONTHS_SHOWN));
  return (
    <ScrollNav label="Month" className="rounded-full bg-white p-1 shadow-[0_1px_2px_rgba(14,42,71,0.06)]">
      {months.map((m) => (
        <Link
          key={m}
          href={reportsHref({ tab, month: m })}
          aria-current={m === month ? "page" : undefined}
          className={cn("inline-flex h-9 items-center rounded-full px-4 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#1D5296]/40", m === month ? "bg-[#0E2A47] font-semibold text-white" : "text-[#46566B] hover:text-[#0E2A47]")}
        >
          {monthName(m)}
          {m === thisMonth ? " · to date" : ""}
        </Link>
      ))}
    </ScrollNav>
  );
}

/** Monthly sales report: the month's billing totals, breakdowns and every invoice, matching Billing. */
export function SalesView({ report: r, thisMonth }: { report: SalesReport; thisMonth: string }) {
  const toDate = r.month === thisMonth;
  const period = monthPeriod(r.month);
  const cancelled = r.invoices.filter((i) => i.status === "void").length;
  const open = r.invoices.filter((i) => i.status !== "void" && i.balance > 0).length;
  const kpis: Kpi[] = [
    { label: "Invoices issued", value: r.invoiceCount, peso: false, sub: cancelled ? `${cancelled} cancelled, kept on file` : "None cancelled" },
    { label: "Gross sales", value: r.gross, peso: true, sub: "Before discounts" },
    { label: "Discounts", value: r.discounts, peso: true, sub: "Senior citizen and PWD", tone: "text-[#1F7A4C]" },
    { label: "VAT", value: r.vat, peso: true, sub: "12% on VATable sales" },
    { label: "Total billed", value: r.total, peso: true, sub: "Amount due on invoices", tone: "text-[#1D5296]" },
    { label: "Collected", value: r.collected, peso: true, sub: "Payments received this month", tone: "text-[#1F7A4C]" },
    { label: "Unpaid balances", value: r.unpaid, peso: true, sub: `${open} invoice${open === 1 ? "" : "s"} open`, tone: "text-[#B42318]" },
  ];

  return (
    <ReportDocument title={SALES_TITLE} period={period} details={[toDate ? "Month to date" : "Closed month"]}>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <MonthNav tab="sales" month={r.month} thisMonth={thisMonth} />
        <span className="text-xs text-[#5E6B7E]">{toDate ? "Month to date · figures tie to Billing" : "Closed month · figures tie to Billing"}</span>
        <DownloadPdfButton fileName={pdfFileName(SALES_TITLE, period)} className="ml-auto" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7 print:grid-cols-4!">
        {kpis.map((k, i) => (
          <KpiCard key={k.label} k={k} i={i} />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3 xl:items-start print:grid-cols-3! print:items-start">
        <AmountTable title="Sales by dentist" head={["Dentist", "Invoices", "Billed"]} rows={salesRows(r.byDentist)} />
        <AmountTable title="Sales by payer" head={["Payer", "Invoices", "Billed"]} rows={salesRows(r.byPayer)} />
        <AmountTable title="Collections by payment method" head={["Method", "Collected"]} rows={methodRows(r.byMethod)} />
      </div>
      <SalesInvoices invoices={r.invoices} title={`Sales invoices · ${monthYear(r.month)}`} />
    </ReportDocument>
  );
}

