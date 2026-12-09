import { Suspense, type ReactNode } from "react";
import { BILLING_ENABLED } from "@backend/config/features";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, CheckCheck, FileText, ChevronLeft, ChevronRight, LineChart, Stethoscope } from "lucide-react";
import { Pill } from "@/components/shared/pill";
import { clinicDateOf, clinicMinutesOf } from "@/config/clinic";
import { FILTER_STATUSES, SOURCE_LABELS, STATUS_META, VIEWS, formatMinutes, parseCalendarState, shiftDate, viewRange, weekStart, type CalendarState, type CalendarView } from "@/features/appointments/calendar-state";
import { MonthGrid, WeekList } from "@/features/appointments/components/calendar-views";
import { CountUp } from "@/features/reports/components/count-up";
import { cn } from "@/lib/utils";
import type { CalendarAppointment } from "@backend/features/appointments/appointments.types";
import { getDentistBookings, getDentistBusyDays, getDentistMonths, getDentistSchedule, getDentistToday } from "@backend/features/dashboard/dashboard.service";
import type { DentistSchedule, NewBooking } from "@backend/features/dashboard/dashboard.types";
import { can, type AuthUser } from "@backend/lib/authorization";
import { COMPACT_BLOCK_PX, chairMinutes, todaySubline, doneCount, gridRange, minutesBetween, singleChair, slotPreview, toDateTotal, toUpcoming, upcomingPatients, utilisation } from "../dentist-selectors";
import { dayWord, fullPeso, durationLabel, hhmm, longDate, percentChange, shortDate } from "../format";
import { Panel, StatCard, TextLink } from "./dashboard-widgets";
import { DentistProductionChart } from "./dentist-production-chart";
import { NowLine, UpNext } from "./live";
import { MiniCalendar } from "./mini-calendar";
import { VisitHero } from "./visit-hero";
import { WidgetBoundary, WidgetSkeleton } from "./widget-state";

const HOUR = 60;
const HOUR_HEIGHT = 62;
const SLOTS_SHOWN = 8;
const THREE_LINE_PX = 60;
const emptyNote = "rounded-2xl bg-[#F4F6FA] px-3.5 py-4 text-[13px] text-[#5E6B7E]";
const SOURCE_NAMES = new Map<string, string>(Object.entries(SOURCE_LABELS));
/** Legend order matches the design: furthest along first. */
const LEGEND = [...FILTER_STATUSES].reverse();

const sourceName = (source: string | null) => (source ? (SOURCE_NAMES.get(source) ?? source) : null);
const timeOf = (at: Date) => formatMinutes(clinicMinutesOf(at));

function scheduleHref(view: CalendarView, date: string) {
  const params = new URLSearchParams({ sview: view, sdate: date });
  return `/dashboard?${params.toString()}#schedule`;
}

/** Suspense plus an error boundary, so each widget loads and fails on its own. */
function Widget({ title, skeleton, children }: { title: string; skeleton: ReactNode; children: ReactNode }) {
  return (
    <WidgetBoundary title={title}>
      <Suspense fallback={skeleton}>{children}</Suspense>
    </WidgetBoundary>
  );
}

async function KpiCards({ user, month }: { user: AuthUser; month: string }) {
  const [today, months] = await Promise.all([getDentistToday(user), getDentistMonths(user)]);
  const revenue = toDateTotal(months.thisMonth.revenue, months.dayOfMonth);
  const lastRevenue = toDateTotal(months.lastMonth.revenue, months.dayOfMonth);
  const visits = toDateTotal(months.thisMonth.visits, months.dayOfMonth);
  const lastVisits = toDateTotal(months.lastMonth.visits, months.dayOfMonth);
  const whose = months.ownOnly ? "Your" : "Clinic";
  const vs = (now: number, before: number) => {
    const change = percentChange(now, before);
    return change ? <Pill tone={now >= before ? "green" : "red"}>{change}</Pill> : null;
  };
  return (
    <div className="report-stagger grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] max-sm:[&>:last-child:nth-child(odd)]:col-span-2 gap-3 max-[720px]:gap-2.5">
      <StatCard href={`/calendar?date=${today.date}`} icon={CalendarDays} chipClass="bg-[#DCEAFB] text-[#1D5296]" label="Appointments today" value={<CountUp value={today.today.length} kind="count" />} badge={<Pill tone="muted">{doneCount(today.today)} done</Pill>} />
      <StatCard href="/calendar?view=week" icon={CheckCheck} chipClass="bg-[#FDE3BD] text-[#A55A00]" label="Booked this week" value={<CountUp value={today.week.booked} kind="count" />} badge={null} />
      {months.showsRevenue ? (
        <StatCard href="#production" icon={LineChart} chipClass="bg-[#D7F2E5] text-[#2E8A57]" label={`${month} production`} value={<CountUp value={revenue} kind="compact-peso" />} badge={vs(revenue, lastRevenue)} />
      ) : null}
      <StatCard href="#production" icon={Stethoscope} chipClass="bg-[#FBD9D4] text-[#A1301F]" label={`${whose} visits · ${month}`} value={<CountUp value={visits} kind="count" />} badge={vs(visits, lastVisits)} />
    </div>
  );
}

