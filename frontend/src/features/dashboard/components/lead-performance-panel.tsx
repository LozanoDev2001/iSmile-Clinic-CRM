"use client";

import {
  useId,
  useMemo,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { cn } from "@/lib/utils";
import type { LeadPerformance } from "@backend/features/dashboard/dashboard.types";
import {
  granularityFor,
  formatRange,
  sumCounts,
  toBuckets,
  type Granularity,
  type LeadBucket,
  type LeadCounts,
} from "../lead-buckets";
import { Panel } from "./dashboard-widgets";
import { niceStep } from "./trend-chart-panel";

type Metric = keyof LeadCounts;

interface Series {
  key: Metric;
  label: string;
  color: string;
}

// Drawn in this order, so the largest series (total) sits behind the others; the areas overlap, they are not stacked.
const SERIES: Series[] = [
  { key: "total", label: "Total Leads", color: "#2879CE" },
  { key: "converted", label: "Converted Leads", color: "#24AB83" },
  { key: "terminated", label: "Terminated Leads", color: "#DF6666" },
];

const TARGET_STEPS = 4;
// Room above the highest peak, as a share of it.
const HEADROOM = 1.1;
// Desktop shows at most this many x-axis labels; phones show every other one of those.
const MAX_LABELS = 8;
// Up to a week of days is labelled by weekday.
const WEEKDAY_LABEL_DAYS = 7;
// Plot insets: y-axis gutter on the left, room for the last label on the right, x-axis labels below.
const PLOT_LEFT = 52;
const PLOT_RIGHT = 20;
const AXIS_HEIGHT = 22;
const PLOT_TOP = 8;
// The SVG is drawn in a 0–100 box and stretched to the plot area.
const BOX = 100;
const TANGENT_DAMPING = 0.5;
const THIRD = 3;
// The tooltip sits beside the crosshair and is clamped inside the plot.
const TOOLTIP_WIDTH = 196;
const TOOLTIP_GAP = 12;

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayMonthShortYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});
const dayMonthYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const weekdayDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  timeZone: "UTC",
});
const fullDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const shortMonth = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  timeZone: "UTC",
});
const shortMonthYear = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});
const longMonthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const count = (n: number) => n.toLocaleString("en-PH");

type Point = [x: number, y: number];

/** A smooth curve through the points that never overshoots them (monotone cubic), so counts never dip below zero or peak falsely. */
function smoothPath(points: Point[]) {
  const slopes = points
    .slice(1)
    .map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === points.length - 1) return slopes[i - 1];
    const [before, after] = [slopes[i - 1], slopes[i]];
    if (before * after <= 0) return 0;
    return (
      Math.sign(before) *
      Math.min(
        Math.abs(before),
        Math.abs(after),
        TANGENT_DAMPING * Math.abs(before + after),
      )
    );
  });
  return points.reduce((path, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = points[i - 1];
    const step = (x - px) / THIRD;
    return `${path} C${px + step},${py + tangents[i - 1] * step} ${x - step},${y - tangents[i] * step} ${x},${y}`;
  }, "");
}

function axisLabel(
  bucket: LeadBucket,
  granularity: Granularity,
  bucketCount: number,
  spansYears: boolean,
) {
  const date = asDate(bucket.from);
  if (granularity === "monthly")
    return (spansYears ? shortMonthYear : shortMonth).format(date);
  if (granularity === "daily" && bucketCount <= WEEKDAY_LABEL_DAYS)
    return weekdayDay.format(date);
  return (spansYears ? dayMonthShortYear : dayMonth).format(date);
}

function tooltipTitle(bucket: LeadBucket, granularity: Granularity) {
  if (granularity === "daily") return fullDay.format(asDate(bucket.from));
  if (granularity === "weekly")
    return `Week · ${formatRange(bucket.from, bucket.to)}`;
  return longMonthYear.format(asDate(bucket.from));
}

interface ChartProps {
  buckets: LeadBucket[];
  granularity: Granularity;
  visible: Series[];
  spansYears: boolean;
  hasActivity: boolean;
}

