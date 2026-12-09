import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { compareMetric, formatMetric, type Comparable, type MetricFormat, type Tone } from "./pdf-format";

/** iSmile brand colours as used on paper; series colours stay distinguishable in greyscale. */
export const PDF_COLORS = {
  navy: "var(--pdf-navy)",
  blue: "var(--pdf-blue)",
  lightBlue: "var(--pdf-light-blue)",
  orange: "var(--pdf-orange)",
  green: "var(--pdf-positive)",
  red: "var(--pdf-negative)",
  text: "var(--pdf-navy)",
  muted: "var(--pdf-muted)",
  border: "var(--pdf-border)",
  tint: "var(--pdf-tint)",
  track: "var(--pdf-track)",
  comparison: "var(--pdf-comparison)",
} as const;

/** Series colours in order, light enough to differ from each other in greyscale. */
export const PDF_SERIES = [PDF_COLORS.navy, PDF_COLORS.blue, PDF_COLORS.lightBlue, "var(--pdf-teal)", PDF_COLORS.comparison, PDF_COLORS.orange];

const TONE_TEXT: Record<Tone, string> = { good: "text-(--pdf-positive)", bad: "text-(--pdf-negative)", neutral: "text-(--pdf-muted)" };
const ARROWS = { up: "▲", down: "▼", flat: "" } as const;

/** One report section; each starts on a new page with its title kept above its content. */
export function PdfSection({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section className="pdf-section flex flex-col gap-[16pt]">
      <header className="pdf-keep flex flex-col gap-[4pt] border-b-[0.75pt] border-(--pdf-border) pb-[10pt]">
        <span className="text-[8.5pt] font-semibold tracking-[0.12em] text-(--pdf-orange) uppercase">{eyebrow}</span>
        <h2 className="text-[24pt] leading-[1.15] font-semibold text-(--pdf-navy)">{title}</h2>
        {intro ? <p className="max-w-[150mm] text-[10.5pt] leading-[1.5] text-(--pdf-muted)">{intro}</p> : null}
      </header>
      {children}
    </section>
  );
}

