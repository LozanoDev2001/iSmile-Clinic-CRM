import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarX, CircleCheck, CircleDollarSign, ReceiptText, UserPlus, UserRoundCheck, Wallet, type LucideIcon } from "lucide-react";
import { SOURCE_LABELS } from "@/features/appointments/calendar-state";
import { peso } from "@/features/billing/format";
import { clinicToday } from "@/config/clinic";
import { cn } from "@/lib/utils";
import type { BookingSource } from "@backend/features/appointments/appointments.types";
import type { ChartUnit, KpiKey, MiaMetric, OverviewKpi, OverviewReport, RevenuePoint, UtilisationRow } from "@backend/features/reports/reports.types";
import { reportsHref } from "../report-params";
import { CardTabs } from "./card-tabs";
import { CountUp } from "./count-up";
import { InfoTip } from "./info-tip";
import { BILLING_ENABLED } from "@backend/config/features";

const KPI_ICONS: Record<KpiKey, LucideIcon> = {
  revenue: CircleDollarSign,
  collections: Wallet,
  receivables: ReceiptText,
  new_patients: UserPlus,
  returning_patients: UserRoundCheck,
  appointments: CalendarCheck,
  completion_rate: CircleCheck,
  no_show_rate: CalendarX,
};
/** Booking channel colours from the design; Mia chat and calls keep orange for when bookings are tagged as Mia's. */
const CHANNEL_COLORS: Record<string, string> = { front_desk: "#0E2A47", online: "#9DC0EE", phone: "#1D5296", walk_in: "#7A5AF8", lead: "#2E9E63" };
const DENTIST_COLORS = ["#1D5296", "#8B5CF6", "#F39A1E", "#2E9E63", "#D9483B", "#0EA5E9"];

const card = "report-card flex min-w-0 flex-col gap-3.5 rounded-[24px] bg-gradient-to-b from-white to-[#FAFCFF] p-5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]";
const cardTitle = "text-[15px] font-semibold text-[#0E2A47]";

const count = (n: number) => n.toLocaleString("en-PH");
const percent = (n: number) => `${n.toLocaleString("en-PH", { maximumFractionDigits: 1 })}%`;
/** "₱494K" for chart caps and compact figures; exact amounts are in tooltips. */
export const compactPeso = (n: number) =>
  n >= 1_000_000 ? `₱${(n / 1_000_000).toLocaleString("en-PH", { maximumFractionDigits: 1 })}M` : n >= 1000 ? `₱${(n / 1000).toLocaleString("en-PH", { maximumFractionDigits: 1 })}K` : `₱${Math.round(n).toLocaleString("en-PH")}`;
const formatValue = (format: OverviewKpi["format"], n: number) => (format === "peso" ? peso(n) : format === "percent" ? percent(n) : count(n));

const monthFormat = new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "UTC" });
const monthYearFormat = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
const dayMonthFormat = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "UTC" });
const asDate = (d: string) => new Date(`${d}T00:00:00Z`);
const day = (d: string) => Number(d.slice(8, 10));
/** Axis label: the month, or the days of a week ("5–11"). */
const barLabel = (p: RevenuePoint, unit: ChartUnit) => (unit === "week" ? (p.from === p.to ? String(day(p.from)) : `${day(p.from)}–${day(p.to)}`) : monthFormat.format(asDate(p.key)));
/** Full name for tooltips and screen readers: "5 Oct – 11 Oct", or "October 2026". */
const barName = (p: RevenuePoint, unit: ChartUnit) => (unit === "week" ? `${dayMonthFormat.format(asDate(p.from))} – ${dayMonthFormat.format(asDate(p.to))}` : monthYearFormat.format(asDate(p.key)));

function CardHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className={cardTitle}>{title}</h2>
      {aside}
    </div>
  );
}

