import Link from "next/link";
import { peso } from "@/features/billing/format";
import { cn } from "@/lib/utils";
import type { ConsultantMetric, ConsultantReport, ConsultantSpan } from "@backend/features/reports/reports.types";
import { reportsHref } from "../report-params";
import { AdviceProvider, MiaAdvice } from "./mia-advice";
import { ConsultantPdf } from "../pdf/consultant-pdf";
import { reportFileName } from "../pdf/pdf-format";
import { DownloadPdfButton } from "./download-pdf-button";
import { ReportDocument } from "./report-document";

const SPANS: [ConsultantSpan, string][] = [
  ["7d", "7D"],
  ["30d", "30D"],
  ["90d", "90D"],
  ["custom", "Custom"],
];

const CONSULTANT_TITLE = "crwdForce consultant report";
const card = "report-card flex min-w-0 flex-col gap-3 rounded-[24px] bg-gradient-to-b from-white to-[#FAFCFF] p-5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]";
const dayMonth = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "UTC" });
const dayMonthYear = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const daysOf = (r: { from: string; to: string }) => Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86_400_000) + 1;

function format(m: ConsultantMetric, n: number) {
  if (m.format === "peso") return peso(n);
  if (m.format === "percent") return `${n.toLocaleString("en-PH", { maximumFractionDigits: 1 })}%`;
  if (m.format === "minutes") return `${n.toLocaleString("en-PH", { maximumFractionDigits: 1 })} min`;
  return n.toLocaleString("en-PH");
}

/** "(+4.4 pts)", "(−1.3 min)", "(+₱2,000.00)" or "(+5)". */
function change(m: ConsultantMetric) {
  const diff = (m.value ?? 0) - (m.previous ?? 0);
  const sign = diff >= 0 ? "+" : "−";
  const size = Math.abs(diff);
  if (m.format === "percent") return `${sign}${size.toLocaleString("en-PH", { maximumFractionDigits: 1 })} pts`;
  if (m.format === "minutes") return `${sign}${size.toLocaleString("en-PH", { maximumFractionDigits: 1 })} min`;
  if (m.format === "peso") return `${sign}${peso(size)}`;
  return `${sign}${size.toLocaleString("en-PH")}`;
}

const moveText = (m: ConsultantMetric) => `${format(m, m.value ?? 0)}, from ${format(m, m.previous ?? 0)} (${change(m)})`;

/** One plain sentence from the figures: lead volume, the biggest improvement and the biggest slip. */
function summary(r: ConsultantReport) {
  const days = daysOf(r.range);
  const leads = r.metrics.find((m) => m.key === "leads");
  const parts = [`${days}-day view: ${leads?.value ?? 0} total leads (${(leads?.value ?? 0) >= (leads?.previous ?? 0) ? "up" : "down"} from ${leads?.previous ?? 0} in the ${days} days before).`];
  const best = r.strengths[0];
  const worst = r.watch[0];
  if (best) parts.push(`Strongest move: ${best.label} — ${format(best, best.value ?? 0)}, from ${format(best, best.previous ?? 0)}.`);
  parts.push(worst ? `Needs the most attention: ${worst.label} — ${format(worst, worst.value ?? 0)}, from ${format(worst, worst.previous ?? 0)}.` : "Nothing slipped against the days before.");
  return parts.join(" ");
}

