import { cn } from "@/lib/utils";
import type { LeadPerformance, MonthLeadPerformance } from "@backend/features/dashboard/dashboard.types";
import { Panel } from "./dashboard-widgets";
import { niceStep } from "./trend-chart-panel";

type Metric = keyof Omit<MonthLeadPerformance, "month">;

interface Series {
  key: Metric;
  label: string;
  color: string;
}

// Drawn in this order, so the largest series (total) sits behind the others.
const SERIES: Series[] = [
  { key: "total", label: "Total leads", color: "#2476D2" },
  { key: "converted", label: "Converted leads", color: "#35B985" },
  { key: "terminated", label: "Terminated leads", color: "#F05B5B" },
];

const TARGET_STEPS = 4;
// Phones switch to one-letter month names above this many months.
const MAX_SHORT_NAMES_ON_PHONE = 6;
// Plot insets: y-axis gutter on the left, room for the last point on the right, x-axis labels below.
const PLOT_LEFT = 52;
const PLOT_RIGHT = 12;
const AXIS_HEIGHT = 22;
// The SVG is drawn in a 0–100 box and stretched to the plot area.
const BOX = 100;
const TANGENT_DAMPING = 0.5;
const THIRD = 3;
// Each series rises a moment after the one behind it.
const SERIES_DELAY_MS = 120;

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const firstOf = (month: string) => asDate(`${month}-01`);
const shortMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const narrowMonth = new Intl.DateTimeFormat("en-US", { month: "narrow", timeZone: "UTC" });
const shortMonthYear = new Intl.DateTimeFormat("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
const longMonthYear = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dayMonthYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const count = (n: number) => n.toLocaleString("en-PH");

type Point = [x: number, y: number];

/** A smooth curve through the points that never overshoots them (monotone cubic), so counts never dip below zero. */
function smoothPath(points: Point[]) {
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === points.length - 1) return slopes[i - 1];
    const [before, after] = [slopes[i - 1], slopes[i]];
    if (before * after <= 0) return 0;
    return Math.sign(before) * Math.min(Math.abs(before), Math.abs(after), TANGENT_DAMPING * Math.abs(before + after));
  });
  return points.reduce((path, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = points[i - 1];
    const step = (x - px) / THIRD;
    return `${path} C${px + step},${py + tangents[i - 1] * step} ${x - step},${y - tangents[i] * step} ${x},${y}`;
  }, "");
}

