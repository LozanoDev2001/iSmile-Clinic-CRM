import { CountUp } from "@/features/reports/components/count-up";
import Link from "next/link";
import { Coins, HandCoins, Hospital, MessageSquare, UserRound, Wallet } from "lucide-react";
import { Pill } from "@/components/shared/pill";
import { CLINIC_TIME_ZONE, clinicDateOf, clinicInstant, clinicMinutesOf } from "@/config/clinic";
import { SOURCE_LABELS, STATUS_META, formatMinutes } from "@/features/appointments/calendar-state";
import { formatOn, methodLabel } from "@/features/billing/format";
import { cn } from "@/lib/utils";
import { listAppointments } from "@backend/features/appointments/appointments.service";
import type { CalendarAppointment } from "@backend/features/appointments/appointments.types";
import { canBillingTab } from "@backend/features/billing/billing.access";
import { getBillingOverview } from "@backend/features/billing/billing.service";
import { daysSince, getBillingReport } from "@backend/features/billing/reports/billing-reports.service";
import { getTaxCalendar } from "@backend/features/billing/tax/tax.service";
import { getAcademy } from "@backend/features/academy/academy.service";
import { getCrwdforceConsole } from "@backend/features/crwdforce/crwdforce.service";
import type { CrwdforceConsole } from "@backend/features/crwdforce/crwdforce.types";
import { getBookingMix, getFrontDeskFollowUps, getFrontDeskMoney, getLeadTrend, seesClinicMoney } from "@backend/features/dashboard/dashboard.service";
import { getPatientStats } from "@backend/features/patients/patients.service";
import type { FrontDeskFollowUps, SourceCount } from "@backend/features/dashboard/dashboard.types";
import { can, type AuthUser } from "@backend/lib/authorization";
import { showsFrontDeskRail } from "../front-desk-access";
import { compactPeso, fullPeso, percentChange } from "../format";
import { AcademyCard } from "./academy-card";
import { ApprovalsPanel } from "./approvals-panel";
import { CornerLink, Panel, StatCard, TextLink } from "./dashboard-widgets";
import { DentistDashboard } from "./dentist-dashboard";
import { MiniCalendar } from "./mini-calendar";
import { LeadsChartPanel } from "./leads-chart-panel";
import { RevenueChartPanel } from "./revenue-chart-panel";

const FOLLOW_UP_LIMIT = 5;
const DEADLINES_SHOWN = 4;
const PERCENT = 100;
const DONUT_RADIUS = 52;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;
const DONUT_COLORS = ["#1D5296", "#F39A1E", "#2E9E63", "#8E6AD8", "#E5604F", "#9AA6B6"];

const statsGrid = "report-stagger grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3 max-[720px]:grid-cols-2 max-[720px]:gap-2.5";
const emptyNote = "rounded-2xl bg-[#F4F6F9] px-3.5 py-4 text-[13px] text-[#5E6B7E]";

const SOURCE_NAMES = new Map<string, string>(Object.entries(SOURCE_LABELS));
const sourceLabel = (source: string | null) => (source ? (SOURCE_NAMES.get(source) ?? source) : "Not recorded");
const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * PERCENT) : 0);

function vsPill(value: number, previous: number, unit: string) {
  const change = percentChange(value, previous);
  return change ? <Pill tone={value >= previous ? "green" : "red"}>{change} vs last month</Pill> : <Pill tone="muted">{unit}</Pill>;
}

