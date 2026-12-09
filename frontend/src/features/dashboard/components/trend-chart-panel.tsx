import Link from "next/link";
import { Panel } from "@/features/dashboard/components/dashboard-widgets";
import { cn } from "@/lib/utils";

// Roughly this many gridline steps; the step itself is rounded to a readable amount.
const TARGET_STEPS = 6;
// Plot insets match the design: 48px y-axis gutter, 14px right, 22px x-axis.
const PLOT_LEFT = 48;
const PLOT_RIGHT = 14;
// The SVG is drawn in a 0–100 box and stretched to the plot area.
const BOX = 100;
const LINE_COLOR = "#1D5296";

// en-US short months read "Sep", as in the design (en-GB gives "Sept").
const monthFormat = (month: "short" | "long") => new Intl.DateTimeFormat(month === "short" ? "en-US" : "en-GB", { month, timeZone: "UTC" });
const asDate = (month: string) => new Date(`${month}-01T00:00:00Z`);
export const longMonth = (month: string) => monthFormat("long").format(asDate(month));

/** Rounds a step up to 1, 2 or 5 × a power of ten so gridlines land on readable amounts. */
export function niceStep(value: number) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 5, 10].find((step) => step * power >= value) ?? 10) * power;
}

export interface TrendPoint {
  /** YYYY-MM */
  month: string;
  value: number;
}

interface TrendChartPanelProps {
  title: string;
  points: TrendPoint[];
  /** Names the figure in tooltips and screen-reader labels, e.g. "net revenue". */
  seriesLabel: string;
  format: (value: number) => string;
  axisFormat: (value: number) => string;
  emptyText: string;
  /** Smallest gridline step, e.g. 1 so counts never get fractional gridlines. */
  minStep?: number;
  tile: { href: string; value: string; caption: string };
}