function Chart({ data }: { data: LeadPerformance }) {
  const { months } = data;
  const axis = months.map((m) => m.month);
  const highest = Math.max(0, ...months.flatMap((m) => SERIES.map((s) => m[s.key])));
  const step = Math.max(1, niceStep(highest / TARGET_STEPS));
  const top = Math.max(step, Math.ceil(highest / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => top - step * i);
  const hasData = highest > 0;
  const spansYears = axis[0].slice(0, 4) !== axis[axis.length - 1].slice(0, 4);
  const narrowOnPhone = axis.length > MAX_SHORT_NAMES_ON_PHONE;
  const x = (month: string) => (axis.length > 1 ? (axis.indexOf(month) / (axis.length - 1)) * BOX : BOX / 2);
  const y = (value: number) => BOX - (value / top) * BOX;
  const columnWidth = BOX / Math.max(1, axis.length - 1);
  const plot = { left: PLOT_LEFT, right: PLOT_RIGHT };

  return (
    <div className="relative h-[260px] min-w-0 max-[720px]:h-[220px]">
      <span className="absolute top-[calc(50%-11px)] left-0 -translate-x-[38%] -translate-y-1/2 -rotate-90 text-[11px] whitespace-nowrap text-[#5E6B7E]" aria-hidden>
        Number of leads
      </span>
      <div className="absolute top-2 flex flex-col justify-between" style={{ ...plot, bottom: AXIS_HEIGHT }} aria-hidden>
        {ticks.map((tick) => (
          <span key={tick} className="relative border-t border-[#EDF0F4]">
            <span className="absolute top-0 -translate-x-full -translate-y-1/2 pr-2 text-[11px] text-[#5E6B7E] tabular-nums">{count(tick)}</span>
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${BOX} ${BOX}`}
        preserveAspectRatio="none"
        className="report-reveal absolute top-2 overflow-visible"
        style={{ ...plot, width: `calc(100% - ${PLOT_LEFT + PLOT_RIGHT}px)`, height: `calc(100% - ${AXIS_HEIGHT + 8}px)` }}
        aria-hidden
      >
        <defs>
          {SERIES.map((s) => (
            <linearGradient key={s.key} id={`lead-area-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity=".24" />
              <stop offset="1" stopColor={s.color} stopOpacity=".02" />
            </linearGradient>
          ))}
        </defs>
        {hasData && months.length > 1
          ? SERIES.map((s, i) => {
              const points: Point[] = months.map((m) => [x(m.month), y(m[s.key])]);
              const line = smoothPath(points);
              return (
                <g key={s.key} className="report-rise" style={{ transformBox: "fill-box", animationDelay: `${i * SERIES_DELAY_MS}ms` }}>
                  <path d={`${line} L${points[points.length - 1][0]},${BOX} L${points[0][0]},${BOX} Z`} fill={`url(#lead-area-${s.key})`} />
                  <path d={line} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })
          : null}
      </svg>
      {hasData ? (
        // Edge hover columns are centred on their point, so half of each would otherwise widen the page.
        <div className="absolute top-2 overflow-x-clip" style={{ ...plot, bottom: AXIS_HEIGHT }}>
          {months.map((m) => {
            const left = x(m.month);
            return (
              // One hover/focus column per month: a guide line, the three points and the exact counts.
              <div
                key={m.month}
                tabIndex={0}
                aria-label={`${longMonthYear.format(firstOf(m.month))}: ${SERIES.map((s) => `${s.label} ${count(m[s.key])}`).join(", ")}`}
                className="group absolute top-0 bottom-0 -translate-x-1/2 outline-none"
                style={{ left: `${left}%`, width: `${columnWidth}%` }}
              >
                <span className="absolute top-0 bottom-0 left-1/2 hidden border-l border-dashed border-[#B8C2CF] group-hover:block group-focus-visible:block" aria-hidden />
                {SERIES.map((s) => (
                  <span
                    key={s.key}
                    className={cn("absolute left-1/2 box-border size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white group-hover:block group-focus-visible:block", months.length > 1 && "hidden")}
                    style={{ top: `${y(m[s.key])}%`, borderColor: s.color }}
                    aria-hidden
                  />
                ))}
                <span
                  className={cn(
                    "report-fade absolute top-0 z-10 hidden min-w-[170px] flex-col gap-1 rounded-xl bg-[#0E2A47] px-3 py-2 text-[11px] leading-[1.4] text-white shadow-lg group-hover:flex group-focus-visible:flex",
                    left > BOX / 2 ? "right-1/2 mr-2" : "left-1/2 ml-2",
                  )}
                  aria-hidden
                >
                  <span className="font-semibold">{longMonthYear.format(firstOf(m.month))}</span>
                  {SERIES.map((s) => (
                    <span key={s.key} className="flex items-center gap-2">
                      <span className="size-2 rounded-full" style={{ background: s.color }} />
                      <span className="flex-1">{s.label}</span>
                      <span className="tabular-nums">{count(m[s.key])}</span>
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="absolute top-[38%] text-center text-[13px] text-[#5E6B7E]" style={plot}>
          No leads were created, converted or terminated in this period.
        </p>
      )}
      {axis.map((month) => (
        <span
          key={month}
          className="absolute bottom-0 -translate-x-1/2 text-[11px] text-[#5E6B7E]"
          style={{ left: `calc(${PLOT_LEFT}px + (100% - ${PLOT_LEFT + PLOT_RIGHT}px) * ${x(month) / BOX})` }}
          aria-hidden
        >
          <span className={cn(narrowOnPhone && "max-[720px]:hidden")}>{(spansYears ? shortMonthYear : shortMonth).format(firstOf(month))}</span>
          {narrowOnPhone ? <span className="min-[721px]:hidden">{narrowMonth.format(firstOf(month))}</span> : null}
        </span>
      ))}
    </div>
  );
}

/** "Monthly Lead Performance": leads created, won and terminated per month of the dashboard period, each counted on the date it happened. */
export function LeadPerformancePanel({ data, className }: { data: LeadPerformance; className?: string }) {
  return (
    <Panel title="Monthly Lead Performance" className={cn("gap-3.5", className)}>
      <span className="-mt-2 text-[13px] text-[#5E6B7E]">
        {dayMonth.format(asDate(data.from))} – {dayMonthYear.format(asDate(data.to))} · follows the period chosen above
      </span>
      {/* A new key remounts the chart, so its entrance plays again when the period changes. */}
      <Chart key={`${data.from}:${data.to}`} data={data} />
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-[#46566B]" aria-label="Legend">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full" style={{ background: s.color }} aria-hidden />
            {s.label}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