const kpiSkeleton = (
  <div aria-busy="true" aria-label="Loading figures" className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] max-sm:[&>:last-child:nth-child(odd)]:col-span-2 gap-3">
    {Array.from({ length: 4 }, (_, i) => (
      <span key={i} className="glass-card h-[134px] animate-pulse rounded-[22px]" />
    ))}
  </div>
);

function BookingRow({ booking: b, today }: { booking: NewBooking; today: string }) {
  const via = [b.bookedBy ? `Booked by ${b.bookedBy}` : "Booked", sourceName(b.bookingSource)].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={`/calendar?date=${clinicDateOf(b.startsAt)}&appt=${b.id}`} className="flex gap-2.5 rounded-xl bg-[#F4F6FA] px-3.5 py-2.5 hover:bg-[#EEF1F5] focus-visible:outline-2 focus-visible:outline-[#1D5296]">
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#E5484D]" aria-hidden />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">
            {b.patientName}
            {b.serviceName ? ` · ${b.serviceName}` : ""}
          </span>
          <span className="text-xs text-[#46566B]">
            {shortDate(clinicDateOf(b.startsAt))} · {timeOf(b.startsAt)} · {hhmm(minutesBetween(b.startsAt, b.endsAt))}
          </span>
          <span className="text-[11px] text-[#5E6B7E]">
            {via} · {dayWord(clinicDateOf(b.bookedAt), today)} {timeOf(b.bookedAt)}
          </span>
        </span>
      </Link>
    </li>
  );
}

async function NewBookings({ user, today }: { user: AuthUser; today: string }) {
  const bookings = await getDentistBookings(user);
  return (
    <Panel title="New bookings for you" action={bookings.length ? <span className="rounded-full bg-[#E5484D] px-2.5 py-0.5 text-[11px] font-medium text-white">{bookings.length} new</span> : null}>
      {bookings.length ? (
        <ul className="flex flex-col gap-2">
          {bookings.map((b) => (
            <BookingRow key={b.id} booking={b} today={today} />
          ))}
        </ul>
      ) : (
        <p className={emptyNote}>No new bookings in the last two days.</p>
      )}
    </Panel>
  );
}

async function Production({ user }: { user: AuthUser }) {
  const months = await getDentistMonths(user);
  return (
    <div id="production" className="flex scroll-mt-4 flex-col *:flex-1">
      <DentistProductionChart thisMonth={months.thisMonth} lastMonth={months.lastMonth} today={months.dayOfMonth} showsRevenue={months.showsRevenue} />
    </div>
  );
}

async function AppointmentsCalendar({ user, today, selected }: { user: AuthUser; today: string; selected: string }) {
  const busyDays = await getDentistBusyDays(user);
  return (
    <Panel title="Appointments" action={<TextLink href="/calendar">Calendar</TextLink>}>
      <MiniCalendar today={today} markedDays={busyDays} dayHref="/dashboard?sview=day&sdate=" selectedDate={selected} />
    </Panel>
  );
}

async function InChair({ user }: { user: AuthUser }) {
  const { inChair, today, nextLater, date, nowMinutes } = await getDentistToday(user);
  const a = inChair?.appointment;
  const lastVisit = inChair?.lastVisit;
  return (
    // A live, minute-by-minute card: the PDF lists the same visits under the schedule instead.
    <section aria-label="In the chair now" className="glass-card relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-[22px] px-5 py-[18px] max-[720px]:rounded-[20px] max-[720px]:p-4 print:hidden">
      {a ? (
        <VisitHero
          kicker={a.status === "checked_in" ? "Arrived and waiting" : "In the chair now"}
          name={a.patient.name}
          service={a.service?.name ?? null}
          about={`${lastVisit ? `Last visit ${shortDate(clinicDateOf(lastVisit.at))}${lastVisit.service ? `: ${lastVisit.service}` : ""}.` : "First visit on record."}${a.patient.payerName ? ` Payer: ${a.patient.payerName}.` : ""}`}
          when={`${shortDate(date)}, ${timeOf(a.startsAt)}`}
          minutes={minutesBetween(a.startsAt, a.endsAt)}
          href={`/calendar?date=${date}&appt=${a.id}`}
          cta="Open visit"
          recordHref={`/patients/${a.patient.id}`}
        />
      ) : (
        <UpNext upcoming={upcomingPatients(today)} later={nextLater && { ...toUpcoming(nextLater), date: clinicDateOf(nextLater.startsAt) }} today={date} initialMinutes={nowMinutes} />
      )}
    </section>
  );
}

