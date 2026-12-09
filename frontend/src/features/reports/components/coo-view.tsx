import type { ReactNode } from "react";
import Link from "next/link";
import { peso } from "@/features/billing/format";
import { cn } from "@/lib/utils";
import type { CooCompare, CooFunnel, CooKpi, CooReport } from "@backend/features/reports/reports.types";
import { reportsHref } from "../report-params";
import { compactPeso } from "./overview-view";
import { CountUp } from "./count-up";
import { monthPeriod } from "../report-pdf";
import { CooPdf, type CooNote as Note } from "../pdf/coo-pdf";
import { fullMonth, reportFileName } from "../pdf/pdf-format";
import { DownloadPdfButton } from "./download-pdf-button";
import { ReportDocument } from "./report-document";
import { BILLING_ENABLED } from "@backend/config/features";

const BLUE = "#1D5296";
const GREY = "#B8C2CF";
const ORANGE = "#F39A1E";
const TEAL = "#2A9DB5";
const GREEN = "#2E9E63";
const FUNNEL_COLORS = [TEAL, "#2F64A8", "#C8902A"];
const STAGGER_MS = 40;

const COO_TITLE = "Monthly COO report";
const card = "report-card flex min-w-0 flex-col gap-3 rounded-[24px] bg-gradient-to-b from-white to-[#FAFCFF] p-5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]";
const eyebrow = "text-[11px] font-semibold tracking-[0.08em] text-[#46566B] uppercase";
const note = "rounded-xl bg-[#F4F6F9] px-3 py-2 text-xs text-[#46566B]";

const asDate = (month: string) => new Date(`${month}-01T00:00:00Z`);
const monthShort = (m: string) => new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" }).format(asDate(m));
const monthName = (m: string) => new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" }).format(asDate(m));
const monthOnly = (m: string) => new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "UTC" }).format(asDate(m));
const dateText = (d: Date) => new Intl.DateTimeFormat("en-PH", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Manila" }).format(d);
const count = (n: number) => n.toLocaleString("en-PH");
const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "—");

function formatKpi(k: Pick<CooKpi, "format">, n: number) {
  if (k.format === "percent") return `${n.toLocaleString("en-PH", { maximumFractionDigits: 1 })}%`;
  if (k.format === "minutes") return `${n.toLocaleString("en-PH", { maximumFractionDigits: 1 })} min`;
  return count(n);
}

/** "+5%" for counts, "+4.9 pts" for rates, or null when either side is missing. */
function changeText(k: CooKpi) {
  if (k.value === null || k.previous === null) return null;
  const diff = k.value - k.previous;
  if (k.format === "count") return k.previous ? `${diff >= 0 ? "+" : "−"}${Math.abs(Math.round((diff / k.previous) * 100))}%` : `${diff >= 0 ? "+" : "−"}${count(Math.abs(diff))}`;
  const unit = k.format === "percent" ? " pts" : k.format === "minutes" ? " min" : "";
  return `${diff >= 0 ? "+" : "−"}${Math.abs(diff).toLocaleString("en-PH", { maximumFractionDigits: 1 })}${unit}`;
}

function Pill({ children, tone }: { children: ReactNode; tone: "green" | "red" | "orange" | "grey" }) {
  const tones = { green: "bg-[#E7F6EE] text-[#1F7A4C]", red: "bg-[#FDECEA] text-[#B42318]", orange: "bg-[#FFF1DC] text-[#A55A00]", grey: "bg-[#EEF1F5] text-[#5E6B7E]" };
  return <span className={cn("inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[10px] font-semibold", tones[tone])}>{children}</span>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className={eyebrow}>{title}</h2>
      {children}
    </section>
  );
}

