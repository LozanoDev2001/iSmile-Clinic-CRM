import Link from "next/link";
import { CountUp } from "@/features/reports/components/count-up";
import { cn } from "@/lib/utils";
import { clinicToday } from "@/config/clinic";
import {
  KPI_WINDOWS,
  MAX_CUSTOM_KPI_DAYS,
} from "@backend/features/dashboard/dashboard.schema";
import type {
  ClinicKpi,
  ClinicKpis,
} from "@backend/features/dashboard/dashboard.types";
import { kpiWindow } from "@backend/features/dashboard/dashboard.service";
import { kpiDelta, kpiValue } from "../format";
import { periodHref, type PeriodChoice } from "../period";
import { MobilePeriodFilter } from "./mobile-period-filter";

// Icon paths and chip colours are the demo's own, so the tiles match it exactly.
const KPI_STYLE: Record<string, { path: string; chip: string }> = {
  leads: {
    path: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM22 21v-2a4 4 0 0 0-3-3.87",
    chip: "bg-[#E4EEFB] text-[#1D5296]",
  },
  bookings: {
    path: "M6 4h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM3 10h18",
    chip: "bg-[#DFF3F7] text-[#0E7490]",
  },
  "booking-rate": {
    path: "M3 3v18h18M8 17v-5M13 17V8M18 17v-9",
    chip: "bg-[#E3F4EA] text-[#1F7A4D]",
  },
  conversion: { path: "M20 6L9 17l-5-5", chip: "bg-[#E3F4EA] text-[#1F7A4D]" },
  "no-show": {
    path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 9l-6 6M9 9l6 6",
    chip: "bg-[#FDECEA] text-[#B42318]",
  },
  response: {
    path: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
    chip: "bg-[#FEF1DF] text-[#A55A00]",
  },
  referrals: {
    path: "M16 11a4 4 0 1 0-8 0M3 21a7 7 0 0 1 9-6.7M17 14v6M14 17h6",
    chip: "bg-[#FFF4D6] text-[#7A5200]",
  },
  contacted: {
    path: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
    chip: "bg-[#E4EEFB] text-[#1D5296]",
  },
};

const rangeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const yearFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toggleClass = (active: boolean) =>
  cn(
    "inline-flex h-[34px] cursor-pointer list-none items-center justify-center rounded-[11px] px-3.5 max-[720px]:w-full max-[720px]:px-2 text-[13px] font-medium",
    active ? "bg-[#0E2A47] text-white" : "text-[#46566B] hover:text-[#0E2A47]",
  );

/** Counts and rates count up; durations show as text. */
function tileValue(kpi: ClinicKpi) {
  if (kpi.value === null || kpi.format === "seconds")
    return kpiValue(kpi.value, kpi.format);
  return (
    <CountUp
      value={kpi.value}
      kind={kpi.format === "percent" ? "percent" : "count"}
    />
  );
}