/** A titled block that stays on one page, for charts, cards and short lists. */
export function PdfBlock({ title, note, children, keep = true }: { title?: string; note?: ReactNode; children: ReactNode; keep?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-[8pt]", keep && "pdf-keep")}>
      {title ? (
        <div className="pdf-heading flex flex-col gap-[2pt]">
          <h3 className="text-[12pt] font-semibold text-(--pdf-navy)">{title}</h3>
          {note ? <p className="text-[8.5pt] text-(--pdf-muted)">{note}</p> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export interface PdfKpi extends Comparable {
  label: string;
  /** Short context under the comparison, e.g. what the figure counts. */
  description?: string;
  /** Marks figures worked out from an assumption. */
  estimate?: boolean;
  /** The comparison period's name, e.g. "Nov 2026". */
  compareLabel?: string;
}

export function PdfKpiCard({ k }: { k: PdfKpi }) {
  const change = compareMetric(k);
  return (
    <div className="pdf-keep flex min-w-0 flex-col gap-[4pt] rounded-[6pt] border-[0.75pt] border-(--pdf-border) px-[12pt] py-[11pt]">
      <span className="flex items-center gap-[6pt] text-[9pt] font-medium text-(--pdf-muted)">
        {k.label}
        {k.estimate ? <span className="rounded-[3pt] bg-(--pdf-warning-tint) px-[4pt] text-[7.5pt] font-semibold tracking-[0.06em] text-(--pdf-warning-text) uppercase">Estimate</span> : null}
      </span>
      <span className="text-[26pt] leading-[1.1] font-bold text-(--pdf-navy) tabular-nums">{k.value === null ? "—" : formatMetric(k.format, k.value)}</span>
      {k.value === null ? (
        <span className="text-[8.5pt] text-(--pdf-muted)">Not available for this period</span>
      ) : change ? (
        <span className="text-[8.5pt] text-(--pdf-muted) tabular-nums">
          <span className={cn("font-semibold", TONE_TEXT[change.tone])}>
            {ARROWS[change.direction]} {change.text}
          </span>
          {typeof k.previous === "number" ? ` vs ${formatMetric(k.format, k.previous)}${k.compareLabel ? ` in ${k.compareLabel}` : ""}` : ""}
        </span>
      ) : null}
      {k.description ? <span className="text-[8.5pt] leading-[1.4] text-(--pdf-muted)">{k.description}</span> : null}
    </div>
  );
}

export function PdfKpiGrid({ items, columns = 3 }: { items: PdfKpi[]; columns?: 2 | 3 }) {
  return (
    <div className={cn("grid gap-[12pt]", columns === 3 ? "grid-cols-3" : "grid-cols-2")}>
      {items.map((k) => (
        <PdfKpiCard key={k.label} k={k} />
      ))}
    </div>
  );
}

export interface PdfBar {
  label: string;
  value: number;
  /** The comparison period's value, drawn as a thin grey bar under the main one. */
  previous?: number;
  /** Text on the right; defaults to the formatted value. */
  display?: string;
  color?: string;
}

/** Ranked horizontal bars with the figure written beside each, so nothing depends on hovering. */
export function PdfBarChart({ bars, format = "count", max, legend }: { bars: PdfBar[]; format?: MetricFormat; max?: number; legend?: [string, string][] }) {
  const scale = max ?? Math.max(1, ...bars.flatMap((b) => [b.value, b.previous ?? 0]));
  const width = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  return (
    <div className="flex flex-col gap-[7pt]">
      {legend ? <PdfLegend items={legend} /> : null}
      <ul className="flex flex-col gap-[7pt]">
        {bars.map((b) => (
          <li key={b.label} className="pdf-keep grid grid-cols-[42mm_minmax(0,1fr)_30mm] items-center gap-[10pt] text-[9pt]">
            <span className="text-(--pdf-navy)">{b.label}</span>
            <span className="flex flex-col gap-[2pt]">
              <span className="block h-[8pt] rounded-[2pt] bg-(--pdf-track)">
                <span className="block h-full rounded-[2pt]" style={{ width: width(b.value), background: b.color ?? PDF_COLORS.blue }} />
              </span>
              {b.previous !== undefined ? (
                <span className="block h-[4pt] rounded-[2pt]">
                  <span className="block h-full rounded-[2pt]" style={{ width: width(b.previous), background: PDF_COLORS.comparison }} />
                </span>
              ) : null}
            </span>
            <span className="text-right font-medium text-(--pdf-navy) tabular-nums">{b.display ?? formatMetric(format, b.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PdfLegend({ items }: { items: [string, string][] }) {
  return (
    <ul className="flex flex-wrap gap-x-[12pt] gap-y-[4pt] text-[8.5pt] text-(--pdf-muted)">
      {items.map(([label, color]) => (
        <li key={label} className="flex items-center gap-[4pt]">
          <span className="size-[7pt] rounded-[2pt]" style={{ background: color }} aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** One full-width bar split into shares, with a legend that carries the figures. */
export function PdfShareBar({ parts }: { parts: { label: string; share: number; display: string }[] }) {
  const color = (i: number) => PDF_SERIES[i % PDF_SERIES.length];
  return (
    <div className="pdf-keep flex flex-col gap-[8pt]">
      <div className="flex h-[12pt] gap-[1.5pt] overflow-hidden rounded-[3pt]">
        {parts.map((p, i) => (
          <span key={p.label} style={{ width: `${p.share}%`, background: color(i) }} />
        ))}
      </div>
      <PdfLegend items={parts.map((p, i) => [`${p.label} · ${p.display}`, color(i)])} />
    </div>
  );
}

export interface PdfPoint {
  label: string;
  value: number;
  /** A second series stacked on top in the comparison grey. */
  second?: number;
}

/** Full content width in chart units (about 1pt each), so chart text prints at its stated size. */
const CHART_W = 505;
/** Chart width for a chart sharing the row with another block. */
export const HALF_CHART_WIDTH = 280;
const CHART_H = 200;
const AXIS_GAP = 30;
const TOP_GAP = 16;
const LEFT_GAP = 44;
const RIGHT_GAP = 12;
/** Roughly how many gridlines the value axis aims for. */
const GRID_LINES = 4;
/** Column values are written on the bars only while they still fit. */
const MAX_VALUE_LABELS = 16;
/** Approximate width of one 8.5pt axis character, plus the gap kept between labels, in chart units. */
const LABEL_CHAR_W = 5;
const LABEL_GAP = 10;

/** A round gridline step (1, 2 or 5 × a power of ten); counts never step by less than one. */
function niceStep(max: number, wholeNumbers: boolean) {
  const raw = Math.max(max, 1) / GRID_LINES;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  return wholeNumbers ? Math.max(1, step) : step;
}

/** Vector column chart (or a line when `line`), drawn from zero with labelled gridlines. */
export function PdfColumnChart({ points, format = "count", color = PDF_COLORS.blue, line = false, label, width = CHART_W }: { points: PdfPoint[]; format?: MetricFormat; color?: string; line?: boolean; label: string; width?: number }) {
  const totalOf = (p: PdfPoint) => p.value + (p.second ?? 0);
  const max = Math.max(...points.map(totalOf));
  const step = niceStep(max, format === "count");
  const top = Math.max(1, Math.ceil(max / step)) * step;
  const plotW = width - LEFT_GAP - RIGHT_GAP;
  const plotH = CHART_H - AXIS_GAP - TOP_GAP;
  const slot = plotW / Math.max(1, points.length);
  const x = (i: number) => LEFT_GAP + slot * i + slot / 2;
  const y = (v: number) => TOP_GAP + plotH - (v / top) * plotH;
  const longest = Math.max(1, ...points.map((p) => p.label.length));
  const labelEvery = Math.max(1, Math.ceil((longest * LABEL_CHAR_W + LABEL_GAP) / slot));
  const showValues = points.length <= MAX_VALUE_LABELS;
  const barW = Math.min(36, slot * 0.64);
  const axisValue = (v: number) => (format === "peso" ? compactAxisPeso(v) : formatMetric(format, v));
  return (
    <svg viewBox={`0 0 ${width} ${CHART_H}`} className="pdf-keep h-auto w-full" role="img" aria-label={label}>
      {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => step * i).map((v) => (
        <g key={v}>
          <line x1={LEFT_GAP} x2={width - RIGHT_GAP} y1={y(v)} y2={y(v)} stroke={v ? PDF_COLORS.border : PDF_COLORS.muted} strokeWidth={v ? 0.6 : 0.8} />
          <text x={LEFT_GAP - 6} y={y(v) + 3} textAnchor="end" fontSize="8.5" fill={PDF_COLORS.muted} className="tabular-nums">
            {axisValue(v)}
          </text>
        </g>
      ))}
      {line ? (
        <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      ) : null}
      {points.map((p, i) => (
        <g key={`${p.label}-${i}`}>
          {line ? (
            <circle cx={x(i)} cy={y(p.value)} r="3" fill={color} />
          ) : (
            <>
              <rect x={x(i) - barW / 2} width={barW} y={y(p.value)} height={TOP_GAP + plotH - y(p.value)} fill={color} />
              {p.second ? <rect x={x(i) - barW / 2} width={barW} y={y(totalOf(p))} height={y(p.value) - y(totalOf(p))} fill={PDF_COLORS.comparison} /> : null}
            </>
          )}
          {showValues ? (
            <text x={x(i)} y={y(totalOf(p)) - 5} textAnchor="middle" fontSize="8.5" fontWeight="600" fill={PDF_COLORS.text} className="tabular-nums">
              {format === "peso" ? compactAxisPeso(totalOf(p)) : formatMetric(format, totalOf(p))}
            </text>
          ) : null}
          {i % labelEvery === 0 ? (
            <text x={x(i)} y={CHART_H - AXIS_GAP + 14} textAnchor="middle" fontSize="8.5" fill={PDF_COLORS.muted}>
              {p.label}
            </text>
          ) : null}
        </g>
      ))}
    </svg>
  );
}

const compactAxisPeso = (n: number) => (n >= 1_000_000 ? `₱${+(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `₱${+(n / 1000).toFixed(1)}K` : `₱${Math.round(n)}`);

export type PdfCell = string | number;

/** A data table: the first column is text, the rest are right-aligned figures; rows never split and headings repeat on continuation pages. */
export function PdfTable({ head, rows, total, empty, align }: { head: string[]; rows: PdfCell[][]; total?: PdfCell[]; empty: string; align?: ("left" | "right")[] }) {
  if (!rows.length) return <PdfEmpty>{empty}</PdfEmpty>;
  const side = (i: number) => align?.[i] ?? (i === 0 ? "left" : "right");
  return (
    <table className="pdf-table w-full border-collapse text-[9.5pt] text-(--pdf-navy)">
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={h} className={side(i) === "left" ? "text-left" : "text-right"}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, r) => (
          <tr key={`${row[0]}-${r}`}>
            {row.map((c, i) => (
              <td key={i} className={side(i) === "left" ? "text-left" : "text-right tabular-nums"}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {total ? (
        <tfoot>
          <tr>
            {total.map((c, i) => (
              <td key={i} className={side(i) === "left" ? "text-left" : "text-right tabular-nums"}>
                {c}
              </td>
            ))}
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

export function PdfEmpty({ children }: { children: ReactNode }) {
  return <p className="pdf-keep rounded-[6pt] bg-(--pdf-tint) px-[12pt] py-[10pt] text-[10pt] text-(--pdf-muted)">{children}</p>;
}

/** A plain note under a chart or table: definitions, caveats and estimates. */
export function PdfNote({ children }: { children: ReactNode }) {
  return <p className="text-[8.5pt] leading-[1.45] text-(--pdf-muted)">{children}</p>;
}

/** A highlighted statement, such as an assessment or status, set off by a small blue accent line. */
export function PdfInsight({ children }: { children: ReactNode }) {
  return <p className="pdf-keep rounded-[6pt] border-l-[2pt] border-(--pdf-blue) bg-(--pdf-tint) px-[12pt] py-[9pt] text-[10.5pt] leading-[1.55] text-(--pdf-text)">{children}</p>;
}

/** Bulleted findings; each item keeps its title and detail together. */
export function PdfFindings({ items, tone = "neutral", empty }: { items: { title: string; detail?: string }[]; tone?: Tone; empty: string }) {
  if (!items.length) return <PdfEmpty>{empty}</PdfEmpty>;
  const dot = tone === "good" ? PDF_COLORS.green : tone === "bad" ? PDF_COLORS.red : PDF_COLORS.blue;
  return (
    <ul className="flex flex-col gap-[8pt]">
      {items.map((n) => (
        <li key={n.title} className="pdf-keep flex gap-[8pt] text-[10pt] leading-[1.45]">
          <span className="mt-[5pt] size-[5pt] shrink-0 rounded-full" style={{ background: dot }} aria-hidden />
          <span className="flex flex-col gap-[1pt]">
            <span className="text-(--pdf-navy)">{n.title}</span>
            {n.detail ? <span className="text-[8.5pt] text-(--pdf-muted)">{n.detail}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Two blocks side by side, e.g. a chart beside its table. */
export function PdfColumns({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 items-start gap-[16pt]">{children}</div>;
}

/** The report's closing notes: period, sources, method and confidentiality. */
export function PdfAbout({ rows, notes }: { rows: [string, string][]; notes: string[] }) {
  return (
    <section className="pdf-keep mt-[24pt] flex flex-col gap-[8pt] border-t-[0.75pt] border-(--pdf-border) pt-[12pt]">
      <h3 className="text-[12pt] font-semibold text-(--pdf-navy)">About this report</h3>
      <dl className="grid grid-cols-[38mm_minmax(0,1fr)] gap-x-[12pt] gap-y-[4pt] text-[9pt]">
        {rows.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-(--pdf-muted)">{term}</dt>
            <dd className="text-(--pdf-navy)">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="flex flex-col gap-[3pt] text-[8.5pt] leading-[1.45] text-(--pdf-muted)">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <p className="text-[8.5pt] font-medium text-(--pdf-navy)">Confidential. Prepared for clinic management from the clinic&apos;s own CRM records; do not share outside the clinic.</p>
    </section>
  );
}
