"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { STATUS_META, formatOn, peso } from "@/features/billing/format";
import { cn } from "@/lib/utils";
import type { InvoiceStatus } from "@backend/features/billing/billing.types";
import type { SalesInvoiceRow } from "@backend/features/reports/reports.types";

const PAGE_SIZE = 15;
const STAGGER_MS = 25;
const FILTERS: [InvoiceStatus | "all", string][] = [
  ["all", "All"],
  ["paid", "Paid"],
  ["part_paid", "Partially paid"],
  ["issued", "Unpaid"],
  ["void", "Cancelled"],
];
const PILL: Record<string, string> = {
  paid: "bg-[#E7F6EE] text-[#1F7A4C]",
  part_paid: "bg-[#FFF1DC] text-[#A55A00]",
  issued: "bg-[#FDECEA] text-[#B42318]",
  void: "bg-[#EEF1F5] text-[#5E6B7E]",
};

const th = "py-2 pr-3 text-[11px] font-medium tracking-[0.06em] text-[#5E6B7E] uppercase";
const money = (n: number) => (n ? peso(n) : "—");

function Row({ i, n }: { i: SalesInvoiceRow; n: number }) {
  return (
    <tr className={cn("report-fade border-b border-[#EDF0F4]", i.status === "void" && "text-[#9AA6B6]")} style={{ animationDelay: `${n * STAGGER_MS}ms` }}>
      <td className="py-2.5 pr-3 whitespace-nowrap">
        <Link href={`/billing/invoices/${i.id}`} className="text-[#1D5296] underline underline-offset-2">
          {i.number}
        </Link>
      </td>
      <td className="py-2.5 pr-3 whitespace-nowrap">{formatOn(i.issuedAt)}</td>
      <td className="py-2.5 pr-3" title={i.patientNo}>
        {i.patient}
      </td>
      <td className="py-2.5 pr-3 whitespace-nowrap">{i.dentist ?? "—"}</td>
      <td className="py-2.5 pr-3 whitespace-nowrap">{i.payer}</td>
      <td className="max-w-[360px] truncate py-2.5 pr-3 print:max-w-none print:whitespace-normal" title={i.services}>
        {i.services}
      </td>
      <td className="py-2.5 pr-3 text-right tabular-nums">{peso(i.total)}</td>
      <td className="py-2.5 pr-3 text-right text-[#1F7A4C] tabular-nums">{money(i.paid)}</td>
      <td className="py-2.5 pr-3 text-right text-[#B42318] tabular-nums">{money(i.balance)}</td>
      <td className="py-2.5">
        <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold", PILL[i.status] ?? PILL.void)}>{STATUS_META[i.status as InvoiceStatus]?.label ?? i.status}</span>
      </td>
    </tr>
  );
}

/** The month's invoices with status filters, search and pages; figures stay those from the server. */
export function SalesInvoices({ invoices, title }: { invoices: SalesInvoiceRow[]; title: string }) {
  const [status, setStatus] = useState<InvoiceStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const needle = query.trim().toLowerCase();
  const shown = invoices.filter((i) => (status === "all" || i.status === status) && (!needle || [i.number, i.patient, i.patientNo].some((v) => v.toLowerCase().includes(needle))));
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rows = shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const counted = shown.filter((i) => i.status !== "void");
  const narrowed = [status === "all" ? "" : `Status: ${FILTERS.find(([v]) => v === status)?.[1]}`, needle ? `Search: “${query.trim()}”` : ""].filter(Boolean).join(" · ");
  const total = (key: "total" | "paid" | "balance") => peso(counted.reduce((s, i) => s + i[key], 0));
  const pick = (next: typeof status) => {
    setStatus(next);
    setPage(0);
  };

  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3 rounded-[24px] bg-gradient-to-b from-white to-[#FAFCFF] p-5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]">
      <div className="flex flex-wrap items-start justify-between gap-3 print:break-after-avoid">
        <div>
          <h2 className="text-[15px] font-semibold text-[#0E2A47]">{title}</h2>
          <p className="text-xs text-[#5E6B7E]">
            {shown.length} of {invoices.length} invoices<span className="print:hidden"> · click an invoice number to open it in Billing</span>
            {narrowed ? <span className="hidden print:inline"> · {narrowed}</span> : null}
          </p>
        </div>
        <label className="relative print:hidden">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#8A97A8]" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Search invoice no. or patient"
            aria-label="Search invoice number or patient"
            className="h-10 w-64 rounded-full border border-[#D5DCE5] bg-white pr-4 pl-10 text-[13px] outline-none focus-visible:border-[#1D5296]"
          />
        </label>
      </div>
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2 print:hidden">
        {FILTERS.map(([value, label]) => {
          const n = value === "all" ? invoices.length : invoices.filter((i) => i.status === value).length;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={status === value}
              onClick={() => pick(value)}
              className={cn("h-8 rounded-full border px-3 text-xs", status === value ? "border-[#1D5296] bg-[#1D5296] font-semibold text-white" : "border-[#D5DCE5] bg-white text-[#46566B] hover:bg-[#F4F6F9]")}
            >
              {label} · {n}
            </button>
          );
        })}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-[13px]">
          <thead>
            <tr className="border-b-[1.5px] border-[#0E2A47] text-left">
              {["Invoice", "Date", "Patient", "Dentist", "Payer", "Services"].map((h) => (
                <th key={h} className={th}>
                  {h}
                </th>
              ))}
              {["Total", "Paid", "Balance"].map((h) => (
                <th key={h} className={cn(th, "text-right")}>
                  {h}
                </th>
              ))}
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody key={`${status}|${needle}|${current}`} className="print:hidden">
            {rows.map((i, n) => (
              <Row key={i.id} i={i} n={n} />
            ))}
          </tbody>
          {/* The PDF lists every matching invoice, not only the page on screen. */}
          <tbody className="hidden print:table-row-group">
            {shown.map((i) => (
              <Row key={i.id} i={i} n={0} />
            ))}
          </tbody>
          {shown.length ? (
            <tfoot>
              <tr className="border-t-[1.5px] border-[#0E2A47] font-semibold">
                <td className="py-2.5" colSpan={2}>
                  Total
                </td>
                <td className="py-2.5" colSpan={4}>
                  {counted.length} invoice{counted.length === 1 ? "" : "s"}
                  {shown.length > counted.length ? " · cancelled not counted" : ""}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{total("total")}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{total("paid")}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{total("balance")}</td>
                <td />
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {shown.length ? (
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span className="text-xs text-[#5E6B7E]">
            Showing {current * PAGE_SIZE + 1}–{Math.min(shown.length, (current + 1) * PAGE_SIZE)} of {shown.length}
          </span>
          <span className="flex gap-2">
            <button type="button" disabled={current === 0} onClick={() => setPage(current - 1)} className="h-9 rounded-full border border-[#D5DCE5] bg-white px-4 text-[13px] disabled:opacity-40">
              Previous
            </button>
            <button type="button" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} className="h-9 rounded-full border border-[#D5DCE5] bg-white px-4 text-[13px] disabled:opacity-40">
              Next
            </button>
          </span>
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-[#5E6B7E]">{invoices.length ? "No invoices match." : "No invoices this month."}</p>
      )}
    </section>
  );
}