/** One monthly series as a line over a shaded area, with a summary tile beside it. */
export function TrendChartPanel({ title, points, seriesLabel, format, axisFormat, emptyText, minStep = 0, tile }: TrendChartPanelProps) {
  const current = points[points.length - 1];
  if (!current) return null;
  const shortName = monthFormat("short");
  const monthYear = (month: string) => `${longMonth(month)} ${month.slice(0, 4)}`;
  const values = points.map((p) => p.value);
  const highest = Math.max(0, ...values);
  const lowest = Math.min(0, ...values);
  const step = Math.max(minStep, niceStep((highest - lowest) / TARGET_STEPS));
  const top = Math.max(step, Math.ceil(highest / step) * step);
  const bottom = Math.floor(lowest / step) * step;
  const span = top - bottom;
  const y = (v: number) => BOX - ((v - bottom) / span) * BOX;
  const x = (i: number) => (points.length > 1 ? (i / (points.length - 1)) * BOX : BOX / 2);
  const ticks = Array.from({ length: Math.round(span / step) + 1 }, (_, i) => top - step * i);
  const hasData = values.some((v) => v !== 0);
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  const last = points.length - 1;
  const gradientId = `trend-area-${seriesLabel.replace(/\W+/g, "-")}`;

  return (
    <Panel title={`${title} · ${longMonth(points[0].month)} to ${longMonth(current.month)}`} className="gap-3.5">
      <div className="flex flex-wrap items-stretch gap-4">
        <Link
          href={tile.href}
          className="flex flex-[0_1_170px] flex-col justify-center gap-1 rounded-2xl bg-[#F4F6F9] p-3.5 transition-colors hover:bg-[#EDF0F4] max-[720px]:flex-[1_1_100%]"
        >
          <span className="text-[26px] whitespace-nowrap tabular-nums max-[720px]:text-[19px]">{tile.value}</span>
          <span className="text-xs text-[#5E6B7E]">{tile.caption}</span>
        </Link>

        <div className="relative h-[220px] min-w-0 flex-[1_1_360px]">
          <div className="absolute top-0 bottom-[22px] flex flex-col justify-between" style={{ left: PLOT_LEFT, right: PLOT_RIGHT }} aria-hidden>
            {ticks.map((tick) => (
              <span key={tick} className="relative border-t border-[#EDF0F4]">
                {hasData || tick === 0 ? (
                  <span className="absolute top-0 -translate-y-1/2 text-[11px] text-[#5E6B7E] tabular-nums" style={{ left: -PLOT_LEFT }}>
                    {tick === 0 ? "0" : axisFormat(tick)}
                  </span>
                ) : null}
              </span>
            ))}
          </div>
          <svg
            viewBox={`0 0 ${BOX} ${BOX}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={points.map((p) => `${longMonth(p.month)}: ${seriesLabel} ${format(p.value)}`).join("; ")}
            className="report-reveal absolute top-0 bottom-[22px] h-[calc(100%-22px)] overflow-visible"
            style={{ left: PLOT_LEFT, width: `calc(100% - ${PLOT_LEFT + PLOT_RIGHT}px)` }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#2F64A8" stopOpacity=".22" />
                <stop offset="1" stopColor="#2F64A8" stopOpacity="0" />
              </linearGradient>
            </defs>
            {hasData ? <polygon points={`${x(0)},${BOX} ${line} ${x(last)},${BOX}`} fill={`url(#${gradientId})`} /> : null}
            <polyline points={line} fill="none" stroke={LINE_COLOR} strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {hasData ? (
            <>
              <div className="report-reveal pointer-events-none absolute top-0 bottom-[22px]" style={{ left: PLOT_LEFT, right: PLOT_RIGHT }} aria-hidden>
                {points.map((p, i) => (
                  <span
                    key={p.month}
                    className={cn("absolute box-border -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#1D5296] bg-white", i === last ? "size-3.5" : "size-2.5")}
                    style={{ left: `${x(i)}%`, top: `${y(p.value)}%` }}
                  />
                ))}
              </div>
              {/* Edge hover columns are centred on their point, so half of each would otherwise widen the page. */}
              <div className="absolute top-0 bottom-[22px] overflow-x-clip" style={{ left: PLOT_LEFT, right: PLOT_RIGHT }}>
                {points.map((p, i) => (
                  // One hover/focus column per month; its figure shows only while the cursor or keyboard is on it.
                  <div
                    key={p.month}
                    tabIndex={0}
                    aria-label={`${monthYear(p.month)}: ${seriesLabel} ${format(p.value)}`}
                    className="group absolute top-0 bottom-0 -translate-x-1/2 outline-none"
                    style={{ left: `${x(i)}%`, width: `${points.length > 1 ? BOX / (points.length - 1) : BOX}%` }}
                  >
                    <span className="absolute top-0 bottom-0 left-1/2 hidden border-l border-dashed border-[#B8C2CF] group-hover:block group-focus-visible:block" aria-hidden />
                    <span
                      className={cn(
                        "absolute left-1/2 z-10 hidden -translate-y-[125%] rounded-xl bg-[#0E2A47] px-2.5 py-1.5 text-[11px] leading-[1.4] whitespace-nowrap text-white group-hover:block group-focus-visible:block",
                        i > last / 2 ? "-translate-x-full" : "translate-x-2",
                      )}
                      style={{ top: `${y(p.value)}%` }}
                      aria-hidden
                    >
                      {monthYear(p.month)} · {seriesLabel} {format(p.value)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="absolute inset-x-0 top-[38%] text-center text-[13px] text-[#5E6B7E]" style={{ left: PLOT_LEFT, right: PLOT_RIGHT }}>
              {emptyText}
            </p>
          )}
          {points.map((p, i) => (
            <span
              key={p.month}
              className="absolute bottom-0 -translate-x-1/2 text-[11px] text-[#5E6B7E]"
              style={{ left: `calc(${PLOT_LEFT}px + (100% - ${PLOT_LEFT + PLOT_RIGHT}px) * ${x(i) / BOX})` }}
              aria-hidden
            >
              {shortName.format(asDate(p.month))}
            </span>
          ))}
        </div>
      </div>
    </Panel>
  );
}