/** "+2.5% vs ₱482K", or percentage points for rates; green or red by whether the move is good news. */
function Change({ k }: { k: OverviewKpi }) {
  if (k.value === null) return <span className="text-xs text-[#5E6B7E]">Not enough data</span>;
  if (k.previous === null) return <span className="text-xs text-[#5E6B7E]">No comparison data</span>;
  const diff = k.value - k.previous;
  const was = k.format === "peso" ? compactPeso(k.previous) : formatValue(k.format, k.previous);
  if (diff === 0) return <span className="text-xs font-semibold text-[#5E6B7E]">No change vs {was}</span>;
  const good = k.better === "up" ? diff > 0 : diff < 0;
  const amount = k.format === "percent" ? `${diff > 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)} pts` : k.previous ? `${diff > 0 ? "+" : "−"}${Math.abs((diff / k.previous) * 100).toFixed(1)}%` : "New";
  return (
    <span className={cn("text-xs font-semibold", good ? "text-[#1F7A4D]" : "text-[#A1301F]")}>
      {amount} <span className="font-normal text-[#5E6B7E]">vs {was}</span>
      <span className="sr-only">{good ? " (better)" : " (worse)"}</span>
    </span>
  );
}

function KpiCard({ k }: { k: OverviewKpi }) {
  const Icon = KPI_ICONS[k.key];
  const valueClass = "text-[24px] leading-tight font-normal text-[#0E2A47] tabular-nums";
  const value = k.value === null ? <span className={valueClass}>—</span> : <CountUp value={k.value} kind={k.format} className={valueClass} />;
  return (
    <div className="report-card relative flex min-w-0 flex-col gap-1 rounded-[20px] bg-gradient-to-b from-white to-[#FAFCFF] px-3.5 py-3 sm:px-4 sm:py-3.5 print:py-2.5 shadow-[0_1px_2px_rgba(14,42,71,0.04)]">
      <div className="flex items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#EDF3FC] text-[#1D5296] max-sm:hidden">
          <Icon className="size-3.5" aria-hidden />
        </span>
        <span className="min-w-0 grow text-xs font-semibold text-[#5E6B7E] max-sm:line-clamp-2 sm:truncate">{k.label}</span>
        <InfoTip label={`About ${k.label}`} fitParent>
          {k.definition}
        </InfoTip>
      </div>
      {k.href ? (
        <Link href={k.href} className="self-start rounded-md outline-none hover:text-[#1D5296] focus-visible:ring-2 focus-visible:ring-[#1D5296]/40" aria-label={`${k.label}: open details`}>
          {value}
        </Link>
      ) : (
        value
      )}
      <span key={`${k.value}-${k.previous}`} className="report-fade">
        <Change k={k} />
      </span>
    </div>
  );
}

const BAR_COLOR = "#2D63AA";
const CURRENT_COLOR = "#F39A1E";
const PLOT = 230;
const CAP_SPACE = 22;
/** Bars rise one after another, this far apart. */
const STAGGER_MS = 45;
/** Bar values are printed above bars only while they still fit. */
const MAX_LABELLED_BUCKETS = 14;