function Controls({ r }: { r: CooReport }) {
  const chip = (on: boolean) => cn("inline-flex h-9 items-center rounded-full px-3.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[#1D5296]/40", on ? "bg-[#0E2A47] font-semibold text-white" : "text-[#46566B] hover:text-[#0E2A47]");
  const compares: [CooCompare, string][] = [
    ["previous_month", "vs previous month"],
    ["previous_year", "vs same month last year"],
  ];
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <nav aria-label="Month" className="flex rounded-full bg-white p-1 shadow-[0_1px_2px_rgba(14,42,71,0.06)]">
        {r.months.map((m) => (
          <Link key={m} href={reportsHref({ tab: "coo", month: m, compare: r.compare })} aria-current={m === r.month ? "page" : undefined} className={chip(m === r.month)}>
            {monthShort(m)}
          </Link>
        ))}
      </nav>
      <nav aria-label="Compare with" className="flex rounded-full bg-white p-1 shadow-[0_1px_2px_rgba(14,42,71,0.06)]">
        {compares.map(([c, label]) => (
          <Link key={c} href={reportsHref({ tab: "coo", month: r.month, compare: c })} aria-current={c === r.compare ? "page" : undefined} className={chip(c === r.compare)}>
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Hero({ r, fileName }: { r: CooReport; fileName: string }) {
  const leads = r.kpis.find((k) => k.key === "new_leads")?.value ?? 0;
  return (
    <section className="flex break-inside-avoid flex-wrap items-center gap-4 rounded-[26px] bg-gradient-to-r from-[#0E2A47] to-[#1D5296] px-6 py-6 text-white">
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5">
        <span className="text-[11px] font-semibold tracking-[0.1em] text-[#F7B556] uppercase">Monthly COO KPI review · crwdForce</span>
        <h2 className="text-[26px] font-medium">
          {monthName(r.month)}
          {r.clinicName ? ` · ${r.clinicName}` : ""}
        </h2>
        <p className="text-[13px] text-[#CFE0F5]">
          Prepared by crwdForce for {r.preparedFor} · {r.toDate ? "month to date" : "full month"} · generated {dateText(r.generatedAt)}
        </p>
      </div>
      <div className="flex min-w-[210px] flex-col gap-2 rounded-[18px] border border-white/20 bg-white/10 px-4 py-3">
        <div className="flex gap-5">
          <span className="flex flex-col">
            <span className="text-[11px] tracking-[0.08em] text-[#CFE0F5] uppercase">New leads</span>
            <span className="text-[26px] leading-tight font-medium">{count(leads)}</span>
          </span>
          {BILLING_ENABLED ? (
            <span className="flex flex-col">
              <span className="text-[11px] tracking-[0.08em] text-[#CFE0F5] uppercase">Production</span>
              <span className="text-[26px] leading-tight font-medium">{compactPeso(r.production.value)}</span>
            </span>
          ) : null}
        </div>
        <DownloadPdfButton fileName={fileName} className="w-full justify-center border-0" />
      </div>
    </section>
  );
}

function Donut({ value }: { value: number }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg width="132" height="132" viewBox="0 0 140 140" role="img" aria-label={`${value}% of leads booked`} className="shrink-0">
      <circle cx="70" cy="70" r={radius} fill="none" stroke="#EEE3D0" strokeWidth="16" />
      <circle cx="70" cy="70" r={radius} fill="none" stroke={ORANGE} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${(Math.min(value, 100) / 100) * circumference} ${circumference}`} transform="rotate(-90 70 70)" />
      <text x="70" y="72" textAnchor="middle" className="fill-[#0E2A47] text-[22px] font-semibold">
        {Math.round(value)}%
      </text>
      <text x="70" y="92" textAnchor="middle" className="fill-[#5E6B7E] text-[10px]">
        booked
      </text>
    </svg>
  );
}

function Trend({ points }: { points: CooReport["focus"]["trend"] }) {
  const width = 260;
  const height = 110;
  const pad = 22;
  const max = Math.max(1, ...points.map((p) => p.value ?? 0)) * 1.2;
  const x = (i: number) => pad + (i * (width - pad * 2)) / Math.max(1, points.length - 1);
  const y = (v: number) => height - pad - (v / max) * (height - pad * 2);
  const known = points.flatMap((p, i) => (p.value === null ? [] : [{ month: p.month, value: p.value, i }]));
  return (
    <svg viewBox={`0 0 ${width} ${height + 14}`} width="100%" height={height + 14} role="img" aria-label={`3-month trend: ${points.map((p) => `${monthOnly(p.month)} ${p.value === null ? "no leads" : `${p.value}%`}`).join(", ")}`} className="max-w-[340px]">
      <line x1={pad} x2={width - pad} y1={height - pad} y2={height - pad} stroke="#E3E7ED" />
      <polyline points={known.map((p) => `${x(p.i)},${y(p.value)}`).join(" ")} fill="none" stroke="#2F64A8" strokeWidth="2" />
      {known.map((p, idx) => (
        <g key={p.month}>
          <circle cx={x(p.i)} cy={y(p.value)} r="4" fill={idx === known.length - 1 ? ORANGE : "#2F64A8"} />
          <text x={x(p.i)} y={y(p.value) - 8} textAnchor="middle" className="fill-[#0E2A47] text-[10px] font-semibold">
            {Math.round(p.value)}%
          </text>
        </g>
      ))}
      {points.map((p, i) => (
        <text key={p.month} x={x(i)} y={height + 10} textAnchor="middle" className="fill-[#5E6B7E] text-[10px]">
          {monthOnly(p.month)}
        </text>
      ))}
    </svg>
  );
}

const rate = (n: number) => `${n.toLocaleString("en-PH", { maximumFractionDigits: 1 })}%`;

function FocusCard({ r, compareLabel }: { r: CooReport; compareLabel: string }) {
  const f = r.focus;
  const change = f.value === null || f.previous === null ? null : f.value - f.previous;
  return (
    <section className="flex break-inside-avoid flex-col gap-3 rounded-[24px] border border-[#F7D9A8] bg-[#FFF8EC] px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-semibold tracking-[0.08em] text-[#A55A00] uppercase">★ Focus KPI</span>
          <h3 className="text-lg font-semibold text-[#0E2A47]">Lead-to-booking rate</h3>
          <p className="text-xs text-[#5E6B7E]">Leads created in the month that booked a visit ÷ all leads created that month</p>
        </div>
        {f.value === null ? (
          <Pill tone="grey">No leads this month</Pill>
        ) : change === null ? null : (
          <Pill tone={change >= 0 ? "green" : "orange"}>
            {change >= 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)} pts vs {compareLabel}
          </Pill>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <Donut value={f.value ?? 0} />
        <div className="flex min-w-0 flex-[1_1_260px] flex-wrap gap-6">
          <span className="flex flex-col">
            <span className={eyebrow}>{monthOnly(r.month)}</span>
            <span className="text-2xl font-semibold text-[#0E2A47]">{f.value === null ? "—" : rate(f.value)}</span>
            <span className="text-xs text-[#5E6B7E]">
              {count(f.booked)} of {count(f.leads)} leads booked
            </span>
          </span>
          <span className="flex flex-col">
            <span className={eyebrow}>{compareLabel}</span>
            <span className="text-2xl font-semibold text-[#5E6B7E]">{f.previous === null ? "—" : rate(f.previous)}</span>
            <span className="text-xs text-[#5E6B7E]">{f.previous === null ? "No leads that month" : "comparison month"}</span>
          </span>
        </div>
        <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
          <span className={eyebrow}>3-month trend</span>
          <Trend points={f.trend} />
        </div>
      </div>
    </section>
  );
}

/** Counts and rates count up; minutes show with their unit. */
function kpiValue(k: CooKpi) {
  if (k.value === null) return "—";
  if (k.format === "minutes") return formatKpi(k, k.value);
  return <CountUp value={k.value} kind={k.format} />;
}

/** Whether the month moved the better way; null when unchanged or either side is missing. */
function improved(k: Pick<CooKpi, "value" | "previous" | "better">) {
  if (k.value === null || k.previous === null || k.value === k.previous) return null;
  return k.better === "up" ? k.value > k.previous : k.value < k.previous;
}

function KpiCard({ k, compareLabel }: { k: CooKpi; compareLabel: string }) {
  const change = changeText(k);
  const better = improved(k);
  return (
    <article className={cn(card, "gap-2")}>
      <span className={eyebrow}>{k.label}</span>
      <span className="text-[28px] leading-tight font-medium text-[#0E2A47]">{kpiValue(k)}</span>
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E6B7E]">
        {change && better !== null ? (
          <Pill tone={better ? "green" : "red"}>
            {(k.value ?? 0) > (k.previous ?? 0) ? "▲" : "▼"} {change} vs {compareLabel}
          </Pill>
        ) : null}
        <span>
          {compareLabel}: {k.previous === null ? "—" : formatKpi(k, k.previous)}
        </span>
      </div>
      <p className="text-xs text-[#5E6B7E]">{k.detail}</p>
    </article>
  );
}

/** Figures that moved the better or the worse way against the comparison month. */
function notes(r: CooReport) {
  const well: Note[] = [];
  const improve: Note[] = [];
  for (const k of r.kpis) {
    const better = improved(k);
    if (better === null || k.value === null || k.previous === null) continue;
    const item = { title: `${k.label}: ${formatKpi(k, k.previous)} → ${formatKpi(k, k.value)}.`, detail: k.detail, tag: k.key === "booking_rate" ? "focus KPI" : (changeText(k) ?? "") };
    (better ? well : improve).push(item);
  }
  const p = r.production;
  const better = BILLING_ENABLED ? improved({ value: p.value, previous: p.previous, better: "up" }) : null;
  if (better !== null) {
    const item = { title: `Production ${peso(p.previous)} → ${peso(p.value)}.`, detail: "Sales invoices issued, VAT included; cancelled invoices left out.", tag: p.previous ? `${p.value >= p.previous ? "+" : "−"}${Math.abs(Math.round(((p.value - p.previous) / p.previous) * 100))}%` : "new" };
    (better ? well : improve).push(item);
  }
  return { well, improve };
}

function NoteList({ title, sub, items, dot, empty }: { title: string; sub: string; items: Note[]; dot: string; empty: string }) {
  return (
    <section className={card}>
      <div>
        <h3 className="text-[15px] font-semibold text-[#0E2A47]">{title}</h3>
        <p className="text-xs text-[#5E6B7E]">{sub}</p>
      </div>
      {items.length ? (
        <ul className="flex flex-col gap-3">
          {items.map((n) => (
            <li key={n.title} className="flex gap-2.5">
              <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: dot }} aria-hidden />
              <span className="flex flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[#0E2A47]">
                  {n.title}
                  <Pill tone={dot === GREEN ? "green" : "orange"}>{n.tag}</Pill>
                </span>
                <span className="text-xs text-[#5E6B7E]">{n.detail}</span>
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

function Meter({ label, value, max, color, right, i = 0 }: { label: string; value: number; max: number; color: string; right: string; i?: number }) {
  return (
    <li className="grid grid-cols-[minmax(90px,150px)_minmax(0,1fr)_56px] items-center gap-3 text-[13px]">
      <span className="truncate text-[#46566B]">{label}</span>
      <span className="h-2.5 rounded-full bg-[#EEF1F5]" aria-hidden>
        <span className="report-grow block h-full rounded-full" style={{ width: `${max ? (value / max) * 100 : 0}%`, background: color, animationDelay: `${i * STAGGER_MS}ms` }} />
      </span>
      <span className="text-right text-[#0E2A47] tabular-nums">{right}</span>
    </li>
  );
}

function SourcesCard({ r, compareLabel }: { r: CooReport; compareLabel: string }) {
  const max = Math.max(1, ...r.sources.flatMap((s) => [s.current, s.previous]));
  const total = r.sources.reduce((s, x) => s + x.current, 0);
  const before = r.sources.reduce((s, x) => s + x.previous, 0);
  const plot = 150;
  return (
    <section className={card}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-[#0E2A47]">Leads by source</h3>
          <p className="text-xs text-[#5E6B7E]">
            {compareLabel} vs {monthOnly(r.month)} · {count(before)} → {count(total)} leads
          </p>
        </div>
        <ul className="flex gap-3 text-xs text-[#46566B]">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: GREY }} aria-hidden />
            {compareLabel}
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: BLUE }} aria-hidden />
            {monthOnly(r.month)}
          </li>
        </ul>
      </div>
      {r.sources.length ? (
        <div className="overflow-x-auto">
          <ol className="flex items-end justify-center gap-3 border-b border-[#E3E7ED]" style={{ height: plot + 20, minWidth: r.sources.length * 56 }}>
            {r.sources.map((s, i) => (
              <li key={s.label} tabIndex={0} aria-label={`${s.label}: ${s.current} this month, ${s.previous} in ${compareLabel}`} className="flex h-full max-w-[64px] flex-1 flex-col items-center justify-end outline-none">
                <span className="mb-1 text-[11px] font-medium text-[#0E2A47] tabular-nums">{s.current}</span>
                <span className="flex w-full items-end justify-center gap-0.5" aria-hidden>
                  {[s.previous, s.current].map((v, j) => (
                    <span key={j} className="report-rise w-[40%] rounded-t-[4px]" style={{ height: v ? Math.max(3, (v / max) * plot) : 0, background: j ? BLUE : GREY, animationDelay: `${i * STAGGER_MS}ms` }} />
                  ))}
                </span>
              </li>
            ))}
          </ol>
          <div className="flex justify-center gap-3 pt-1.5" style={{ minWidth: r.sources.length * 56 }} aria-hidden>
            {r.sources.map((s) => (
              <span key={s.label} className="max-w-[64px] flex-1 truncate text-center text-[10px] text-[#5E6B7E]">
                {s.label}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-[#5E6B7E]">No leads in either month.</p>
      )}
    </section>
  );
}

function CitiesCard({ r }: { r: CooReport }) {
  const total = r.cities.reduce((s, c) => s + c.value, 0);
  return (
    <section className={card}>
      <div>
        <h3 className="text-[15px] font-semibold text-[#0E2A47]">Where {monthOnly(r.month)}&apos;s leads live</h3>
        <p className="text-xs text-[#5E6B7E]">City of residence · {count(total)} leads</p>
      </div>
      {total ? (
        <ul className="flex flex-col gap-2">
          {r.cities.map((c, i) => (
            <Meter key={c.label} label={c.label} value={c.value} max={total} color={TEAL} right={`${c.value} · ${share(c.value, total)}`} i={i} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[#5E6B7E]">No leads this month.</p>
      )}
      <p className={note}>From the city picked when each lead was added; leads without one are counted as Not recorded.</p>
    </section>
  );
}

function FunnelCard({ f, color }: { f: CooFunnel; color: string }) {
  const steps: [string, number][] = [
    ["Leads", f.leads],
    ["Contacted", f.contacted],
    ["Booked", f.booked],
    ["Treated", f.treated],
  ];
  return (
    <section className={card}>
      <div>
        <h3 className="text-[15px] font-semibold text-[#0E2A47]">{f.source}</h3>
        <p className="text-xs text-[#5E6B7E]">Leads from this platform this month, by how far they got</p>
      </div>
      <ul className="flex flex-col gap-2">
        {steps.map(([label, v], i) => (
          <Meter key={label} label={label} value={v} max={f.leads} color={color} right={count(v)} i={i} />
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <span className="flex flex-col rounded-xl bg-[#F4F6F9] px-3 py-2">
          <span className="text-lg font-medium text-[#0E2A47]">{share(f.booked, f.leads)}</span>
          <span className="text-[11px] text-[#5E6B7E]">lead → booked</span>
        </span>
        <span className="flex flex-col rounded-xl bg-[#F4F6F9] px-3 py-2">
          <span className="text-lg font-medium text-[#0E2A47]">{share(f.treated, f.booked)}</span>
          <span className="text-[11px] text-[#5E6B7E]">booked → treated</span>
        </span>
      </div>
    </section>
  );
}

function Training({ t }: { t: CooReport["training"] }) {
  const tile = (label: string, value: string, sub: string) => (
    <span className="flex flex-col rounded-2xl bg-[#F4F6F9] px-4 py-3">
      <span className={eyebrow}>{label}</span>
      <span className="text-2xl font-medium text-[#0E2A47]">{value}</span>
      <span className="text-[11px] text-[#5E6B7E]">{sub}</span>
    </span>
  );
  if (!t.answers) return <p className={cn(card, "text-sm text-[#5E6B7E]")}>No Front Desk Academy drills were answered this month.</p>;
  const accuracy = (r: { correct: number; answered: number }) => Math.round((r.correct / r.answered) * 100);
  const weakest = [...t.byTopic].sort((a, b) => accuracy(a) - accuracy(b))[0];
  return (
    <section className={cn(card, "grid gap-5 lg:grid-cols-2 print:grid-cols-2!")}>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          {tile("Drills completed", count(t.drills), `${count(t.answers)} answers`)}
          {tile("Team accuracy", t.accuracy === null ? "—" : `${Math.round(t.accuracy)}%`, "first-try answers")}
          {tile("Safety misses", count(t.safetyMisses), "wrong safety answers")}
        </div>
        <span className={eyebrow}>Accuracy by staff</span>
        <ul className="flex flex-col gap-2">
          {t.byStaff.map((s, i) => (
            <Meter key={s.name} label={`${s.name} · ${s.correct}/${s.answered}`} value={accuracy(s)} max={100} color={GREEN} right={`${accuracy(s)}%`} i={i} />
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-3">
        <span className={eyebrow}>Team mastery by unit</span>
        <ul className="flex flex-col gap-2">
          {t.byTopic.map((u, i) => (
            <Meter key={u.topic} label={u.topic} value={accuracy(u)} max={100} color={GREEN} right={`${accuracy(u)}%`} i={i} />
          ))}
        </ul>
        {weakest ? (
          <p className={note}>
            Weakest unit: {weakest.topic} ({accuracy(weakest)}%, {weakest.answered} answers).
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** Monthly COO review from the clinic's records: focus KPI, scorecard against the comparison month, marketing and training. */
export function CooReportView({ report: r, clinicName }: { report: CooReport; clinicName: string }) {
  const compareLabel = monthOnly(r.compareMonth) + (r.compare === "previous_year" ? ` ${r.compareMonth.slice(0, 4)}` : "");
  const { well, improve } = notes(r);
  const period = monthPeriod(r.month);
  const leads = r.kpis.find((k) => k.key === "new_leads")?.value ?? 0;
  const focus = r.focus.value === null ? "no leads to measure the booking rate" : `a ${rate(r.focus.value)} booking rate (${count(r.focus.booked)} of ${count(r.focus.leads)} leads)`;

  return (
    <ReportDocument
      title={COO_TITLE}
      period={period}
      details={[`vs ${monthName(r.compareMonth)}`, ...(r.clinicName ? [r.clinicName] : [])]}
      generatedAt={r.generatedAt}
      pdf={<CooPdf report={r} well={well} improve={improve} clinicName={clinicName} />}
    >
      <Controls r={r} />
      <Hero r={r} fileName={reportFileName(r.clinicName || clinicName, "Monthly COO Report", fullMonth(r.month))} />
      <FocusCard r={r} compareLabel={compareLabel} />
      <Section title={`Scorecard · ${monthName(r.month)} vs ${monthName(r.compareMonth)}`}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 print:grid-cols-5!">
          {r.kpis.map((k) => (
            <KpiCard key={k.key} k={k} compareLabel={compareLabel} />
          ))}
        </div>
      </Section>
      <div className="grid gap-4 lg:grid-cols-2 print:grid-cols-2!">
        <NoteList title="What went well" sub={`Better than ${monthName(r.compareMonth)}`} items={well} dot={GREEN} empty={`Nothing improved on ${monthName(r.compareMonth)} yet.`} />
        <NoteList title="Areas for improvement" sub={`Worse than ${monthName(r.compareMonth)}`} items={improve} dot={ORANGE} empty={`Nothing slipped against ${monthName(r.compareMonth)}.`} />
      </div>
      <Section title="Marketing and lead generation">
        <div className="grid gap-4 lg:grid-cols-2 print:grid-cols-2!">
          <SourcesCard r={r} compareLabel={compareLabel} />
          <CitiesCard r={r} />
        </div>
        {r.funnels.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-3!">
            {r.funnels.map((f, i) => (
              <FunnelCard key={f.source} f={f} color={FUNNEL_COLORS[i % FUNNEL_COLORS.length]} />
            ))}
          </div>
        ) : null}
      </Section>
      <Section title="Front desk training · Front Desk Academy">
        <Training t={r.training} />
      </Section>
      <p className="break-inside-avoid rounded-[20px] border-l-4 border-[#1D5296] bg-white px-5 py-4 text-[13px] text-[#0E2A47]">
        <b>Bottom line:</b> {monthName(r.month)}
        {r.toDate ? " so far" : ""}: {count(leads)} new lead{leads === 1 ? "" : "s"}
        {BILLING_ENABLED ? <>, {focus}, and {peso(r.production.value)} in production.</> : <> and {focus}.</>}
        <span className="mt-1 block text-[11px] text-[#5E6B7E]">
          crwdForce monthly review · figures from the iSmile CRM for {monthName(r.month)} vs {monthName(r.compareMonth)}.
        </span>
      </p>
    </ReportDocument>
  );
}