function Chart({
  buckets,
  granularity,
  visible,
  spansYears,
  hasActivity,
}: ChartProps) {
  const gradientId = useId();
  const [active, setActive] = useState<number | null>(null);
  const n = buckets.length;
  const highest = Math.max(
    0,
    ...buckets.flatMap((b) => visible.map((s) => b[s.key])),
  );
  const step = Math.max(1, niceStep((highest * HEADROOM) / TARGET_STEPS));
  const top = Math.max(step, Math.ceil((highest * HEADROOM) / step) * step);
  const ticks = Array.from(
    { length: top / step + 1 },
    (_, i) => top - step * i,
  );
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * BOX : BOX / 2);
  const y = (value: number) => BOX - (value / top) * BOX;
  const labelStride = Math.max(1, Math.ceil(n / MAX_LABELS));
  const plot = { left: PLOT_LEFT, right: PLOT_RIGHT };
  const shown = active === null ? null : buckets[active];

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(
      1,
      Math.max(0, (e.clientX - rect.left) / rect.width),
    );
    setActive(n > 1 ? Math.round(ratio * (n - 1)) : 0);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = {
      ArrowLeft: (active ?? 0) - 1,
      ArrowRight: (active ?? -1) + 1,
      Home: 0,
      End: n - 1,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    setActive(Math.min(n - 1, Math.max(0, moves[e.key])));
  };

  return (
    <div className="relative h-[260px] min-w-0 max-[720px]:h-[220px]">
      <span
        className="absolute top-[calc(50%-11px)] left-0 -translate-x-[38%] -translate-y-1/2 -rotate-90 text-[11px] whitespace-nowrap text-[#5E6B7E]"
        aria-hidden
      >
        Number of leads
      </span>
      <div
        className="absolute flex flex-col justify-between"
        style={{ ...plot, top: PLOT_TOP, bottom: AXIS_HEIGHT }}
        aria-hidden
      >
        {ticks.map((tick) => (
          <span key={tick} className="relative border-t border-[#EDF0F4]">
            <span className="absolute top-0 -translate-x-full -translate-y-1/2 pr-2 text-[11px] text-[#5E6B7E] tabular-nums">
              {count(tick)}
            </span>
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${BOX} ${BOX}`}
        preserveAspectRatio="none"
        className="report-reveal absolute overflow-visible"
        style={{
          ...plot,
          top: PLOT_TOP,
          width: `calc(100% - ${PLOT_LEFT + PLOT_RIGHT}px)`,
          height: `calc(100% - ${AXIS_HEIGHT + PLOT_TOP}px)`,
        }}
        aria-hidden
      >
        <defs>
          {SERIES.map((s) => (
            <linearGradient
              key={s.key}
              id={`${gradientId}-${s.key}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0" stopColor={s.color} stopOpacity=".3" />
              <stop offset="1" stopColor={s.color} stopOpacity=".01" />
            </linearGradient>
          ))}
        </defs>
        {SERIES.map((s) => {
          // A single bucket is drawn as a level line across the plot.
          const points: Point[] =
            n > 1
              ? buckets.map((b, i) => [x(i), y(b[s.key])])
              : [
                  [0, y(buckets[0]?.[s.key] ?? 0)],
                  [BOX, y(buckets[0]?.[s.key] ?? 0)],
                ];
          const line = smoothPath(points);
          const isVisible = visible.includes(s);
          return (
            <g
              key={s.key}
              className="transition-opacity duration-300 motion-reduce:transition-none"
              style={{ opacity: isVisible ? 1 : 0 }}
            >
              <path
                d={`${line} L${points[points.length - 1][0]},${BOX} L${points[0][0]},${BOX} Z`}
                fill={`url(#${gradientId}-${s.key})`}
              />
              <path
                d={line}
                fill="none"
                stroke={s.color}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </svg>
      {hasActivity ? null : (
        <p
          className="pointer-events-none absolute top-[38%] text-center text-[13px] text-[#5E6B7E]"
          style={plot}
        >
          No lead activity during this period.
        </p>
      )}
      {/* One interaction layer: pointer (mouse, pen, touch) and arrow keys pick the nearest bucket. */}
      <div
        role="group"
        tabIndex={0}
        aria-label="Lead performance chart. Use the left and right arrow keys to read each point."
        className="absolute touch-pan-y rounded-md outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D5296]"
        style={{ ...plot, top: PLOT_TOP, bottom: AXIS_HEIGHT }}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        onFocus={() => setActive((current) => current ?? n - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={onKeyDown}
      >
        {shown && active !== null ? (
          <>
            <span
              className="pointer-events-none absolute top-0 bottom-0 border-l border-dashed border-[#B8C2CF]"
              style={{ left: `${x(active)}%` }}
              aria-hidden
            />
            {visible.map((s) => (
              <span
                key={s.key}
                className="pointer-events-none absolute box-border size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white"
                style={{
                  left: `${x(active)}%`,
                  top: `${y(shown[s.key])}%`,
                  borderColor: s.color,
                }}
                aria-hidden
              />
            ))}
            <div
              role="status"
              className="pointer-events-none absolute top-0 z-10 flex flex-col gap-1 rounded-xl border border-[#E3E8EF] bg-white px-3 py-2 text-[11px] leading-[1.4] text-[#46566B] shadow-lg"
              style={{
                width: TOOLTIP_WIDTH,
                left: `clamp(0px, calc(${x(active)}% ${x(active) > BOX / 2 ? `- ${TOOLTIP_WIDTH + TOOLTIP_GAP}px` : `+ ${TOOLTIP_GAP}px`}), calc(100% - ${TOOLTIP_WIDTH}px))`,
              }}
            >
              <span className="text-xs font-medium text-[#0E2A47]">
                {tooltipTitle(shown, granularity)}
              </span>
              {granularity === "monthly" ? (
                <span className="-mt-0.5 text-[#5E6B7E]">
                  {formatRange(shown.from, shown.to)}
                </span>
              ) : null}
              <span className="my-0.5 border-t border-[#EDF0F4]" />
              {visible.map((s) => (
                <span key={s.key} className="flex items-center gap-2">
                  <span
                    className="size-2 rounded-full"
                    style={{ background: s.color }}
                  />
                  <span className="flex-1">{s.label}</span>
                  <span className="font-semibold text-[#0E2A47] tabular-nums">
                    {count(shown[s.key])}
                  </span>
                </span>
              ))}
            </div>
          </>
        ) : null}
      </div>
      {buckets.map((bucket, i) => {
        if (i % labelStride !== 0) return null;
        const labelIndex = i / labelStride;
        return (
          <span
            key={bucket.from}
            className={cn(
              "absolute bottom-0 -translate-x-1/2 text-[11px] whitespace-nowrap text-[#5E6B7E]",
              labelIndex % 2 === 1 && "max-[720px]:hidden",
              i === active && "font-semibold text-[#0E2A47]",
            )}
            style={{
              left: `calc(${PLOT_LEFT}px + (100% - ${PLOT_LEFT + PLOT_RIGHT}px) * ${x(i) / BOX})`,
            }}
            aria-hidden
          >
            {axisLabel(bucket, granularity, n, spansYears)}
          </span>
        );
      })}
    </div>
  );
}

/** "Lead Performance": leads created, won and terminated over the dashboard period, each counted on the date it happened. */
export function LeadPerformancePanel({
  data,
  className,
}: {
  data: LeadPerformance;
  className?: string;
}) {
  const period = `${data.from}:${data.to}`;
  const [hidden, setHidden] = useState<ReadonlySet<Metric>>(new Set());
  // The dashboard period alone decides the grouping.
  const granularity = granularityFor(data.days.length);
  const buckets = useMemo(
    () => toBuckets(data.days, granularity),
    [data.days, granularity],
  );
  const totals = useMemo(() => sumCounts(data.days), [data.days]);
  const visible = SERIES.filter((s) => !hidden.has(s.key));
  const hasActivity = totals.total + totals.converted + totals.terminated > 0;
  const periodLabel = data.custom
    ? "Custom range"
    : `Last ${data.days.length} days`;

  const toggle = (key: Metric) =>
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <Panel title="Lead Performance" className={cn("gap-3.5", className)}>
      <span className="-mt-2 text-[13px] text-[#5E6B7E]">
        {dayMonth.format(asDate(data.from))} –{" "}
        {dayMonthYear.format(asDate(data.to))} · {periodLabel}
      </span>
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {SERIES.map((s) => (
          <div key={s.key} className="flex items-center gap-2">
            <span
              className="h-7 w-1 rounded-full"
              style={{ background: s.color }}
              aria-hidden
            />
            <div className="flex flex-col">
              <dt className="text-[11px] text-[#5E6B7E]">{s.label}</dt>
              <dd className="text-base leading-tight font-semibold text-[#0E2A47] tabular-nums">
                {count(totals[s.key])}
              </dd>
            </div>
          </div>
        ))}
      </dl>
      {/* A new key remounts the chart, so its entrance plays again when the period or grouping changes. */}
      <Chart
        key={`${period}:${granularity}`}
        buckets={buckets}
        granularity={granularity}
        visible={visible}
        spansYears={data.from.slice(0, 4) !== data.to.slice(0, 4)}
        hasActivity={hasActivity}
      />
      <ul
        className="flex flex-wrap justify-center gap-x-2 gap-y-1 text-xs print:hidden"
        aria-label="Show or hide series"
      >
        {SERIES.map((s) => {
          const on = !hidden.has(s.key);
          return (
            <li key={s.key}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(s.key)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-colors hover:bg-[#F4F6FA] focus-visible:outline-2 focus-visible:outline-[#1D5296]",
                  on ? "text-[#46566B]" : "text-[#A3AEBD] line-through",
                )}
              >
                <span
                  className="h-[3px] w-4 rounded-full"
                  style={{ background: on ? s.color : "#C9D1DC" }}
                  aria-hidden
                />
                {s.label}
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
