"use client";

import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";

/** A compact month picker; each option is the link to that month's report. */
export function ReportMonthSelect({ options, value }: { options: { href: string; label: string }[]; value: string }) {
  const router = useRouter();
  return (
    <label className="relative inline-flex">
      <span className="sr-only">Report month</span>
      <select
        value={value}
        onChange={(e) => router.push(e.target.value, { scroll: false })}
        className="h-10 cursor-pointer appearance-none rounded-[10px] border border-report-border bg-white pr-9 pl-3.5 text-[13px] font-medium text-report-navy outline-none hover:border-report-light-blue focus-visible:border-report-blue focus-visible:ring-3 focus-visible:ring-report-blue/15"
      >
        {options.map((o) => (
          <option key={o.href} value={o.href}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-report-muted" aria-hidden />
    </label>
  );
}
