"use client";

import Link from "next/link";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { METHOD_LABELS } from "@/features/billing/format";
import { cn } from "@/lib/utils";
import type { RangePreset, ReportFilterOptions, ReportFilters } from "@backend/features/reports/reports.types";
import { reportsHref, type ReportParams } from "../report-params";
import { BILLING_ENABLED } from "@backend/config/features";

/** The page-wide period choices; every card and chart follows the one picked. */
const PERIODS: [RangePreset, string][] = [
  ["this_month", "Month"],
  ["this_quarter", "Quarter"],
  ["this_year", "Year"],
];

const field =
  "h-10 w-full min-w-0 rounded-full border border-[#D5DCE5] bg-white px-3.5 text-[13px] text-[#0E2A47] outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15";
const label = "flex min-w-0 flex-col gap-1 text-xs font-medium text-[#46566B]";

/** Month · Quarter · Year, keeping the other filters. */
export function PeriodToggle({ active, params }: { active: RangePreset; params: ReportParams }) {
  return (
    <nav aria-label="Reporting period" className="flex rounded-full bg-white p-1 shadow-[0_1px_2px_rgba(14,42,71,0.06)] print:hidden">
      {PERIODS.map(([preset, text]) => (
        <Link
          key={preset}
          href={reportsHref(params, { range: preset, from: undefined, to: undefined })}
          aria-current={active === preset ? "page" : undefined}
          className={cn(
            "inline-flex h-9 items-center rounded-full px-4 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#1D5296]/40",
            active === preset ? "bg-[#0E2A47] font-semibold text-white" : "text-[#46566B] hover:text-[#0E2A47]",
          )}
        >
          {text}
        </Link>
      ))}
    </nav>
  );
}

/** Comparison, dentist, treatment, source and (with billing) payment method; submits as a plain GET keeping the period. */
export function ReportFilterBar({ filters, options }: { filters: ReportFilters; options: ReportFilterOptions }) {
  const extra = [filters.dentist, filters.service, filters.source, filters.method].filter(Boolean).length + (filters.compare === "previous_year" ? 1 : 0);

  return (
    <details className="group relative ml-auto print:hidden">
      <summary
        className={cn(
          "flex h-10 cursor-pointer list-none items-center gap-2 rounded-full border border-[#D5DCE5] bg-white px-4 text-[13px] font-medium text-[#0E2A47] hover:bg-[#F4F6F9] [&::-webkit-details-marker]:hidden",
          extra > 0 && "border-[#1D5296] text-[#1D5296]",
        )}
      >
        <SlidersHorizontal className="size-4" aria-hidden />
        Filters{extra ? ` · ${extra}` : ""}
        <ChevronDown className="size-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
      </summary>
      <form method="get" action="/reports" className="absolute right-0 z-40 mt-2 grid w-[min(560px,calc(100vw-32px))] gap-3 rounded-[20px] bg-white p-4 shadow-[0_16px_40px_rgba(14,42,71,0.18)] sm:grid-cols-2">
        <input type="hidden" name="range" value={filters.range} />
        {filters.range === "custom" ? (
          <>
            <input type="hidden" name="from" value={filters.from ?? ""} />
            <input type="hidden" name="to" value={filters.to ?? ""} />
          </>
        ) : null}
        <label className={cn(label, "sm:col-span-2")}>
          Compare with
          <select name="compare" defaultValue={filters.compare} className={field}>
            <option value="previous_period">The period before</option>
            <option value="previous_year">The same period last year</option>
          </select>
        </label>
        <label className={label}>
          Dentist
          <select name="dentist" defaultValue={filters.dentist ?? ""} className={field}>
            <option value="">All dentists</option>
            {options.dentists.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Treatment
          <select name="service" defaultValue={filters.service ?? ""} className={field}>
            <option value="">All treatments</option>
            {options.services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className={cn(label, !BILLING_ENABLED && "sm:col-span-2")}>
          Patient source
          <select name="source" defaultValue={filters.source ?? ""} className={field}>
            <option value="">All sources</option>
            {options.sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {BILLING_ENABLED ? (
          <label className={label}>
            Payment method <span className="font-normal text-[#8A97A8]">narrows collections only</span>
            <select name="method" defaultValue={filters.method ?? ""} className={field}>
              <option value="">All methods</option>
              {options.methods.map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="flex items-center justify-between gap-2 sm:col-span-2">
          <span className="text-[11px] text-[#5E6B7E]">One clinic location, so there is no branch filter.</span>
          <span className="flex gap-2">
            <Link href={reportsHref({ range: filters.range === "custom" ? undefined : filters.range })} className="inline-flex h-10 items-center rounded-full px-3 text-[13px] text-[#46566B] hover:bg-[#F4F6F9]">
              Reset
            </Link>
            <button type="submit" className="h-10 rounded-full bg-[#1D5296] px-5 text-[13px] font-medium text-white hover:brightness-110 focus-visible:ring-3 focus-visible:ring-[#1D5296]/35 focus-visible:outline-none">
              Apply
            </button>
          </span>
        </div>
      </form>
    </details>
  );
}