function Block({ a, first, href }: { a: CalendarAppointment; first: number; href: string }) {
  const start = clinicMinutesOf(a.startsAt);
  const length = minutesBetween(a.startsAt, a.endsAt);
  const height = Math.max(24, (length / HOUR) * HOUR_HEIGHT - 3);
  const meta = STATUS_META[a.status];
  const service = a.service?.name ?? "Service not set";
  const summary = `${formatMinutes(start)} · ${a.patient.name} · ${service}`;
  const details = [meta.label, `${length} min`, sourceName(a.bookingSource)].filter(Boolean).join(" · ");
  const compact = height < COMPACT_BLOCK_PX;
  return (
    <Link
      href={href}
      title={`${summary} · ${details}`}
      className={cn(
        "absolute right-1 left-16 z-10 flex flex-col gap-0.5 overflow-hidden rounded-xl border border-l-4 px-3 text-xs shadow-[0_1px_2px_rgba(16,48,90,0.06)] transition-shadow hover:shadow-[0_6px_16px_rgba(16,48,90,0.12)] focus-visible:outline-2 focus-visible:outline-[#1D5296]",
        meta.card,
        compact ? "justify-center" : "py-2",
      )}
      style={{ top: ((start - first) / HOUR) * HOUR_HEIGHT + 1.5, height }}
    >
      {compact ? (
        <span className="truncate">
          <span className="font-semibold">{a.patient.name}</span> · {service}
        </span>
      ) : (
        <>
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[13px] font-semibold">{a.patient.name}</span>
            <span className="shrink-0 tabular-nums opacity-80">
              {formatMinutes(start)} – {formatMinutes(clinicMinutesOf(a.endsAt))}
            </span>
          </span>
          <span className="truncate">{service}</span>
          {height >= THREE_LINE_PX ? <span className="truncate opacity-75">{details}</span> : null}
        </>
      )}
    </Link>
  );
}

function DayTimeline({ schedule, list }: { schedule: DentistSchedule; list: CalendarAppointment[] }) {
  const range = gridRange(schedule.hours, list);
  if (!range) return <p className={emptyNote}>The clinic is closed on this day and nothing is booked.</p>;
  const hours = (range.last - range.first) / HOUR;
  return (
    <div className="relative" style={{ height: hours * HOUR_HEIGHT }}>
      {Array.from({ length: hours + 1 }, (_, i) => (
        <div key={i} className="absolute inset-x-0" style={{ top: i * HOUR_HEIGHT }} aria-hidden>
          <div className="flex items-start gap-2">
            <span className="w-12 -translate-y-1/2 text-right text-[11px] font-medium text-[#64748B] tabular-nums">{formatMinutes(range.first + i * HOUR)}</span>
            <span className="h-px flex-1 bg-[#E3E8EF]" />
          </div>
          {i < hours ? <span className="absolute right-0 left-14 border-t border-dashed border-[#EEF1F5]" style={{ top: HOUR_HEIGHT / 2 }} /> : null}
        </div>
      ))}
      {list.length ? null : (
        <p className="absolute top-[88px] right-0 left-14 text-center text-[13px] text-[#5E6B7E]">
          Nothing booked on this day{schedule.openSlots.length ? ` · ${schedule.openSlots.length} open slots` : ""}.
        </p>
      )}
      {list.map((a) => (
        <Block key={a.id} a={a} first={range.first} href={`/calendar?date=${schedule.date}&appt=${a.id}`} />
      ))}
      {schedule.isToday ? <NowLine first={range.first} last={range.last} hourHeight={HOUR_HEIGHT} initialMinutes={schedule.nowMinutes} /> : null}
    </div>
  );
}