/** One bar per month, billed amount on top; the month containing today (or else the latest) is orange. */
function RevenueChart({ report: r }: { report: OverviewReport }) {
  const max = Math.max(1, ...r.revenue.map((p) => p.billed));
  const labelled = r.revenue.length <= MAX_LABELLED_BUCKETS;
  const today = clinicToday();
  const todayIndex = r.revenue.findIndex((p) => today >= p.from && today <= p.to);
  const current = todayIndex >= 0 ? todayIndex : r.revenue.length - 1;
  const bars = r.revenue.length;
  const unit = r.chartUnit;
  const billed = r.revenue.reduce((s, p) => s + p.billed, 0);
  const collected = r.revenue.reduce((s, p) => s + p.collected, 0);
  const outstanding = r.revenue.reduce((s, p) => s + p.outstanding, 0);
  return (
    <section aria-labelledby="rev-title" className={cn(card, "h-full")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id="rev-title" className={cardTitle}>
            Revenue
          </h2>
          <InfoTip label="About revenue" align="left">
            Each bar is the amount billed on invoices issued in that {unit}, VAT included; the current {unit} is orange. Hover a bar for collected, outstanding and comparison figures; click it to open that month&apos;s sales report. No revenue target is set up.
          </InfoTip>
        </div>
        <span className="text-xs text-[#5E6B7E]">
          ₱ billed · {bars} {unit}
          {bars === 1 ? "" : "s"}
        </span>
      </div>
      <p className="-mt-2 text-xs text-[#5E6B7E] tabular-nums">
        {compactPeso(billed)} billed · {compactPeso(collected)} collected · {compactPeso(outstanding)} outstanding
      </p>
      <div className="mt-auto overflow-x-auto">
        <ol aria-label="Revenue by period" className="flex items-end gap-2 border-b border-[#E3E7ED]" style={{ height: PLOT, minWidth: r.revenue.length * 30 }}>
          {r.revenue.map((p, i) => {
            const label = barName(p, r.chartUnit);
            const height = p.billed ? Math.max(4, (p.billed / max) * (PLOT - CAP_SPACE)) : 0;
            return (
              <li key={p.key} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                <Link
                  href={reportsHref({}, { tab: "sales", month: p.from.slice(0, 7) })}
                  aria-label={`${label}: billed ${peso(p.billed)}, collected ${peso(p.collected)}, outstanding ${peso(p.outstanding)}, comparison ${peso(p.previousBilled)}. Open that month's sales report.`}
                  className="absolute inset-0 z-10 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#1D5296]"
                />
                {labelled ? <span key={p.billed} className={cn("report-fade mb-1 text-[11px] font-medium tabular-nums", p.billed ? "text-[#0E2A47]" : "text-[#A9B6C6]")}>{compactPeso(p.billed)}</span> : null}
                <span className="report-rise w-[64%] max-w-[80px] min-w-[6px] rounded-t-[10px]" style={{ height, background: i === current ? CURRENT_COLOR : BAR_COLOR, animationDelay: `${i * STAGGER_MS}ms` }} aria-hidden />
                <span
                  role="tooltip"
                  className="pointer-events-none invisible absolute bottom-full left-1/2 z-20 mb-1 -translate-x-1/2 rounded-lg bg-[#0E2A47] px-2.5 py-1.5 text-[11px] whitespace-nowrap text-white opacity-0 shadow-lg group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
                >
                  <strong className="block">{label}</strong>
                  Billed {peso(p.billed)} · Collected {peso(p.collected)}
                  <br />
                  Outstanding {peso(p.outstanding)} · Comparison {peso(p.previousBilled)}
                </span>
              </li>
            );
          })}
        </ol>
        <div className="flex gap-2 pt-2" style={{ minWidth: r.revenue.length * 30 }} aria-hidden>
          {r.revenue.map((p) => (
            <span key={p.key} className="flex-1 truncate text-center text-[11px] font-medium text-[#5E6B7E]">
              {barLabel(p, r.chartUnit)}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

const miaValue = (m: MiaMetric) => {
  if (m.value === null) return "—";
  if (m.format === "minutes") return `${m.value.toLocaleString("en-PH", { maximumFractionDigits: 1 })} min`;
  if (m.format === "hours") return `${m.value.toLocaleString("en-PH", { maximumFractionDigits: 1 })} hrs`;
  return count(m.value);
};

function MiaCard({ mia }: { mia: OverviewReport["mia"] }) {
  return (
    <section aria-labelledby="mia-title" className="flex h-full min-w-0 break-inside-avoid flex-col gap-3 rounded-[24px] bg-gradient-to-br from-[#123559] to-[#0B2340] p-5 text-white shadow-[0_8px_24px_rgba(14,42,71,0.25)]">
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-full bg-[#F39A1E] font-semibold text-[#0E2A47]" aria-hidden>
          M
        </span>
        <h2 id="mia-title" className="grow text-[15px] font-semibold">
          Mia&apos;s impact
        </h2>
        <InfoTip label="About Mia's figures" tone="dark">
          {mia.assumption} Not tracked yet: {mia.unavailable.join("; ")}.
        </InfoTip>
      </div>
      <div className="grid flex-1 grid-cols-2 gap-2.5">
        {mia.metrics.map((m) => (
          <div key={m.label} className="flex flex-col justify-center gap-0.5 rounded-[16px] bg-[#1D4A78]/80 px-3 py-2.5">
            <span key={String(m.value)} className="report-fade text-[20px] leading-tight tabular-nums">
              {miaValue(m)}
            </span>
            <span className="text-[11px] leading-snug text-[#B8C9DE]">
              {m.label}
              {m.kind === "estimate" ? <span className="ml-1 rounded-full bg-[#F39A1E]/25 px-1.5 py-px text-[9px] font-semibold tracking-wide text-[#FBC77A] uppercase">Est.</span> : null}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Meter({ value, color = "#2D63AA" }: { value: number; color?: string }) {
  return (
    <div className="h-2 rounded-full bg-[#EDF1F6]" aria-hidden>
      <div className="report-grow h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} />
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-[#F5F8FC] px-4 py-4 text-center text-[13px] text-[#5E6B7E]">{children}</p>;
}

function SourcesCard({ rows }: { rows: OverviewReport["sources"] }) {
  const max = Math.max(1, ...rows.map((s) => s.patients));
  return (
    <section aria-labelledby="src-title" className={card}>
      <CardHeader
        title="New patients by source"
        aside={
          <InfoTip label="About sources">
            From the lead each new patient came in on.{BILLING_ENABLED ? " Revenue is from their invoices in the period; the win rate" : " The win rate"} is leads won ÷ leads received from that source.
          </InfoTip>
        }
      />
      {rows.length ? (
        <ul className="flex flex-col gap-2.5">
          {rows.map((s) => (
            <li key={s.label} className="flex flex-col gap-1" title={`${s.label}: ${count(s.patients)} patients, ${percent(s.share)}${BILLING_ENABLED ? `, ${peso(s.revenue)} revenue` : ""}${s.conversion === null ? "" : `, ${percent(s.conversion)} of leads won`}`}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-[#0E2A47]">{s.label}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="text-[#5E6B7E]">
                    {s.revenue ? `${compactPeso(s.revenue)} · ` : ""}
                    {percent(s.share)} ·{" "}
                  </span>
                  <span className="font-semibold text-[#0E2A47]">{count(s.patients)}</span>
                </span>
              </div>
              <Meter value={(s.patients / max) * 100} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No new patients in this period.</Empty>
      )}
    </section>
  );
}

function ChannelsCard({ rows }: { rows: OverviewReport["channels"] }) {
  const colorOf = (source: string, i: number) => CHANNEL_COLORS[source] ?? DENTIST_COLORS[i % DENTIST_COLORS.length];
  return (
    <section aria-labelledby="ch-title" className={card}>
      <CardHeader
        title="Who booked the appointments"
        aside={<InfoTip label="About booking channels">Appointments in the period by who booked them, cancelled ones left out. Mia chat and call bookings aren&apos;t tagged separately yet, so they count under the channel staff recorded.</InfoTip>}
      />
      {rows.length ? (
        <>
          <div className="flex h-4 gap-[3px] overflow-hidden rounded-full" aria-hidden>
            {rows.map((c, i) => (
              <div key={c.source} className="report-grow first:rounded-l-full last:rounded-r-full" style={{ width: `${c.share}%`, background: colorOf(c.source, i) }} />
            ))}
          </div>
          <ul className="flex flex-col gap-2">
            {rows.map((c, i) => (
              <li key={c.source} className="flex items-center gap-2.5 text-[13px]">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: colorOf(c.source, i) }} aria-hidden />
                <span className="grow text-[#0E2A47]">{SOURCE_LABELS[c.source as BookingSource] ?? c.source}</span>
                <span className="text-xs text-[#5E6B7E] tabular-nums">
                  {count(c.appointments)} · {count(c.completed)} done
                </span>
                <span className="w-11 text-right font-semibold text-[#0E2A47] tabular-nums">{percent(c.share)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty>No appointments in this period.</Empty>
      )}
    </section>
  );
}

const FLAGS: Partial<Record<NonNullable<UtilisationRow["level"]>, { text: string; tone: string }>> = {
  low: { text: "Under-used", tone: "bg-[#FFF4DE] text-[#6B4400]" },
  high: { text: "Very busy", tone: "bg-[#FDECEA] text-[#8A1C12]" },
};

function UtilList({ rows, colored }: { rows: UtilisationRow[]; colored: boolean }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((u, i) => {
        const flag = u.level ? FLAGS[u.level] : undefined;
        return (
          <li key={u.id} className="flex flex-col gap-1" title={`${u.bookedHours} h booked · ${u.occupiedHours} h completed · ${u.availableHours} h open`}>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="min-w-0 truncate font-semibold text-[#0E2A47]">
                {u.name}
                {u.detail ? <span className="font-normal text-[#5E6B7E]"> · {u.detail}</span> : null}
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {flag ? <span className={cn("rounded-full px-1.5 py-px text-[10px] font-semibold", flag.tone)}>{flag.text}</span> : null}
                <span className="font-semibold text-[#0E2A47] tabular-nums">{u.utilisation === null ? "—" : percent(u.utilisation)}</span>
              </span>
            </div>
            <Meter value={u.utilisation ?? 0} color={colored ? DENTIST_COLORS[i % DENTIST_COLORS.length] : undefined} />
            <span className="sr-only">
              {u.bookedHours} hours booked, {u.occupiedHours} completed, {u.availableHours} open
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function UtilisationCard({ dentists, chairs }: { dentists: UtilisationRow[]; chairs: UtilisationRow[] | null }) {
  return (
    <section aria-labelledby="util-title" className={card}>
      <CardHeader
        title="Chair utilization"
        aside={<InfoTip label="About utilisation">Booked hours ÷ the clinic&apos;s opening hours in the period. Hover a row for booked, completed and open hours. Under 40% is flagged under-used, over 85% very busy.</InfoTip>}
      />
      <CardTabs
        label="utilisation"
        tabs={[
          { id: "dentists", title: "Dentists", content: dentists.length ? <UtilList rows={dentists} colored /> : <Empty>No active dentists.</Empty> },
          { id: "chairs", title: "Chairs", content: chairs ? <UtilList rows={chairs} colored={false} /> : <Empty>No chairs are set up yet.</Empty> },
        ]}
      />
    </section>
  );
}

/** The Overview, laid out like the reference: 4 × 2 KPIs, revenue beside Mia, then three operational cards. */
export function OverviewReportView({ report: r }: { report: OverviewReport }) {
  return (
    <div className="flex flex-col gap-4">
      <div
        className={cn(
          "grid grid-cols-2 gap-3 sm:gap-4",
          BILLING_ENABLED ? "xl:grid-cols-4 print:grid-cols-4!" : "[&>*:last-child:nth-child(odd)]:col-span-2 xl:grid-cols-5 xl:[&>*:last-child:nth-child(odd)]:col-span-1 print:grid-cols-5!",
        )}
      >
        {r.kpis.map((k) => (
          <KpiCard key={k.key} k={k} />
        ))}
      </div>
      <div className={cn("grid items-stretch gap-4", BILLING_ENABLED && "xl:grid-cols-[minmax(0,1fr)_minmax(300px,24%)] print:grid-cols-[minmax(0,1fr)_minmax(280px,27%)]!")}>
        {BILLING_ENABLED ? <RevenueChart report={r} /> : null}
        <MiaCard mia={r.mia} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-3!">
        <SourcesCard rows={r.sources} />
        <ChannelsCard rows={r.channels} />
        <UtilisationCard dentists={r.dentists} chairs={r.chairs} />
      </div>
    </div>
  );
}
