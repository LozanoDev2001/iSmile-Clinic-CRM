import Link from "next/link";
import { ArrowUpRight, CalendarDays, Clock3, Coins, FileWarning, Filter, Phone } from "lucide-react";
import { clinicInstant, clinicMinutesOf } from "@/config/clinic";
import { SOURCE_LABELS, STATUS_META, formatMinutes } from "@/features/appointments/calendar-state";
import { cn } from "@/lib/utils";
import type { CalendarAppointment } from "@backend/features/appointments/appointments.types";
import type { FrontDeskWeek } from "@backend/features/dashboard/dashboard.types";
import type { LeadCard } from "@backend/features/leads/leads.types";
import { compactPeso } from "../format";

const ACTIVE_STATUSES = ["booked", "confirmed", "checked_in", "in_progress"];
const SOURCE_NAMES = new Map<string, string>(Object.entries(SOURCE_LABELS));

function initials(name: string) {
  return name
    .replace(/^Dr\.?\s*/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
}

function Tile({ icon: Icon, label, value, note }: { icon: typeof Clock3; label: string; value: string; note: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-[20px] border border-white/15 bg-white/8 p-3">
      <span className="flex items-center gap-1.5 text-[12px] text-white/85">
        <Icon className="size-3.5 text-[#F9BC5E]" aria-hidden />
        {label}
      </span>
      <span className="self-end text-[28px] leading-none font-light tabular-nums">{value}</span>
      <span className="self-end truncate text-[11px] text-white/70">{note}</span>
    </div>
  );
}

interface FrontDeskRailProps {
  week: FrontDeskWeek;
  money: { collectedThisMonth: number; unpaidBalance: number; unpaidCount: number } | null;
  today: CalendarAppointment[] | null;
  /** Open leads with a call due today or earlier. */
  callBacks: LeadCard[];
  isoDate: string;
  month: string;
}

/** Front desk column joined to the side menu: this week's numbers and today's worklist. The caller supplies the blue background. */
export function FrontDeskRail({ week, money, today, callBacks, isoDate, month }: FrontDeskRailProps) {
  const list = (today ?? []).filter((a) => a.status !== "cancelled").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const nextId = list.find((a) => ACTIVE_STATUSES.includes(a.status))?.id;
  const startOfToday = clinicInstant(isoDate);
  const calls = callBacks.filter((l) => l.nextActionAt).sort((a, b) => (a.nextActionAt?.getTime() ?? 0) - (b.nextActionAt?.getTime() ?? 0));
  const leadChange = week.newLeads !== null && week.newLeadsLastWeek !== null ? week.newLeads - week.newLeadsLastWeek : null;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3.5 text-white [scrollbar-width:thin]">
      <div className="grid grid-cols-2 gap-2.5">
        {week.appointments !== null ? <Tile icon={CalendarDays} label="This week" value={String(week.appointments)} note="appointments" /> : null}
        {week.newLeads !== null ? (
          <Tile icon={Filter} label="New leads" value={String(week.newLeads)} note={leadChange === null ? "this week" : `${leadChange >= 0 ? "+" : "−"}${Math.abs(leadChange)} vs last week`} />
        ) : null}
        {money ? <Tile icon={Coins} label="Collected" value={compactPeso(money.collectedThisMonth)} note={month} /> : null}
        {money ? <Tile icon={FileWarning} label="Unpaid" value={compactPeso(money.unpaidBalance)} note={`${money.unpaidCount} ${money.unpaidCount === 1 ? "invoice" : "invoices"}`} /> : null}
      </div>

      {today || calls.length ? (
        <section aria-label="Today's worklist" className="flex min-h-0 flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[17px] font-medium">Today&apos;s worklist</h2>
            <Link href={`/calendar?date=${isoDate}`} className="text-xs text-white/85 underline underline-offset-2 hover:text-white">
              Calendar
            </Link>
          </div>
          {list.length || calls.length ? (
            <ul className="flex flex-col gap-2.5">
              {list.map((a) => {
                const next = a.id === nextId;
                const done = a.status === "completed";
                return (
                  <li key={a.id}>
                    <Link
                      href={`/calendar?date=${isoDate}&appt=${a.id}`}
                      className={cn("flex flex-col gap-3 rounded-[22px] p-3.5", next ? "fill-orange text-[#0E2A47]" : "border border-white/15 bg-white/8 hover:bg-white/14")}
                    >
                      <span className="flex items-center gap-3">
                        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/90 text-sm font-medium text-[#0E2A47]">{initials(a.patient.name)}</span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[15px]">{a.patient.name}</span>
                          <span className={cn("truncate text-xs", next ? "text-[#0E2A47]/75" : "text-white/70")}>
                            {a.service?.name ?? "Service not set"}
                            {a.dentist ? ` · ${a.dentist.name}` : ""}
                          </span>
                        </span>
                        <ArrowUpRight className="size-4 shrink-0 self-start opacity-80" aria-hidden />
                      </span>
                      <span className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px]", next ? "border-[#0E2A47]/25" : "border-white/20")}>
                        <Clock3 className="size-4 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">
                          {formatMinutes(clinicMinutesOf(a.startsAt))} · {a.bookingSource ? (SOURCE_NAMES.get(a.bookingSource) ?? a.bookingSource) : "Front desk"}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-medium",
                            done ? "bg-[#D7F2E5] text-[#0B3D26]" : next ? "bg-white text-[#0E2A47]" : "bg-[#DCEAFB] text-[#1D5296]",
                          )}
                        >
                          {done ? "Done" : next ? "Next" : STATUS_META[a.status].label}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
              {calls.map((l) => {
                const overdue = !!l.nextActionAt && l.nextActionAt < startOfToday;
                return (
                  <li key={l.id}>
                    <Link href={`/leads?lead=${l.id}`} className="flex flex-col gap-3 rounded-[22px] border border-white/15 bg-white/8 p-3.5 hover:bg-white/14">
                      <span className="flex items-center gap-3">
                        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/90 text-sm font-medium text-[#0E2A47]">{initials(l.name)}</span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[15px]">{l.name}</span>
                          <span className="truncate text-xs text-white/70">Call back{l.interest ? ` · ${l.interest.name}` : ""}</span>
                        </span>
                        <ArrowUpRight className="size-4 shrink-0 self-start opacity-80" aria-hidden />
                      </span>
                      <span className="flex items-center gap-2 rounded-full border border-white/20 px-3 py-1.5 text-[13px]">
                        <Phone className="size-4 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">
                          {overdue ? "From an earlier day" : formatMinutes(clinicMinutesOf(l.nextActionAt ?? startOfToday))} · {l.source?.name ?? "Lead"}
                        </span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", overdue ? "bg-[#FBD9D4] text-[#A1301F]" : "bg-[#FDE3BD] text-[#7A4300]")}>{overdue ? "Overdue" : "Call"}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-[20px] border border-white/15 bg-white/8 p-3.5 text-[13px] text-white/80">Nothing booked for today.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