function MoveList({ title, items, dot, empty }: { title: string; items: ConsultantMetric[]; dot: string; empty: string }) {
  return (
    <section className={card}>
      <h2 className="text-[15px] font-semibold text-[#0E2A47]">{title}</h2>
      {items.length ? (
        <ul className="flex flex-col gap-2">
          {items.map((m) => (
            <li key={m.key} className="report-fade flex gap-2.5 rounded-xl bg-[#F7F9FC] px-4 py-3">
              <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: dot }} aria-hidden />
              <span className="flex flex-col gap-0.5">
                <span className="text-[13px] font-semibold text-[#0E2A47]">{m.label}</span>
                <span className="text-xs text-[#46566B] tabular-nums">{moveText(m)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[#5E6B7E]">{empty}</p>
      )}
    </section>
  );
}

/** crwdForce consultant: Mia's review of the period against the same number of days before it. */
export function ConsultantView({ report: r, clinicName }: { report: ConsultantReport; clinicName: string }) {
  const days = daysOf(r.range);
  const query = { span: r.span, ...(r.span === "custom" ? r.range : {}) };
  const rangeText = `${dayMonth.format(asDate(r.range.from))} – ${dayMonthYear.format(asDate(r.range.to))} · ${days} day${days === 1 ? "" : "s"} · compared with the ${days} days before`;

  return (
    <AdviceProvider>
    <ReportDocument
      title={CONSULTANT_TITLE}
      period={r.range}
      details={[`Compared with the ${days} days before`]}
      pdf={<ConsultantPdf report={r} summary={summary(r)} clinicName={clinicName} generatedAt={new Date()} />}
    >
      <section className={cn(card, "gap-4")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#0E2A47] text-sm font-semibold text-[#F7B556]" aria-hidden>
              M
            </span>
            <div className="flex flex-col gap-0.5">
              <h2 className="text-lg font-medium text-[#0E2A47]">crwdForce consultant</h2>
              <p className="text-xs text-[#5E6B7E]">Mia&apos;s review of patient intake, conversion and the front desk · {rangeText}</p>
            </div>
          </div>
          <DownloadPdfButton fileName={reportFileName(clinicName, "crwdForce Consultant", r.range)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <nav aria-label="Range" className="flex rounded-full bg-[#F1F4F8] p-1 print:hidden">
            {SPANS.map(([span, label]) => (
              <Link
                key={span}
                href={reportsHref({ tab: "consultant" }, { span })}
                aria-current={r.span === span ? "page" : undefined}
                className={cn("inline-flex h-8 items-center rounded-full px-3.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#1D5296]/40", r.span === span ? "bg-[#0E2A47] font-semibold text-white" : "text-[#46566B] hover:text-[#0E2A47]")}
              >
                {label}
              </Link>
            ))}
          </nav>
          {r.span === "custom" ? (
            <form method="get" action="/reports" className="flex flex-wrap items-center gap-2 print:hidden">
              <input type="hidden" name="tab" value="consultant" />
              <input type="hidden" name="span" value="custom" />
              <input type="date" name="from" aria-label="From" defaultValue={r.range.from} required className="h-8 rounded-full border border-[#D5DCE5] bg-white px-3 text-[13px]" />
              <input type="date" name="to" aria-label="To" defaultValue={r.range.to} required className="h-8 rounded-full border border-[#D5DCE5] bg-white px-3 text-[13px]" />
              <button type="submit" className="h-8 rounded-full bg-[#1D5296] px-4 text-[13px] font-medium text-white hover:brightness-110">
                Apply
              </button>
            </form>
          ) : null}
        </div>
        <p className="text-sm text-[#0E2A47]">{summary(r)}</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2 print:grid-cols-2!">
        <MoveList title="Strengths" items={r.strengths} dot="#2E9E63" empty="No figure improved on the days before." />
        <MoveList title="Watch items" items={r.watch} dot="#D9483B" empty="No figure slipped against the days before." />
      </div>

      <section className={card}>
        <div>
          <h2 className="text-[15px] font-semibold text-[#0E2A47]">Recommended actions</h2>
          <p className="text-xs text-[#5E6B7E]">Written by Mia from the figures above when you ask</p>
        </div>
        <MiaAdvice query={query} connected={r.miaConnected} />
      </section>

      <p className="text-[11px] text-[#5E6B7E]">
        Figures from the clinic&apos;s own records for this period. Mia explains the numbers and suggests next steps; decisions stay with the team.
      </p>
    </ReportDocument>
    </AdviceProvider>
  );
}