function KpiTile({ kpi, days }: { kpi: ClinicKpi; days: number }) {
  const style = KPI_STYLE[kpi.key] ?? KPI_STYLE.leads;
  const delta = kpiDelta(kpi.value, kpi.previous, kpi.format);
  const change =
    kpi.value !== null && kpi.previous !== null ? kpi.value - kpi.previous : 0;
  const good = kpi.lowerIsBetter ? change < 0 : change > 0;
  return (
    <div className="glass-card relative flex min-w-0 flex-col gap-1 rounded-[18px] px-3.5 pt-3 pb-2.5 max-[720px]:rounded-[16px] max-[720px]:px-3 max-[720px]:pt-2.5 max-[720px]:pb-2 print:break-inside-avoid">
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-[11px] font-semibold tracking-[0.06em] text-[#5E6B7E] uppercase">
          {kpi.label}
        </span>
        <span
          className={cn(
            "inline-flex size-6 shrink-0 items-center justify-center rounded-[8px]",
            style.chip,
          )}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d={style.path} />
          </svg>
        </span>
      </span>
      <span className="text-[24px] leading-[1.1] tabular-nums max-[720px]:text-[20px]">
        {tileValue(kpi)}
      </span>
      <span className="text-xs leading-[1.4] text-[#46566B]">{kpi.detail}</span>
      <span className="mt-auto flex items-center justify-between gap-1.5">
        <span
          className={cn(
            "min-w-0 text-xs font-semibold max-[720px]:text-[11px]",
            !delta || change === 0
              ? "text-[#5E6B7E]"
              : good
                ? "text-[#1F7A4D]"
                : "text-[#B42318]",
          )}
        >
          {delta ? `${delta} vs previous ${days} days` : "No earlier data"}
        </span>
        {/* The tip anchors to the tile, not the button, so it never runs off a narrow screen. */}
        <details className="group shrink-0 print:hidden">
          <summary
            aria-label={`What ${kpi.label} measures`}
            className="grid size-[22px] cursor-pointer list-none place-items-center rounded-full border border-[#D5DCE5] bg-white font-[Georgia,serif] text-[13px] font-bold text-[#1D5296] italic"
          >
            i
          </summary>
          <p className="absolute inset-x-2 bottom-10 z-10 rounded-xl bg-[#0E2A47] p-3 text-xs leading-snug text-white shadow-lg">
            {kpi.info}
          </p>
        </details>
      </span>
    </div>
  );
}

/** "Clinic KPIs · leading indicators": the period toggle is a link so the page stays server-rendered. */
export function ClinicKpisPanel({
  data,
  title,
}: {
  data: ClinicKpis;
  title: string;
}) {
  const today = clinicToday();
  const applied: PeriodChoice = data.custom
    ? { kind: "custom", from: data.from, to: data.to }
    : { kind: "preset", days: data.days };
  // The same window rule the KPIs use, so each option's dates match what applying it would query.
  const presets = KPI_WINDOWS.map((w) => {
    const { first, last } = kpiWindow({ days: w });
    return { days: Number(w), from: first, to: last };
  });
  const [heading, ...rest] = title.split(" · ");
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 max-[720px]:gap-2.5"
    >
      <div className="flex flex-wrap items-center gap-2.5 px-1">
        <span className="flex flex-[1_1_240px] flex-col gap-0.5 max-[720px]:flex-[1_1_0] max-[720px]:min-w-[140px]">
          <h2 className="text-[22px] font-normal max-[720px]:text-base max-[720px]:font-medium">
            <span className="max-[720px]:hidden">{title}</span>
            <span className="min-[721px]:hidden">{heading}</span>
          </h2>
          {rest.length ? (
            <span className="text-xs text-[#5E6B7E] first-letter:uppercase min-[721px]:hidden">
              {rest.join(" · ")}
            </span>
          ) : null}
          <span className="text-[13px] text-[#5E6B7E] max-[720px]:hidden">
            {rangeFormat.format(asDate(data.from))} –{" "}
            {yearFormat.format(asDate(data.to))} · {data.days} days · compared
            with the {data.days} days before
          </span>
        </span>
        <MobilePeriodFilter
          applied={applied}
          range={{ from: data.from, to: data.to }}
          presets={presets}
          today={today}
          className="min-[721px]:hidden"
        />
        <p className="flex w-full flex-col text-xs text-[#5E6B7E] min-[721px]:hidden">
          <span className="font-medium text-[#0E2A47]">
            {rangeFormat.format(asDate(data.from))} –{" "}
            {yearFormat.format(asDate(data.to))}
          </span>
          <span>Compared with the previous {data.days} days</span>
        </p>
        <nav
          aria-label="Period"
          className="glass-card flex rounded-[14px] p-[3px] max-[720px]:hidden print:hidden"
        >
          {KPI_WINDOWS.map((w) => (
            <Link
              key={w}
              href={periodHref({ kind: "preset", days: Number(w) })}
              scroll={false}
              aria-current={
                !data.custom && Number(w) === data.days ? "true" : undefined
              }
              className={toggleClass(!data.custom && Number(w) === data.days)}
            >
              {w}D
            </Link>
          ))}
          <details className="relative">
            <summary className={toggleClass(data.custom)}>Custom</summary>
            <form
              action="/dashboard"
              className="absolute right-0 z-20 mt-2 flex w-64 flex-col gap-2.5 rounded-2xl bg-white p-3.5 text-[#0E2A47] shadow-xl"
            >
              <input type="hidden" name="kpi" value="custom" />
              <label className="flex flex-col gap-1 text-xs text-[#46566B]">
                From
                <input
                  type="date"
                  name="from"
                  required
                  defaultValue={data.from}
                  max={today}
                  className="h-9 rounded-xl border border-[#D5DCE5] px-3 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[#46566B]">
                To
                <input
                  type="date"
                  name="to"
                  required
                  defaultValue={data.to}
                  max={today}
                  className="h-9 rounded-xl border border-[#D5DCE5] px-3 text-sm"
                />
              </label>
              <span className="text-[11px] text-[#5E6B7E]">
                Up to {MAX_CUSTOM_KPI_DAYS} days, compared with the same number
                of days before.
              </span>
              <button
                type="submit"
                className="h-9 rounded-full bg-[#0E2A47] text-sm text-white"
              >
                Apply
              </button>
            </form>
          </details>
        </nav>
      </div>
      <div className="report-stagger grid grid-cols-2 gap-2.5 min-[900px]:grid-cols-4 min-[1500px]:grid-cols-8 max-[720px]:gap-2 max-[360px]:grid-cols-1 min-[361px]:[&>*:last-child:nth-child(odd)]:col-span-2 min-[900px]:[&>*:last-child:nth-child(odd)]:col-span-1">
        {data.kpis.map((kpi) => (
          <KpiTile key={kpi.key} kpi={kpi} days={data.days} />
        ))}
      </div>
    </section>
  );
}
