"use client";

import { useState, type MouseEvent } from "react";
import { cn } from "@/lib/utils";
import type { MonthDaily } from "@backend/features/dashboard/dashboard.types";
import { runningTotals, toDateTotal } from "../dentist-selectors";
import { compactPeso, percentChange } from "../format";

const BOX = 100;
const GRID_LINES = 5;
const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const asDate = (month: string) => new Date(`${month}-01T00:00:00Z`);

function niceCeiling(value: number) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 2.5, 5, 10].find((step) => step * power >= value) ?? 10) * power;
}

interface Props {
  thisMonth: MonthDaily;
  lastMonth: MonthDaily;
  /** Day of the month today; the current month's line stops here. */
  today: number;
  showsRevenue: boolean;
}

/** Running production (or visits) through this month against last month, day by day. */
export function DentistProductionChart({ thisMonth, lastMonth, today, showsRevenue }: Props) {
  const [mode, setMode] = useState<"revenue" | "visits">(showsRevenue ? "revenue" : "visits");
  const [hover, setHover] = useState<number | null>(null);
  const current = runningTotals(thisMonth[mode]).slice(0, today);
  const previous = runningTotals(lastMonth[mode]);
  const days = Math.max(thisMonth.visits.length, previous.length);
  const top = niceCeiling(Math.max(...current, ...previous));
  const x = (i: number) => (days > 1 ? (i / (days - 1)) * BOX : 0);
  const y = (v: number) => BOX - (v / top) * BOX;
  const line = (series: number[]) => series.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const format = (v: number) => (mode === "revenue" ? compactPeso(v) : String(Math.round(v)));
  const thisName = monthName.format(asDate(thisMonth.month));
  const lastName = monthName.format(asDate(lastMonth.month));
  const revenueSoFar = toDateTotal(thisMonth.revenue, today);
  const lastRevenueToDate = toDateTotal(lastMonth.revenue, today);
  const visitsSoFar = toDateTotal(thisMonth.visits, today);
  const change = percentChange(revenueSoFar, lastRevenueToDate);
  const hasData = current.some((v) => v > 0) || previous.some((v) => v > 0);
  const end = current.length - 1;
  const endLabel = `${format(current[end] ?? 0)} by ${today} ${shortMonth.format(asDate(thisMonth.month))}`;

  const onMove = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setHover(Math.round(((event.clientX - box.left) / box.width) * (days - 1)));
  };

  return (
    <section aria-label="Your production" className="glass-card flex min-w-0 flex-col gap-3.5 rounded-[22px] px-6 py-5 max-[720px]:rounded-[20px] max-[720px]:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="text-lg font-medium max-[720px]:text-base">
          Your {showsRevenue ? "production" : "visits"} · {thisName} vs {lastName}
        </h2>
        {showsRevenue ? (
          <div role="group" aria-label="Chart shows" className="flex rounded-full bg-[#F4F6FA] p-1 text-xs print:hidden">
            {(["revenue", "visits"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={cn("rounded-full px-3.5 py-1.5 focus-visible:outline-2 focus-visible:outline-[#1D5296]", mode === m ? "bg-[#14325F] text-white" : "text-[#46566B]")}
              >
                {m === "revenue" ? "Production" : "Visits"}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap items-stretch gap-4">
        <div className="flex flex-[0_1_180px] flex-col gap-2.5 max-[720px]:flex-[1_1_100%] max-[720px]:flex-row">
          {showsRevenue ? (
            <div className="flex flex-col gap-1 rounded-2xl bg-[#F4F6FA] p-3.5 max-[720px]:flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className="text-[26px] tabular-nums max-[720px]:text-[19px]">{compactPeso(revenueSoFar)}</span>
                {change ? <span className={cn("rounded-full px-1.5 py-0.5 text-[10px]", revenueSoFar >= lastRevenueToDate ? "bg-[#D7F2E5] text-[#0B3D26]" : "bg-[#FBD9D4] text-[#8A1E12]")}>{change}</span> : null}
              </span>
              <span className="text-xs text-[#5E6B7E]">{thisName} net revenue so far</span>
            </div>
          ) : null}
          <div className="flex flex-col gap-1 rounded-2xl bg-[#F4F6FA] p-3.5 max-[720px]:flex-1">
            <span className="text-[26px] tabular-nums max-[720px]:text-[19px]">{visitsSoFar}</span>
            <span className="text-xs text-[#5E6B7E]">completed visits in {thisName}</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-1.5 overflow-x-auto">
          <ul className="flex gap-3.5 text-xs text-[#46566B]">
            <li className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#14325F]" aria-hidden />
              {thisName}
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#E8806A]" aria-hidden />
              {lastName}
            </li>
          </ul>
          <div className="min-w-[420px]">
            <div className="relative h-[210px] pl-11" onMouseMove={hasData ? onMove : undefined} onMouseLeave={() => setHover(null)}>
              {Array.from({ length: GRID_LINES }, (_, i) => {
                const value = top - (top / (GRID_LINES - 1)) * i;
                return (
                  <div key={i} className="absolute inset-x-0 flex items-center gap-2" style={{ top: `${(i / (GRID_LINES - 1)) * 100}%` }}>
                    <span className="w-9 -translate-y-1/2 text-right text-[10px] text-[#5E6B7E] tabular-nums">{hasData && (mode === "revenue" || Number.isInteger(value)) ? format(value) : ""}</span>
                    <span className="h-px flex-1 -translate-y-1/2 bg-[#EDF0F4]" />
                  </div>
                );
              })}
              <svg
                viewBox={`0 0 ${BOX} ${BOX}`}
                preserveAspectRatio="none"
                key={mode}
                className="report-reveal relative size-full overflow-visible"
                role="img"
                aria-label={`${thisName}: ${endLabel}. ${lastName}: ${format(previous.at(-1) ?? 0)} for the month.`}
              >
                <defs>
                  <linearGradient id="production-fill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#14325F" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#14325F" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {current.length > 1 ? <polygon points={`${x(0)},${BOX} ${line(current)} ${x(end)},${BOX}`} fill="url(#production-fill)" /> : null}
                <polyline points={line(previous)} fill="none" stroke="#E8806A" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                <polyline points={line(current)} fill="none" stroke="#14325F" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
                {hover !== null ? <line x1={x(hover)} x2={x(hover)} y1={0} y2={BOX} stroke="#9AA6B6" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" /> : null}
              </svg>
              {hasData && end >= 0 ? (
                <>
                  <span
                    aria-hidden
                    className="absolute size-3 -translate-1/2 rounded-full border-2 border-[#14325F] bg-white"
                    style={{ left: `calc(2.75rem + (100% - 2.75rem) * ${x(end) / BOX})`, top: `${y(current[end])}%` }}
                  />
                  <span
                    aria-hidden
                    className="absolute -translate-y-[140%] rounded-full bg-[#14325F] px-2.5 py-1 text-[11px] whitespace-nowrap text-white"
                    style={{ left: `calc(2.75rem + (100% - 2.75rem) * ${x(end) / BOX})`, top: `${y(current[end])}%`, translate: x(end) > BOX / 2 ? "-100% 0" : "0 0" }}
                  >
                    {endLabel}
                  </span>
                </>
              ) : null}
              {hover !== null ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-0 z-10 rounded-xl bg-white px-2.5 py-1.5 text-[11px] whitespace-nowrap shadow-[0_6px_20px_rgba(14,42,71,0.15)]"
                  style={{ left: `calc(2.75rem + (100% - 2.75rem) * ${x(hover) / BOX})`, translate: x(hover) > BOX / 2 ? "-105% 0" : "5% 0" }}
                >
                  <span className="block font-medium">Day {hover + 1}</span>
                  {hover < current.length ? <span className="block text-[#14325F]">{thisName}: {format(current[hover])}</span> : null}
                  {hover < previous.length ? <span className="block text-[#B4442E]">{lastName}: {format(previous[hover])}</span> : null}
                </span>
              ) : null}
              {hasData ? null : (
                <p className="absolute inset-0 grid place-items-center text-[13px] text-[#5E6B7E]">
                  {mode === "revenue" ? "No invoices for these visits in either month yet." : "No completed visits in either month yet."}
                </p>
              )}
            </div>
            <div className="flex justify-between pt-1 pl-11 text-[10px] text-[#5E6B7E]">
              <span>1</span>
              <span>{Math.ceil(days / 2)}</span>
              <span>{days}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