/** Today's appointments in time order, linking to the calendar. */
function TodayList({ title, appointments, isoDate }: { title: string; appointments: CalendarAppointment[]; isoDate: string }) {
  const sorted = [...appointments].filter((a) => a.status !== "cancelled").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return (
    <Panel title={title} action={<TextLink href={`/calendar?date=${isoDate}`}>Open calendar</TextLink>} className="flex-[1_1_340px]">
      {sorted.length ? (
        <ul className="flex flex-col">
          {sorted.map((a) => (
            <li key={a.id}>
              <Link href={`/calendar?date=${isoDate}&appt=${a.id}`} className="flex items-center gap-3 rounded-[14px] px-1.5 py-2 hover:bg-[#F4F6F9]">
                <span className="w-[68px] shrink-0 text-sm tabular-nums">{formatMinutes(clinicMinutesOf(a.startsAt))}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm">{a.patient.name}</span>
                  <span className="truncate text-xs text-[#5E6B7E]">
                    {a.service?.name ?? "Service not set"}
                    {a.dentist ? ` · ${a.dentist.name}` : ""}
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-[#46566B]">
                  <span className={cn("size-2 rounded-full", STATUS_META[a.status].dot)} aria-hidden />
                  {STATUS_META[a.status].label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={emptyNote}>Nothing booked for today.</p>
      )}
    </Panel>
  );
}

/** Horizontal bars: label, amount text and a bar sized against the largest value. */
function BarList({ rows }: { rows: { label: string; value: number; text: string }[] }) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="flex flex-col gap-1">
          <span className="flex justify-between gap-3 text-[13px]">
            <span className="truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums">{r.text}</span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-[#EDF0F4]" aria-hidden>
            <span className="report-grow block h-full rounded-full bg-[#1D5296]" style={{ width: `${(r.value / top) * PERCENT}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function BookingMixPanel({ mix, month }: { mix: SourceCount[]; month: string }) {
  const total = mix.reduce((n, m) => n + m.count, 0);
  const lengths = mix.map((m) => (total ? (m.count / total) * DONUT_CIRCUMFERENCE : 0));
  const segments = mix.map((m, i) => ({
    ...m,
    color: DONUT_COLORS[Math.min(i, DONUT_COLORS.length - 1)],
    dash: `${lengths[i]} ${DONUT_CIRCUMFERENCE - lengths[i]}`,
    // Each segment starts where the previous ones end.
    offset: -lengths.slice(0, i).reduce((a, b) => a + b, 0),
  }));
  return (
    <Panel title={`Who booked · ${month}`} className="flex-[1_1_300px]">
      {total ? (
        <div className="flex flex-wrap items-center gap-5">
          <svg width="136" height="136" viewBox="0 0 140 140" role="img" aria-label={segments.map((s) => `${sourceLabel(s.source)} ${share(s.count, total)}%`).join(", ")}>
            <circle cx="70" cy="70" r={DONUT_RADIUS} fill="none" stroke="#EDF0F4" strokeWidth="22" />
            {segments.map((s) => (
              <circle key={s.source ?? "none"} cx="70" cy="70" r={DONUT_RADIUS} fill="none" stroke={s.color} strokeWidth="22" strokeDasharray={s.dash} strokeDashoffset={s.offset} transform="rotate(-90 70 70)" />
            ))}
            <text x="70" y="72" textAnchor="middle" fontSize="26" fontWeight="300" fill="#0E2A47">
              {total}
            </text>
            <text x="70" y="90" textAnchor="middle" fontSize="12" fill="#5E6B7E">
              bookings
            </text>
          </svg>
          <ul className="flex min-w-[150px] flex-1 flex-col gap-1.5">
            {segments.map((s) => (
              <li key={s.source ?? "none"} className="flex items-center gap-2 text-[13px]">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
                <span className="flex-1">{sourceLabel(s.source)}</span>
                <span className="tabular-nums text-[#46566B]">{share(s.count, total)}%</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className={emptyNote}>No bookings made this month yet.</p>
      )}
    </Panel>
  );
}

const followUpWhen = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: CLINIC_TIME_ZONE });
const followUpTime = (at: Date) => `${followUpWhen.format(at)} at ${formatMinutes(clinicMinutesOf(at))}`;

/** Mia's work today, from crwdForce: chats active today, drafts the team used, and chats waiting for a reply. */
function MiaTodayCard({ today, connected }: { today: CrwdforceConsole["today"]; connected: boolean }) {
  const figures = [
    { value: today.chats, label: "chats today" },
    { value: today.used, label: "replies used" },
    { value: today.waiting, label: "to answer" },
  ];
  return (
    <section aria-label="Mia today" className="fill-orange flex min-w-0 flex-col gap-3.5 rounded-[22px] px-5 py-[18px] text-[#0E2A47] max-[720px]:rounded-[20px] max-[720px]:p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#0E2A47] text-base font-medium text-[#F9BC5E]">M</span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="text-xl leading-tight">Mia today</h2>
          <span className="text-xs text-[#0E2A47]/75">{connected ? `${today.handovers} handed to the team today` : "Not connected · drafts are off"}</span>
        </div>
        <CornerLink href="/crwdforce" label="Open crwdForce" className="self-start bg-white/50 hover:bg-white/80" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {figures.map((f) => (
          <div key={f.label} className="flex min-w-0 flex-col rounded-2xl bg-white/45 px-3 py-2.5">
            <span className="text-2xl tabular-nums">{f.value}</span>
            <span className="text-[11px] leading-tight">{f.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Unconfirmed appointments in the next two days, with the reminder due one day before. */
function FollowUpsPanel({ followUps, isoDate }: { followUps: FrontDeskFollowUps; isoDate: string }) {
  return (
    <section aria-label="Upcoming follow-ups" className="glass-card flex min-w-0 flex-[1_1_380px] flex-col gap-3 rounded-[22px] px-5 py-[18px] max-[720px]:rounded-[20px] max-[720px]:p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#DCEAFB] text-[#1D5296]">
          <MessageSquare className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 className="text-lg font-medium max-[720px]:text-base">Upcoming follow-ups</h2>
          <span className="text-xs text-[#5E6B7E]">
            {followUps.total} to confirm · {followUps.overdue} overdue · next 2 days
          </span>
        </div>
      </div>
      {followUps.items.length ? (
        <ul className="flex flex-col gap-2">
          {followUps.items.map((f) => (
            <li key={f.appointmentId}>
              <Link href={`/calendar?date=${clinicDateOf(f.startsAt)}&appt=${f.appointmentId}`} className="flex items-center gap-3 rounded-2xl bg-[#F7F8FA] px-3.5 py-2.5 hover:bg-[#EEF1F5]">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{f.patientName}</span>
                  <span className="truncate text-xs text-[#5E6B7E]">
                    {f.serviceName ?? "Service not set"} · {followUpTime(f.startsAt)}
                  </span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px]", f.overdue ? "bg-[#FBD9D4] text-[#A1301F]" : "bg-[#EEF1F5] text-[#46566B]")}>
                  1 day before{f.overdue ? " · overdue" : ` · ${followUpTime(f.remindAt)}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={emptyNote}>Every appointment in the next two days is confirmed.</p>
      )}
      <Link href={`/calendar?date=${isoDate}`} className="btn-navy mt-auto inline-flex h-11 items-center justify-center rounded-full text-[13px] text-white">
        Open the calendar
      </Link>
    </section>
  );
}

async function FrontDeskDashboard({ user, isoDate, month }: { user: AuthUser; isoDate: string; month: string }) {
  const [today, mix, billing, money, patients, mia, academy, followUps, leads] = await Promise.all([
    can(user, "appointments.read") ? listAppointments(user, { from: isoDate, to: isoDate }) : null,
    can(user, "appointments.read") ? getBookingMix(user) : null,
    can(user, "billing.read") ? getBillingOverview(user) : null,
    seesClinicMoney(user) ? getFrontDeskMoney(user) : null,
    can(user, "patients.read") ? getPatientStats(user, clinicInstant(`${isoDate.slice(0, 7)}-01`)) : null,
    can(user, "crwdforce.read") ? getCrwdforceConsole(user) : null,
    getAcademy(user),
    can(user, "appointments.read") ? getFrontDeskFollowUps(user) : null,
    can(user, "leads.read") ? getLeadTrend(user) : null,
  ]);
  const treatments = money?.topTreatments ?? null;

  return (
    <>
      {/* The side panel holds the worklist on wider screens; phones have no side panel. */}
      {today ? (
        <div className="flex flex-col md:hidden">
          <TodayList title="Today's worklist" appointments={today} isoDate={isoDate} />
        </div>
      ) : null}
      <div className="flex flex-wrap items-stretch gap-4 max-[720px]:gap-3">
        {money && billing ? (
          <div className="min-w-0 flex-[999_1_560px]">
            <RevenueChartPanel trend={money.trend} collectedThisMonth={billing.collectedThisMonth} />
          </div>
        ) : null}
        {leads ? (
          <div className="min-w-0 flex-[999_1_560px]">
            <LeadsChartPanel trend={leads} />
          </div>
        ) : null}
        {mix ? <BookingMixPanel mix={mix} month={month} /> : null}
      </div>
      <div className="flex flex-wrap items-stretch gap-4 max-[720px]:gap-3">
        {treatments ? (
          <Panel title={`Top treatments by revenue · ${month}`} className="flex-[999_1_480px]">
            {treatments.length ? <BarList rows={treatments.map((t) => ({ label: t.label, value: t.amount, text: compactPeso(t.amount) }))} /> : <p className={emptyNote}>No invoices this month yet.</p>}
          </Panel>
        ) : null}
        {/* Beside the treatments chart these stack; on their own they sit side by side. */}
        <div className={cn("flex min-w-0 flex-[1_1_300px] gap-4 max-[720px]:gap-3", treatments ? "flex-col" : "flex-wrap *:flex-[1_1_280px]")}>
          {patients ? (
            <StatCard href="/patients" icon={UserRound} chipClass="bg-[#DCEAFB] text-[#1D5296]" label="Patients on file" value={<CountUp value={patients.total} kind="count" />} badge={<Pill tone="green">+{patients.createdSince} this month</Pill>} />
          ) : null}
          {mia ? <MiaTodayCard today={mia.today} connected={mia.status.connected} /> : null}
        </div>
      </div>
      <div className="flex flex-wrap items-stretch gap-4 max-[720px]:gap-3">
        <AcademyCard summary={academy} className="flex-[1_1_340px]" />
        {followUps ? <FollowUpsPanel followUps={followUps} isoDate={isoDate} /> : null}
      </div>
    </>
  );
}

async function AccountsDashboard({ user, isoDate, month }: { user: AuthUser; isoDate: string; month: string }) {
  const [billing, aging, collections, tax] = await Promise.all([
    getBillingOverview(user),
    canBillingTab(user, "reports") ? getBillingReport(user, { report: "aging" }) : null,
    canBillingTab(user, "reports") ? getBillingReport(user, { report: "collections" }) : null,
    canBillingTab(user, "tax") ? getTaxCalendar(user) : null,
  ]);
  const followUps = [...billing.unpaid].sort((a, b) => a.issuedAt.getTime() - b.issuedAt.getTime()).slice(0, FOLLOW_UP_LIMIT);
  const upcomingDeadlines = tax?.deadlines.filter((d) => d.fileBy >= tax.today).slice(0, DEADLINES_SHOWN) ?? [];

  return (
    <>
      <div className={statsGrid}>
        <StatCard href="/billing?tab=collections" icon={Wallet} chipClass="bg-[#D7F2E5] text-[#2E8A57]" label={`Collected · ${month}`} value={<CountUp value={billing.collectedThisMonth} kind="compact-peso" />} badge={vsPill(billing.collectedThisMonth, billing.collectedLastMonthToDate, "Month to date")} />
        <StatCard href="/billing" icon={Coins} chipClass="bg-[#DCEAFB] text-[#1D5296]" label="Collected today" value={<CountUp value={billing.collectedToday} kind="compact-peso" />} badge={<Pill tone="muted">All payment methods</Pill>} />
        <StatCard href="/billing?tab=invoices" icon={HandCoins} chipClass="bg-[#FDE3BD] text-[#A55A00]" label="Owed by patients" value={<CountUp value={billing.unpaidBalance} kind="compact-peso" />} badge={<Pill tone={billing.unpaid.length ? "amber" : "green"}>{billing.unpaid.length} unpaid invoices</Pill>} />
        <StatCard href="/billing" icon={Hospital} chipClass="bg-[#E6E0FA] text-[#3D2A7A]" label="Owed by HMOs" value={<CountUp value={billing.hmoPending} kind="compact-peso" />} badge={<Pill tone="muted">Pending claims</Pill>} />
      </div>
      <div className="flex flex-wrap items-stretch gap-4 max-[720px]:gap-3">
        {can(user, "billing.approve") ? <ApprovalsPanel approvals={billing.pendingVoids} className="flex-[1_1_320px]" /> : null}
        <Panel title="Follow up today" action={<TextLink href="/billing?tab=invoices">All unpaid</TextLink>} className="flex-[1_1_320px]">
          {followUps.length ? (
            <ul className="flex flex-col">
              {followUps.map((inv) => (
                <li key={inv.id}>
                  <Link href={`/billing/invoices/${inv.id}`} className="flex items-center gap-3 rounded-[14px] px-1.5 py-2 hover:bg-[#F4F6F9]">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm">{inv.patient.name}</span>
                      <span className="truncate text-xs text-[#5E6B7E]">
                        {inv.number} · issued {formatOn(inv.issuedAt)} · {daysSince(inv.issuedAt, isoDate)} days open
                      </span>
                    </span>
                    <span className="text-sm tabular-nums">{fullPeso(inv.balance)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={emptyNote}>No unpaid patient invoices. Nice.</p>
          )}
        </Panel>
        {aging?.kind === "aging" ? (
          <Panel title="Receivables aging" action={<Pill tone="muted">{fullPeso(aging.invoiceTotal + aging.claimTotal)}</Pill>} className="flex-[1_1_300px]">
            <BarList rows={aging.invoices.map((b) => ({ label: `Patients · ${b.label}`, value: b.total, text: fullPeso(b.total) }))} />
            <BarList rows={aging.claims.map((b) => ({ label: `HMO claims · ${b.label}`, value: b.total, text: fullPeso(b.total) }))} />
          </Panel>
        ) : null}
        {collections?.kind === "collections" ? (
          <Panel title={`${month} by channel`} action={<Pill tone="muted">{fullPeso(collections.total)}</Pill>} className="flex-[1_1_300px]">
            {collections.methods.length || collections.hmo.amount ? (
              <BarList
                rows={[
                  ...collections.methods.map((m) => ({ label: `${methodLabel(m.method)} · ${m.count}`, value: m.amount, text: fullPeso(m.amount) })),
                  ...(collections.hmo.amount ? [{ label: `HMO payments · ${collections.hmo.count}`, value: collections.hmo.amount, text: fullPeso(collections.hmo.amount) }] : []),
                ]}
              />
            ) : (
              <p className={emptyNote}>No payments recorded this month yet.</p>
            )}
          </Panel>
        ) : null}
        {tax ? (
          <Panel title="Tax and billing calendar" className="flex-[1_1_300px]">
            {upcomingDeadlines.length ? (
              <ul className="flex flex-col gap-2">
                {upcomingDeadlines.map((d) => (
                  <li key={`${d.form}-${d.period}`} className="flex items-center justify-between gap-3 rounded-2xl bg-[#F4F6F9] px-3.5 py-2.5">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm">
                        {d.form} · {d.title}
                      </span>
                      <span className="text-xs text-[#5E6B7E]">{d.period}</span>
                    </span>
                    <span className="shrink-0 text-xs text-[#46566B]">File by {formatOn(new Date(`${d.fileBy}T00:00:00+08:00`))}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={emptyNote}>No filing deadlines in the next few months.</p>
            )}
          </Panel>
        ) : null}
      </div>
    </>
  );
}

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });

/** Dashboards for staff without the owner view: front desk, dentist / assistant and accounts, by permission. */
export async function RoleDashboards({ user, isoDate, schedule }: { user: AuthUser; isoDate: string; schedule: { view?: string; date?: string } }) {
  const month = monthLabel.format(new Date(`${isoDate.slice(0, 7)}-01T00:00:00Z`));
  const showsDentist = can(user, "dashboards.dentist") && can(user, "appointments.read");
  const sections = [
    can(user, "dashboards.frontdesk") ? <FrontDeskDashboard key="frontdesk" user={user} isoDate={isoDate} month={month} /> : null,
    showsDentist ? <DentistDashboard key="dentist" user={user} isoDate={isoDate} month={month} schedule={schedule} /> : null,
    can(user, "dashboards.accounts") && can(user, "billing.read") ? <AccountsDashboard key="accounts" user={user} isoDate={isoDate} month={month} /> : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-wrap items-start gap-4 max-[720px]:gap-3">
      <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-4 max-[720px]:gap-3">
        {sections.length ? sections : <p className={emptyNote}>No dashboard sections are switched on for your role. Ask an owner to check Settings › Team &amp; roles.</p>}
      </div>
      {/* The front desk reaches the calendar from the side panel; the dentist view has its own calendar. */}
      {showsFrontDeskRail(user) || showsDentist ? null : (
        <div className="flex max-w-full min-w-0 flex-[1_1_320px] flex-col gap-4 max-[720px]:gap-3">
          <Panel title="Your calendar" action={can(user, "appointments.read") ? <TextLink href="/calendar">Clinic calendar</TextLink> : null}>
            <MiniCalendar today={isoDate} />
          </Panel>
        </div>
      )}
    </div>
  );
}