/** Phones get a plain list instead of the time grid. */
function DayAgenda({ list, date }: { list: CalendarAppointment[]; date: string }) {
  if (!list.length) return <p className={emptyNote}>Nothing booked on this day.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {list.map((a) => (
        <li key={a.id}>
          <Link href={`/calendar?date=${date}&appt=${a.id}`} className={cn("flex flex-col gap-0.5 rounded-xl border border-l-4 px-3.5 py-2.5 text-xs", STATUS_META[a.status].card)}>
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[13px] font-semibold">{a.patient.name}</span>
              <span className="shrink-0 tabular-nums">{timeOf(a.startsAt)}</span>
            </span>
            <span className="truncate">{a.service?.name ?? "Service not set"}</span>
            <span className="opacity-75">
              {STATUS_META[a.status].label} · {minutesBetween(a.startsAt, a.endsAt)} min
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function DaySidePanel({ schedule, list, canBook }: { schedule: DentistSchedule; list: CalendarAppointment[]; canBook: boolean }) {
  const booked = chairMinutes(list);
  const rate = utilisation(booked, schedule.hours ? schedule.hours.close - schedule.hours.open : 0);
  const slots = slotPreview(schedule.openSlots, SLOTS_SHOWN);
  return (
    <div className="flex flex-[1_1_240px] flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E3E8EF] bg-white p-4">
        <h3 className="text-[13px] font-medium text-[#64748B]">Day summary</h3>
        <dl className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-[#64748B]">Chair time</dt>
            <dd className="text-xl font-semibold tabular-nums">{durationLabel(booked)}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-[#64748B]">Utilisation</dt>
            <dd className="text-xl font-semibold tabular-nums">{rate === null ? "—" : `${rate}%`}</dd>
          </div>
        </dl>
        {rate !== null ? (
          <span className="h-1.5 overflow-hidden rounded-full bg-[#EEF1F5]" aria-hidden>
            <span className="block h-full rounded-full bg-[#1D5296]" style={{ width: `${Math.min(rate, 100)}%` }} />
          </span>
        ) : null}
      </div>
      {schedule.ownOnly ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#F6D9A8] bg-[#FFF8EC] p-4 text-[#0E2A47]">
          <h3 className="text-[13px] font-medium">Open slots</h3>
          {slots.shown.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {slots.shown.map((m) => (
                <li key={m} className="rounded-lg bg-white px-2 py-1 text-xs tabular-nums ring-1 ring-[#F6D9A8]">
                  {formatMinutes(m)}
                </li>
              ))}
              {slots.more ? <li className="px-1 py-1 text-xs text-[#7A4A0B]">+{slots.more} more</li> : null}
            </ul>
          ) : (
            <p className="text-[13px]">No open time left on this day.</p>
          )}
          {canBook ? (
            <Link href={`/calendar?date=${schedule.date}&form=new`} className="text-xs font-medium text-[#A55A00] underline underline-offset-2">
              Book a patient in the clinic calendar
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const navButton = "grid size-9 place-items-center rounded-full border border-[#D5DCE5] bg-white hover:bg-[#F4F6FA] print:hidden";

async function Schedule({ user, state, today }: { user: AuthUser; state: CalendarState; today: string }) {
  const range = viewRange(state.view, state.date);
  const schedule = await getDentistSchedule(user, { date: state.date, ...range });
  const dayList = schedule.appointments.filter((a) => clinicDateOf(a.startsAt) === state.date);
  const chair = singleChair(dayList);
  const subline = [longDate(state.date), state.view === "day" && chair ? chair : null, state.view === "day" ? `${dayList.length} ${dayList.length === 1 ? "appointment" : "appointments"}` : null].filter(Boolean).join(" · ");
  return (
    <section id="schedule" aria-label="Schedule" className="glass-card flex min-w-0 scroll-mt-4 flex-col gap-4 rounded-[22px] px-6 py-5 max-[720px]:rounded-[20px] max-[720px]:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-lg font-semibold">Schedule</h2>
          <span className="text-sm text-[#46566B]">{subline}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div className="flex items-center gap-1.5">
            <Link href={scheduleHref(state.view, shiftDate(state.view, state.date, -1))} scroll={false} aria-label="Previous" className={navButton}>
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
            <Link href={scheduleHref(state.view, today)} scroll={false} className="inline-flex h-9 items-center rounded-full border border-[#D5DCE5] bg-white px-3.5 text-[13px] hover:bg-[#F4F6FA]">
              Today
            </Link>
            <Link href={scheduleHref(state.view, shiftDate(state.view, state.date, 1))} scroll={false} aria-label="Next" className={navButton}>
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
          <nav aria-label="Schedule view" className="flex rounded-full bg-[#F4F6FA] p-1 text-xs">
            {VIEWS.map((v) => (
              <Link
                key={v}
                href={scheduleHref(v, state.date)}
                scroll={false}
                aria-current={state.view === v ? "page" : undefined}
                className={cn("rounded-full px-3.5 py-1.5 capitalize", state.view === v ? "bg-[#14325F] text-white" : "text-[#46566B] hover:text-[#0E2A47]")}
              >
                {v}
              </Link>
            ))}
          </nav>
          <Link href={`/dashboard/reports/day-sheet?date=${state.date}`} className="btn-navy inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-white">
            <FileText className="size-[15px]" strokeWidth={2} aria-hidden />
            Day sheet PDF
          </Link>
        </div>
      </div>
      <ul aria-label="Status colours" className="flex flex-wrap gap-x-4 gap-y-1.5 border-b border-[#EEF1F5] pb-3 text-xs text-[#46566B]">
        {LEGEND.map((s) => (
          <li key={s} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-full ring-1 ring-black/10", STATUS_META[s].dot)} aria-hidden />
            {STATUS_META[s].label}
          </li>
        ))}
      </ul>
      {state.view === "day" ? (
        <div className="flex flex-wrap items-start gap-5">
          <div className="min-w-0 flex-[999_1_480px] pt-2">
            <div className="hidden lg:block">
              <DayTimeline schedule={schedule} list={dayList} />
            </div>
            <div className="lg:hidden">
              <DayAgenda list={dayList} date={state.date} />
            </div>
          </div>
          <DaySidePanel schedule={schedule} list={dayList} canBook={can(user, "appointments.create")} />
        </div>
      ) : state.view === "week" ? (
        <WeekList state={state} appointments={schedule.appointments} />
      ) : (
        <MonthGrid state={state} appointments={schedule.appointments} from={range.from} to={range.to} />
      )}
    </section>
  );
}

async function TodaySubline({ user }: { user: AuthUser }) {
  const { today } = await getDentistToday(user);
  return <> · {todaySubline(today)}</>;
}

/** The greeting's "5 patients in Chair 2 today, 2 done so far", loaded on its own. */
export function DentistGreetingLine({ user }: { user: AuthUser }) {
  return (
    <WidgetBoundary title="Today's list" inline>
      <Suspense fallback={null}>
        <TodaySubline user={user} />
      </Suspense>
    </WidgetBoundary>
  );
}

const REPORT_CARDS = [
  { key: "day-sheet", title: "Day sheet", description: "Your appointments for the selected day, with notes and sign-off lines.", tone: "bg-[#DCEAFB] text-[#1D5296]", money: false },
  { key: "weekly-schedule", title: "Weekly schedule", description: "Monday to Saturday, grouped by day, in landscape.", tone: "bg-[#FDE3BD] text-[#A55A00]", money: false },
  { key: "production", title: "Production and fee statement", description: "Revenue by treatment for the month, net of discounts.", tone: "bg-[#D7F2E5] text-[#2E8A57]", money: true },
  { key: "procedures", title: "Procedures log", description: "Every procedure and item billed, with invoice numbers.", tone: "bg-[#E6E0FA] text-[#5B3FB0]", money: true },
  { key: "follow-up", title: "Follow-up and recall list", description: "Visits in the next 30 days, plus recent patients with nothing booked.", tone: "bg-[#FBD9D4] text-[#A1301F]", money: false },
] as const;

const monthShort = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });

async function YourReports({ user, date }: { user: AuthUser; date: string }) {
  const [today, months] = await Promise.all([getDentistToday(user), getDentistMonths(user)]);
  const month = today.date.slice(0, 7);
  const monthName = monthShort.format(new Date(`${month}-01T00:00:00Z`));
  const visits = toDateTotal(months.thisMonth.visits, months.dayOfMonth);
  const meta: Record<(typeof REPORT_CARDS)[number]["key"], { href: string; footer: string }> = {
    "day-sheet": {
      href: `/dashboard/reports/day-sheet?date=${date}`,
      footer: date === today.date ? `${shortDate(date)} · ${today.today.length} ${today.today.length === 1 ? "appointment" : "appointments"}` : shortDate(date),
    },
    "weekly-schedule": { href: `/dashboard/reports/weekly-schedule?date=${date}`, footer: `Week of ${shortDate(weekStart(date))}` },
    production: { href: `/dashboard/reports/production?month=${month}`, footer: `${monthName} · ${fullPeso(toDateTotal(months.thisMonth.revenue, months.dayOfMonth))}` },
    procedures: { href: `/dashboard/reports/procedures?month=${month}`, footer: `${monthName} · ${visits} ${visits === 1 ? "visit" : "visits"}` },
    "follow-up": { href: "/dashboard/reports/follow-up", footer: "Next 30 days" },
  };
  const cards = REPORT_CARDS.filter((c) => !c.money || months.showsRevenue);
  return (
    <section aria-label="Your reports" className="flex flex-col gap-3 print:hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <h2 className="text-xl">Your reports</h2>
        <span className="text-xs text-[#5E6B7E]">Preview, then print or save as PDF{BILLING_ENABLED ? " · figures tie to Billing & Accounting" : ""}</span>
      </div>
      <ul className="report-stagger grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        {cards.map((c) => (
          <li key={c.key}>
            <Link
              href={meta[c.key].href}
              className="glass-card flex h-full flex-col gap-2 rounded-[22px] p-4 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-[#1D5296]"
            >
              <span className="flex items-start justify-between">
                <span className={cn("grid size-9 place-items-center rounded-xl", c.tone)} aria-hidden>
                  <FileText className="size-[18px]" strokeWidth={1.8} />
                </span>
                <ArrowUpRight className="size-4 text-[#46566B]" aria-hidden />
              </span>
              <span className="text-base leading-snug font-medium">{c.title}</span>
              <span className="text-xs leading-relaxed text-[#5E6B7E]">{c.description}</span>
              <span className="mt-auto pt-1 text-xs text-[#1D5296]">{meta[c.key].footer}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface DentistDashboardProps {
  user: AuthUser;
  isoDate: string;
  month: string;
  /** Raw `sview` / `sdate` from the URL. */
  schedule: { view?: string; date?: string };
}

/** A dashboard cell whose card fills it, so cards sharing a row end level; `className` places it in the grid or the phone stack. */
function Slot({ className, children }: { className: string; children: ReactNode }) {
  return <div className={cn("flex min-w-0 flex-col *:flex-1", className)}>{children}</div>;
}

/** The dentist's home in aligned rows (figures; schedule beside the chair, bookings and calendar; production), one stack below lg. */
export function DentistDashboard({ user, isoDate, month, schedule }: DentistDashboardProps) {
  const state = parseCalendarState({ view: schedule.view, date: schedule.date });
  return (
    <div className="flex flex-col gap-4 max-[720px]:gap-3">
      <div className="flex flex-col gap-4 max-[720px]:gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px] print:grid! print:grid-cols-[minmax(0,1fr)_300px]!">
        <Slot className="max-lg:order-2 lg:col-span-2 print:col-span-2">
          <Widget title="Today's figures" skeleton={kpiSkeleton}>
            <KpiCards user={user} month={month} />
          </Widget>
        </Slot>
        <Slot className="max-lg:order-4">
          <Widget title="Schedule" skeleton={<WidgetSkeleton title="Schedule" rows={8} />}>
            <Schedule user={user} state={state} today={isoDate} />
          </Widget>
        </Slot>
        <div className="contents lg:flex lg:flex-col lg:gap-4 print:flex! print:flex-col print:gap-4">
          <Slot className="max-lg:order-1">
            <Widget title="In the chair now" skeleton={<WidgetSkeleton title="In the chair now" rows={4} />}>
              <InChair user={user} />
            </Widget>
          </Slot>
          <Slot className="max-lg:order-5">
            <Widget title="New bookings for you" skeleton={<WidgetSkeleton title="New bookings for you" rows={2} />}>
              <NewBookings user={user} today={isoDate} />
            </Widget>
          </Slot>
          <Slot className="max-lg:order-6 lg:flex-1">
            <Widget title="Appointments" skeleton={<WidgetSkeleton title="Appointments" rows={5} />}>
              <AppointmentsCalendar user={user} today={isoDate} selected={state.date} />
            </Widget>
          </Slot>
        </div>
        <Slot className="max-lg:order-7 lg:col-span-2 print:col-span-2">
          <Widget title="Your production" skeleton={<WidgetSkeleton title="Your production" rows={4} />}>
            <Production user={user} />
          </Widget>
        </Slot>
      </div>

      <Widget title="Your reports" skeleton={<WidgetSkeleton title="Your reports" rows={2} />}>
        <YourReports user={user} date={state.date} />
      </Widget>
    </div>
  );
}
