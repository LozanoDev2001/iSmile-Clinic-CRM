import type { ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { peso } from "@/features/billing/format";
import { compareMetric, formatMetric, shareOf, type Comparable } from "@/features/reports/pdf/pdf-format";
import type { LeadsReport } from "@backend/features/reports/reports.types";
import { BILLING_ENABLED } from "@backend/config/features";
import { monthLong } from "@/features/reports/components/report-views";

const MONTH_SHORT = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const monthShort = (m: string) => MONTH_SHORT.format(new Date(`${m}-01T00:00:00Z`));

const count = (n: number) => n.toLocaleString("en-PH");
const percentOrDash = (n: number | null) => (n === null ? "—" : formatMetric("percent", n));
const winRate = (won: number, lost: number) => shareOf(won, won + lost);
// The last column of the lead tables is the won value, left out while billing is off.
const withValue = <T,>(cells: T[]): T[] => (BILLING_ENABLED ? cells : cells.slice(0, -1));

/** Funnel stages step from brand blue to light blue; the last stage (Won) is green. */
const FUNNEL_COLORS = ["bg-report-blue", "bg-report-blue-2", "bg-report-blue-3", "bg-report-light-blue"];
/** Platform colours in order of leads received, shared by the donut and its legend. */
const SOURCE_COLORS = ["#245da8", "#86b1dc", "#102d49", "#ffaa24", "#3979bc", "#2a9db5", "#94a3b8"];
/** Beyond this many platforms a donut gets hard to read, so ranked bars are shown instead. */
const MAX_DONUT_SEGMENTS = SOURCE_COLORS.length;
/** A gap between donut segments, in percent of the ring. */
const SEGMENT_GAP = 0.6;
/** The donut ring is drawn on a circle of circumference 100, so lengths are percentages. */
const RING_RADIUS = 100 / (2 * Math.PI);

const TONE_TEXT = { good: "text-report-positive", bad: "text-report-negative", neutral: "text-report-muted" } as const;
const ARROWS = { up: "▲", down: "▼", flat: "" } as const;

function ReportCard({ title, note, action, children, className }: { title: string; note?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn("flex min-w-0 flex-col gap-4 rounded-xl border border-report-border bg-white p-5 sm:p-6", className)}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-base font-semibold text-report-navy">{title}</h3>
          {note ? <p className="text-[13px] text-report-muted">{note}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** The report's heading and period on the left, its controls (month, PDF) on the right. */
export function LeadReportToolbar({ month, previousMonth, toDate, children }: { month: string; previousMonth: string; toDate: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-[22px] font-semibold tracking-[-0.01em] text-report-navy sm:text-2xl">Lead Performance</h2>
        <p className="text-[13px] text-report-muted">
          {monthLong(month)}
          {toDate ? " · month to date" : ""} · compared with {monthLong(previousMonth)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

interface Kpi extends Comparable {
  label: string;
  context: string;
}

function KpiCard({ k, compareLabel }: { k: Kpi; compareLabel: string }) {
  const change = compareMetric(k);
  return (
    <div className="flex min-h-[118px] min-w-0 flex-col gap-1.5 rounded-xl border border-report-border bg-white p-[18px]">
      <span className="text-[13px] text-report-muted">{k.label}</span>
      <span className="text-[32px] leading-none font-semibold tracking-[-0.01em] text-report-navy tabular-nums">{k.value === null ? "—" : formatMetric(k.format, k.value)}</span>
      {change ? (
        <span className="text-xs text-report-muted tabular-nums">
          <span className={cn("font-medium", TONE_TEXT[change.tone])}>
            {ARROWS[change.direction]} {change.text}
          </span>{" "}
          vs {compareLabel}
        </span>
      ) : null}
      <span className="text-xs leading-snug text-report-muted">{k.context}</span>
    </div>
  );
}

function LeadKpiGrid({ r }: { r: LeadsReport }) {
  const p = r.previous;
  const consults = r.funnel.find((f) => f.label === "Consult booked")?.value ?? 0;
  const kpis: Kpi[] = [
    { label: "Leads received", value: r.received, previous: p.received, format: "count", better: "up", context: "Enquiries created this month" },
    { label: "Won", value: r.won, previous: p.won, format: "count", better: "up", context: "Leads closed as won this month" },
    { label: "Terminated", value: r.lost, previous: p.lost, format: "count", better: "down", context: "Leads closed as terminated this month" },
    { label: "Win rate", value: winRate(r.won, r.lost), format: "percent", context: "Won ÷ (won + terminated)" },
    BILLING_ENABLED
      ? { label: "Won value", value: r.wonValue, previous: p.wonValue, format: "peso", better: "up", context: "Accepted treatment value" }
      : { label: "Consults booked", value: consults, format: "count", context: "From this month's leads" },
    {
      label: "Still open",
      value: r.stillOpen,
      format: "count",
      context: `Of this month's leads${r.avgDaysToWin === null ? "" : ` · avg ${formatMetric("count", Math.round(r.avgDaysToWin * 10) / 10)} days to win`}`,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6 max-[340px]:grid-cols-1">
      {kpis.map((k) => (
        <KpiCard key={k.label} k={k} compareLabel={monthShort(p.month)} />
      ))}
    </div>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-[10px] bg-report-head px-4 py-5 text-[13px] text-report-muted">{children}</p>;
}

function LeadConversionFunnel({ r }: { r: LeadsReport }) {
  const received = r.funnel[0]?.value ?? 0;
  return (
    <ReportCard title="Lead Conversion Funnel" note="Progress of leads received during the selected month" className="lg:col-span-7">
      {received ? (
        <ol className="flex flex-col gap-3.5">
          {r.funnel.map((stage, i) => {
            const share = shareOf(stage.value, received) ?? 0;
            const last = i === r.funnel.length - 1;
            return (
              <li key={stage.label} className="grid grid-cols-[minmax(110px,150px)_minmax(0,1fr)_auto] items-center gap-3 text-[13px]">
                <span className="truncate text-report-navy">{stage.label}</span>
                <span className="h-3 rounded-full bg-report-head" role="img" aria-label={`${stage.label}: ${count(stage.value)} leads, ${formatMetric("percent", share)} of received`}>
                  <span className={cn("block h-full rounded-full", last ? "bg-report-positive" : FUNNEL_COLORS[Math.min(i, FUNNEL_COLORS.length - 1)])} style={{ width: `${Math.min(100, share)}%` }} />
                </span>
                <span className="w-[88px] text-right tabular-nums">
                  <span className="font-semibold text-report-navy">{count(stage.value)}</span>
                  <span className="text-report-muted"> · {formatMetric("percent", share)}</span>
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <EmptyNote>No leads were received in this month, so there is no funnel to show yet.</EmptyNote>
      )}
    </ReportCard>
  );
}

function Donut({ parts, total }: { parts: { label: string; value: number; color: string }[]; total: number }) {
  const gap = parts.length > 1 ? SEGMENT_GAP : 0;
  const lengths = parts.map((p) => (p.value / total) * 100);
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <svg viewBox="0 0 42 42" className="size-[140px] shrink-0 -rotate-90 sm:size-[168px]" role="img" aria-label={`${count(total)} leads by platform`}>
      <circle cx="21" cy="21" r={RING_RADIUS} fill="none" stroke="var(--color-report-head)" strokeWidth="5" />
      {parts.map((p, i) => {
        const dash = Math.max(lengths[i] - gap, 0.01);
        return <circle key={p.label} cx="21" cy="21" r={RING_RADIUS} fill="none" stroke={p.color} strokeWidth="5" strokeDasharray={`${dash} ${100 - dash}`} strokeDashoffset={-starts[i]} />;
      })}
      <g className="rotate-90 [transform-origin:21px_21px]">
        <text x="21" y="21" textAnchor="middle" className="fill-report-navy text-[8px] font-semibold tabular-nums">
          {count(total)}
        </text>
        <text x="21" y="26.5" textAnchor="middle" className="fill-report-muted text-[3.2px]">
          {total === 1 ? "lead" : "leads"}
        </text>
      </g>
    </svg>
  );
}

function LeadSourcesChart({ r }: { r: LeadsReport }) {
  const parts = r.bySource
    .filter((s) => s.received > 0)
    .sort((a, b) => b.received - a.received)
    .map((s, i) => ({ label: s.source, value: s.received, color: SOURCE_COLORS[i % SOURCE_COLORS.length] }));
  const legend = (
    <ul className="flex min-w-[200px] flex-1 flex-col gap-2.5">
      {parts.map((p) => (
        <li key={p.label} className="flex items-center gap-2.5 text-[13px]">
          <span className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} aria-hidden />
          <span className="min-w-0 flex-1 truncate text-report-navy" title={p.label}>
            {p.label}
          </span>
          <span className="tabular-nums">
            <span className="font-semibold text-report-navy">{count(p.value)}</span>
            <span className="text-report-muted"> · {percentOrDash(shareOf(p.value, r.received))}</span>
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <ReportCard title="Lead Sources" note="Enquiries received during the selected month" className="lg:col-span-5">
      {!parts.length ? (
        <EmptyNote>No enquiries were received in this month.</EmptyNote>
      ) : parts.length > MAX_DONUT_SEGMENTS ? (
        legend
      ) : (
        <div className="flex flex-wrap items-center gap-6 max-sm:justify-center">
          <Donut parts={parts} total={r.received} />
          {legend}
        </div>
      )}
    </ReportCard>
  );
}

type Cell = string | number;

function DataTable({ head, rows, total, empty, label }: { head: string[]; rows: Cell[][]; total?: Cell[]; empty: string; label: string }) {
  if (!rows.length) return <EmptyNote>{empty}</EmptyNote>;
  const cell = (i: number) => cn("h-11 px-3 tabular-nums", i === 0 ? "max-w-[220px] truncate text-left" : "text-right whitespace-nowrap");
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full min-w-[440px] text-[13px]" aria-label={label}>
        <thead>
          <tr className="bg-report-head text-xs text-report-muted">
            {head.map((h, i) => (
              <th key={h} scope="col" className={cn(cell(i), "h-9 font-medium first:rounded-l-lg last:rounded-r-lg")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row[0])} className="border-b border-report-border text-report-navy last:border-0">
              {row.map((c, i) => (
                <td key={i} className={cell(i)} title={i === 0 ? String(c) : undefined}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {total ? (
          <tfoot>
            <tr className="border-t border-report-navy/25 font-semibold text-report-navy">
              {total.map((c, i) => (
                <td key={i} className={cell(i)}>
                  {c}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

function PlatformPerformanceTable({ r }: { r: LeadsReport }) {
  return (
    <ReportCard title="Performance by Platform" note="Received this month; won and terminated are leads closed this month">
      <DataTable
        label="Performance by platform"
        head={withValue(["Platform", "Received", "Won", "Terminated", "Win rate", "Won value"])}
        rows={[...r.bySource].sort((a, b) => b.received - a.received).map((s) => withValue([s.source, s.received, s.won, s.lost, percentOrDash(winRate(s.won, s.lost)), peso(s.value)]))}
        total={withValue(["Total", r.received, r.won, r.lost, percentOrDash(winRate(r.won, r.lost)), peso(r.wonValue)])}
        empty="No leads were received or closed this month."
      />
    </ReportCard>
  );
}

function TeamPerformanceTable({ r }: { r: LeadsReport }) {
  const totals = r.byStaff.reduce((t, s) => ({ assigned: t.assigned + s.assigned, calls: t.calls + s.calls }), { assigned: 0, calls: 0 });
  return (
    <ReportCard title="Team Performance" note="Who was assigned and how their calls ended">
      <DataTable
        label="Team performance"
        head={withValue(["Team member", "Assigned", "Calls", "Won", "Terminated", "Win rate", "Won value"])}
        rows={r.byStaff.map((s) => withValue([s.name, s.assigned, s.calls, s.won, s.lost, percentOrDash(winRate(s.won, s.lost)), peso(s.value)]))}
        total={withValue(["Total", totals.assigned, totals.calls, r.won, r.lost, percentOrDash(winRate(r.won, r.lost)), peso(r.wonValue)])}
        empty="No calls were logged and no leads were closed this month."
      />
    </ReportCard>
  );
}

function TerminationReasonsPanel({ r }: { r: LeadsReport }) {
  if (!r.lost) {
    return (
      <section aria-label="Termination reasons" className="flex items-center gap-3 rounded-xl border border-report-border bg-white px-5 py-4">
        <CircleCheck className="size-5 shrink-0 text-report-positive" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="text-sm font-semibold text-report-navy">Termination Reasons</h3>
          <p className="text-[13px] text-report-muted">No leads terminated during the selected period.</p>
        </div>
        <span className="text-2xl font-semibold text-report-navy tabular-nums">0</span>
      </section>
    );
  }
  const reasons = [...r.lostReasons].sort((a, b) => b.value - a.value);
  return (
    <ReportCard title="Termination Reasons" note="Recorded reasons for leads terminated this month" action={<span className="text-2xl font-semibold text-report-navy tabular-nums">{count(r.lost)}</span>}>
      <ul className="flex flex-col gap-3">
        {reasons.map((b) => {
          const share = shareOf(b.value, r.lost) ?? 0;
          return (
            <li key={b.label} className="grid grid-cols-[minmax(120px,220px)_minmax(0,1fr)_auto] items-center gap-3 text-[13px]">
              <span className="truncate text-report-navy" title={b.label}>
                {b.label}
              </span>
              <span className="h-2.5 rounded-full bg-report-head">
                <span className="block h-full rounded-full bg-report-negative/75" style={{ width: `${Math.min(100, share)}%` }} />
              </span>
              <span className="w-[88px] text-right tabular-nums">
                <span className="font-semibold text-report-navy">{count(b.value)}</span>
                <span className="text-report-muted"> · {formatMetric("percent", share)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </ReportCard>
  );
}

function ReportMethodology() {
  const notes = [
    ["Leads received", "Enquiries created during the selected month."],
    ["Won and terminated", "Leads closed during the selected month, whenever the enquiry first came in. This is why the Won card can differ from the Won step of the funnel."],
    ["Conversion funnel", "How far the leads received this month have progressed so far."],
    ["Win rate", "Won ÷ (won + terminated), for leads closed this month. It is not the same as the share of received leads that were won."],
    ["Average days to win", "From enquiry to won, for leads won this month; shown under Still open."],
    ...(BILLING_ENABLED ? [["Won value", "The accepted treatment value; amounts billed appear in Billing as treatment is invoiced."]] : []),
  ];
  return (
    <details className="group rounded-xl border border-report-border bg-white px-5 py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-report-navy [&::-webkit-details-marker]:hidden">
        How these figures are counted
        <span className="text-xs font-normal text-report-muted group-open:hidden">Show</span>
        <span className="hidden text-xs font-normal text-report-muted group-open:inline">Hide</span>
      </summary>
      <dl className="mt-3 grid gap-x-6 gap-y-2.5 text-[13px] md:grid-cols-[180px_minmax(0,1fr)]">
        {notes.map(([term, text]) => (
          <div key={term} className="contents">
            <dt className="font-medium text-report-navy">{term}</dt>
            <dd className="text-report-muted">{text}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** Leads › Monthly report: KPIs, then conversion and sources, then the detailed tables, then terminations. */
export function LeadReport({ report: r }: { report: LeadsReport }) {
  return (
    <div className="flex flex-col gap-6">
      <LeadKpiGrid r={r} />
      <div className="grid gap-4 lg:grid-cols-12">
        <LeadConversionFunnel r={r} />
        <LeadSourcesChart r={r} />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <PlatformPerformanceTable r={r} />
        <TeamPerformanceTable r={r} />
      </div>
      <div className="flex flex-col gap-4">
        <TerminationReasonsPanel r={r} />
        <ReportMethodology />
      </div>
    </div>
  );
}
