import { CountUp } from "@/features/reports/components/count-up";
import { ReportDocument } from "@/features/reports/components/report-document";
import { DownloadPdfButton } from "@/features/reports/components/download-pdf-button";
import { reportFileName } from "@/features/reports/pdf/pdf-format";
import { DashboardPdf } from "@/features/dashboard/components/dashboard-pdf";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  Camera,
  Landmark,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { MiniCalendar } from "@/features/dashboard/components/mini-calendar";
import { RevenueChartPanel } from "@/features/dashboard/components/revenue-chart-panel";
import { Avatar } from "@/components/shared/avatar";
import { StaffAvatar } from "@/components/shared/staff-avatar";
import { ProfilePhotoTrigger } from "@/features/auth/components/profile-photo-dialog";
import { getMyPhoto } from "@backend/features/auth/auth.service";
import { Pill } from "@/components/shared/pill";
import { CLINIC_TIME_ZONE, CLINIC_UTC_OFFSET } from "@/config/clinic";
import {
  CornerLink,
  Panel,
  StatCard,
  TextLink,
} from "@/features/dashboard/components/dashboard-widgets";
import { cn } from "@/lib/utils";
import { ROLE_LABELS } from "@backend/config/permissions";
import { ClinicKpisPanel } from "@/features/dashboard/components/clinic-kpis";
import { LeadPerformancePanel } from "@/features/dashboard/components/lead-performance-panel";
import { PatientGeographyPanel } from "@/features/dashboard/geography/patient-geography-panel";
import { FrontDeskTips } from "@/features/dashboard/components/front-desk-tips";
import { showsFrontDeskRail } from "@/features/dashboard/front-desk-access";
import { fullPeso, greetingName, percentChange } from "@/features/dashboard/format";
import { ChatFab } from "@/features/dashboard/components/chat-fab";
import { DentistGreetingLine } from "@/features/dashboard/components/dentist-dashboard";
import { AutoRefresh } from "@/features/dashboard/components/live";
import { getMiaMonth, miaStatus } from "@backend/features/crwdforce/crwdforce.service";
import { ApprovalsPanel } from "@/features/dashboard/components/approvals-panel";
import { RoleDashboards } from "@/features/dashboard/components/role-dashboards";
import { getBillingOverview } from "@backend/features/billing/billing.service";
import { BILLING_ENABLED } from "@backend/config/features";
import { getClinicKpis, getDashboardClinicName, getLeadPerformance, getOwnerMonth, getPatientGeography } from "@backend/features/dashboard/dashboard.service";
import { getPatientStats } from "@backend/features/patients/patients.service";
import { getTeamOverview } from "@backend/features/users/team.service";
import { can, requirePageUser } from "@backend/lib/authorization";
import { getRecentActivity } from "@backend/features/activity/activity.service";
import { logger } from "@backend/lib/logging/logger";
import { RecentActivityPanel } from "@/features/activity/components/recent-activity-panel";

export const metadata: Metadata = { title: "Dashboard" };

const TEAM_LIMIT = 5;


function clinicNow() {
  const now = new Date();
  const isoDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: CLINIC_TIME_ZONE,
  }).format(now);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: CLINIC_TIME_ZONE,
      hour: "numeric",
      hourCycle: "h23",
    }).format(now),
  );
  const longDate = new Intl.DateTimeFormat("en-GB", {
    timeZone: CLINIC_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  return {
    isoDate,
    hour,
    longDate,
    monthStart: new Date(
      `${isoDate.slice(0, 7)}-01T00:00:00${CLINIC_UTC_OFFSET}`,
    ),
  };
}

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });

function changePill(value: number, previous: number | undefined) {
  const change = previous === undefined ? null : percentChange(value, previous);
  if (!change) return <Pill tone="muted">No earlier month</Pill>;
  return <Pill tone={value >= (previous ?? 0) ? "green" : "red"}>{change}</Pill>;
}

/** The dashboard re-reads its data this often while the tab is visible. */
const REFRESH_SECONDS = 60;

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const REPORTS = [
  {
    group: "Overview",
    title: "Clinic overview",
    desc: "New patients by source, who booked the appointments and chair use, compared with the period before.",
    href: "/reports",
    cta: "Open report",
    dark: true,
  },
  {
    group: "Monthly",
    title: "Monthly COO report",
    desc: "Lead conversion, platforms and patient cities, month over month.",
    href: "/reports?tab=coo",
    cta: "Open report",
  },
  {
    group: "Growth",
    title: "Patient analytics",
    desc: "Trends and breakdowns from the leads and patient records.",
    href: "/reports?tab=analytics",
    cta: "Open report",
  },
  {
    group: "Services",
    title: "Services report",
    desc: "Bookings by service, category and dentist for each month.",
    href: "/reports?tab=services",
    cta: "Open report",
  },
  {
    group: "Mia",
    title: "crwdForce consultant",
    desc: "Mia’s review of patient intake, conversion and the front desk.",
    href: "/reports?tab=consultant",
    cta: "Open report",
  },
  {
    group: "Sales",
    title: "Monthly sales report",
    desc: "Every sales invoice for the month, with totals by dentist, payer and payment method.",
    href: "/reports?tab=sales",
    cta: "Open report",
    money: true,
  },
  {
    group: "Collections",
    title: "Who still owes the clinic",
    desc: "Unpaid patient and HMO balances by how long they have been open.",
    href: "/billing",
    cta: "Open in Billing",
    money: true,
  },
];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ kpi?: string; from?: string; to?: string; sview?: string; sdate?: string }> }) {
  const user = await requirePageUser(); // cached: same lookup as the layout
  const { kpi, from, to, sview, sdate } = await searchParams;
  const kpiQuery = kpi === "custom" ? { from, to } : { days: kpi };
  const { isoDate, hour, longDate, monthStart } = clinicNow();
  const ownerView = can(user, "dashboards.owner");
  const canBilling = ownerView && can(user, "billing.read");
  const canPatients = can(user, "patients.read");
  const canTeam = ownerView && can(user, "users.read");
  const canLeadChart = ownerView && can(user, "leads.read");
  const canActivity = ownerView && can(user, "audit.read");
  const canGeography = ownerView && canPatients;
  const canMia = ownerView && can(user, "crwdforce.read");

  const showsKpis = ownerView || can(user, "dashboards.frontdesk");
  const [patientStats, team, photo, kpis, month, billing, leadPerformance, clinicName, recentActivity, geography, mia] = await Promise.all([
    canPatients ? getPatientStats(user, monthStart) : null,
    canTeam ? getTeamOverview(user) : null,
    getMyPhoto(user),
    showsKpis ? getClinicKpis(user, kpiQuery) : null,
    canBilling || (ownerView && !BILLING_ENABLED) ? getOwnerMonth(user) : null,
    canBilling ? getBillingOverview(user) : null,
    canLeadChart ? getLeadPerformance(user, kpiQuery) : null,
    showsKpis ? getDashboardClinicName(user) : "",
    // A failed feed shows its own message instead of failing the whole dashboard.
    canActivity
      ? getRecentActivity(user).catch((error: unknown) => {
          logger.error("Recent activity could not be loaded", { error });
          return null;
        })
      : undefined,
    canGeography ? getPatientGeography(user, kpiQuery) : null,
    canMia ? getMiaMonth(user, monthStart) : null,
  ]);
  const activeTeam = team?.members.filter((member) => member.status !== "DEACTIVATED") ?? [];
  const displayName = greetingName(user.name);
  const dentistView = !ownerView && can(user, "dashboards.dentist") && can(user, "appointments.read");
  const chat = can(user, "crwdforce.read") ? { href: "/crwdforce", label: "Open crwdForce (Mia)" } : can(user, "messaging.read") ? { href: "/messaging", label: "Open messaging" } : null;
  const current = month?.trend[month.trend.length - 1];
  const previous = month?.trend[month.trend.length - 2];
  const monthName = monthLabel.format(new Date(`${isoDate.slice(0, 7)}-01T00:00:00Z`));
  const approvals = billing?.pendingVoids ?? [];
  const pdfTitle = `${ROLE_LABELS[user.role]} dashboard`;
  // The KPI window when there is one, otherwise today: the day the snapshot shows.
  const pdfPeriod = kpis ? { from: kpis.from, to: kpis.to } : { from: isoDate, to: isoDate };
  const pdfDetails = [user.name, ...(kpis ? [`KPIs compared with the ${kpis.days} days before`] : [])];
  const generatedAt = new Date();
  const pdf = kpis ? <DashboardPdf owner={ownerView} clinicName={clinicName} preparedFor={user.name} kpis={kpis} leads={leadPerformance} month={month} billing={billing} patients={ownerView ? patientStats : null} generatedAt={generatedAt} /> : undefined;

  return (
    <div className="flex flex-col gap-4 max-[720px]:gap-3">
      <AutoRefresh seconds={REFRESH_SECONDS} />
      {chat ? <ChatFab href={chat.href} label={chat.label} online={can(user, "crwdforce.read") && miaStatus().connected} /> : null}
      <div className="flex flex-wrap items-center gap-3.5 print:hidden">
        <ProfilePhotoTrigger name={user.name} photo={photo} className="relative shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-[#1D5296] print:hidden">
          <StaffAvatar name={user.name} photo={photo} className="size-[72px] text-[28px] max-[720px]:size-14" />
          <span className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-full border-2 border-white bg-[#F39A1E] text-[#0E2A47]" aria-hidden>
            <Camera className="size-3.5" />
          </span>
        </ProfilePhotoTrigger>
        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-1">
          <h1 className="text-[34px] leading-tight font-normal tracking-[-0.01em] max-[720px]:text-2xl">
            {greeting(hour)}, {displayName}
          </h1>
          <p className="text-[13px] text-[#5E6B7E] max-[720px]:text-xs">
            {longDate}
            {dentistView ? <DentistGreetingLine user={user} /> : null}
            {patientStats && !dentistView
              ? ` · ${patientStats.total.toLocaleString("en-PH")} ${patientStats.total === 1 ? "patient" : "patients"} on file`
              : ""}
            {approvals.length
              ? ` · ${approvals.length} ${approvals.length === 1 ? "approval" : "approvals"} waiting for you`
              : ""}
          </p>
        </div>
        {kpis ? <DownloadPdfButton fileName={reportFileName(clinicName, "Dashboard", pdfPeriod)} /> : null}
      </div>

      <ReportDocument title={pdfTitle} period={pdfPeriod} details={pdfDetails} generatedAt={generatedAt} pdf={pdf} className="max-[720px]:gap-3">
      {showsFrontDeskRail(user) ? <FrontDeskTips isoDate={isoDate} /> : null}

      {kpis ? <ClinicKpisPanel data={kpis} title={ownerView ? "Clinic KPIs · leading indicators" : "Front desk KPIs"} /> : null}

      {ownerView ? (
      <div className="flex flex-wrap items-stretch gap-4 max-[720px]:gap-3">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-4 max-[720px]:gap-3">
          {/* Phones show two columns; an odd last card spans both so the row has no gap. */}
          <div className="report-stagger grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3 max-[720px]:grid-cols-2 max-[720px]:gap-2.5 max-[720px]:[&>*:last-child:nth-child(odd)]:col-span-2">
            {current && billing && month ? (
              <>
                <StatCard
                  href="/reports"
                  icon={TrendingUp}
                  chipClass="bg-[#DCEAFB] text-[#1D5296]"
                  label={`Net revenue · ${monthName}`}
                  value={<CountUp value={current.revenue} kind="compact-peso" />}
                  badge={changePill(current.revenue, previous?.revenue)}
                />
                <StatCard
                  href="/billing"
                  icon={Landmark}
                  chipClass="bg-[#FDE3BD] text-[#A55A00]"
                  label={`Collected · ${monthName}`}
                  value={<CountUp value={billing.collectedThisMonth} kind="compact-peso" />}
                  badge={changePill(billing.collectedThisMonth, billing.collectedLastMonthToDate)}
                />
                <StatCard
                  href="/calendar"
                  icon={UserRound}
                  chipClass="bg-[#FBD9D4] text-[#A1301F]"
                  label={`Patient visits · ${monthName}`}
                  value={<CountUp value={month.visits} kind="count" />}
                  badge={<Pill tone="purple">{month.patientsSeen} {month.patientsSeen === 1 ? "patient" : "patients"}</Pill>}
                />
              </>
            ) : (
              <>
                {patientStats ? (
                  <StatCard
                    href="/patients"
                    icon={UserRound}
                    chipClass="bg-[#FBD9D4] text-[#A1301F]"
                    label="Patients on file"
                    value={<CountUp value={patientStats.total} kind="count" />}
                    badge={
                      <Pill tone="purple">
                        +{patientStats.createdSince} this month
                      </Pill>
                    }
                  />
                ) : null}
                {month ? (
                  <StatCard
                    href="/calendar"
                    icon={UserRound}
                    chipClass="bg-[#DCEAFB] text-[#1D5296]"
                    label={`Patient visits · ${monthName}`}
                    value={<CountUp value={month.visits} kind="count" />}
                    badge={<Pill tone="purple">{month.patientsSeen} {month.patientsSeen === 1 ? "patient" : "patients"}</Pill>}
                  />
                ) : null}
              </>
            )}
          </div>

          {month && billing ? <RevenueChartPanel trend={month.trend} collectedThisMonth={billing.collectedThisMonth} /> : null}

          <div className="flex grow flex-wrap items-stretch gap-4 max-[720px]:gap-3">
            {BILLING_ENABLED ? <ApprovalsPanel approvals={approvals} className="flex-[1_1_300px] min-[721px]:min-h-[387px]" /> : null}

            {leadPerformance ? (
              <LeadPerformancePanel data={leadPerformance} className="flex-[2_1_480px]" />
            ) : team ? (
              <Panel
                title="Team"
                action={<TextLink href="/settings/team">Manage team</TextLink>}
                className="flex-[1_1_300px] gap-2 min-[721px]:min-h-[387px]"
              >
                <ul className="flex flex-col">
                  {activeTeam.slice(0, TEAM_LIMIT).map((member) => (
                    <li
                      key={member.id}
                      className="flex items-center gap-3 rounded-[14px] px-1.5 py-2"
                    >
                      <Avatar name={member.name} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm">{member.name}</span>
                        <span className="truncate text-xs text-[#5E6B7E]">
                          {ROLE_LABELS[member.role]}
                        </span>
                      </span>
                      <span className="text-[11px] text-[#5E6B7E]">
                        {member.status === "INVITED" ? "Invited" : member.locked ? "Locked" : "Active"}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto flex justify-between gap-3 border-t border-[#EDF0F4] pt-2 text-xs text-[#5E6B7E]">
                  <span>{activeTeam.length} active staff accounts</span>
                  {activeTeam.length > TEAM_LIMIT ? (
                    <TextLink href="/settings/team">See all</TextLink>
                  ) : null}
                </div>
              </Panel>
            ) : null}
          </div>
        </div>

        <div className="flex max-w-full min-w-0 flex-[1_1_320px] flex-col gap-4 max-[720px]:gap-3">
          <Panel
            title="Your calendar"
            action={
              can(user, "appointments.read") ? (
                <TextLink href="/calendar">Clinic calendar</TextLink>
              ) : null
            }
          >
            <MiniCalendar today={isoDate} />
          </Panel>

          {billing ? (
            <section
              aria-label="Cash position"
              className="card-blue report-enter flex flex-col gap-3 rounded-[22px] px-5 py-[18px] text-white max-[720px]:rounded-[20px] max-[720px]:p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-[#D3E2F5]">Cash position</span>
                <CornerLink
                  href="/billing"
                  label="Open Billing"
                  className="bg-[#2A64A8] text-white"
                />
              </div>
              <span className="text-[34px] leading-tight font-light tabular-nums max-[720px]:text-2xl">
                {fullPeso(billing.unpaidBalance + billing.hmoPending)}
              </span>
              <span className="text-xs text-[#D3E2F5]">
                Owed to the clinic by patients and HMOs
              </span>
              {[
                { label: "Owed by patients", value: billing.unpaidBalance },
                { label: "Owed by HMOs", value: billing.hmoPending },
                { label: "Collected today", value: billing.collectedToday },
                { label: `Collected in ${monthName}`, value: billing.collectedThisMonth },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex justify-between border-t border-[#3A74B6] pt-2 text-[13px]"
                >
                  <span className="text-[#D3E2F5]">{row.label}</span>
                  <span className="tabular-nums">{fullPeso(row.value)}</span>
                </div>
              ))}
            </section>
          ) : null}

          {mia ? (
            <section
              aria-label="Mia this month"
              className="card-amber report-enter flex flex-col gap-2 rounded-[22px] px-5 py-[18px] text-[#0E2A47] max-[720px]:rounded-[20px] max-[720px]:p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm">Mia this month</span>
                <CornerLink
                  href="/crwdforce"
                  label="Open crwdForce"
                  className="bg-white text-[#0E2A47]"
                />
              </div>
              {mia.drafted > 0 ? (
                <>
                  <span className="text-[30px] leading-tight tabular-nums max-[720px]:text-[21px]">
                    {mia.drafted} {mia.drafted === 1 ? "reply" : "replies"}
                  </span>
                  <span className="text-xs leading-normal">
                    Drafted by Mia, the AI receptionist, in {monthName}
                  </span>
                  {[
                    { label: "Used by staff", value: mia.used },
                    { label: "Booking requests", value: mia.bookingRequests },
                    { label: "Handed to staff", value: mia.handovers },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex justify-between border-t border-[#0E2A47]/15 pt-2 text-[13px]"
                    >
                      <span>{row.label}</span>
                      <span className="tabular-nums">{row.value}</span>
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <span className="text-[30px] leading-tight max-[720px]:text-[21px]">
                    {mia.connected ? "No replies yet" : "Not connected"}
                  </span>
                  <span className="text-xs leading-normal">
                    {mia.connected
                      ? `Replies Mia drafts in ${monthName} will show here.`
                      : "Replies drafted by Mia, the AI receptionist, will show here once she is connected."}
                  </span>
                </>
              )}
            </section>
          ) : null}
        </div>
      </div>
      ) : (
        <RoleDashboards user={user} isoDate={isoDate} schedule={{ view: sview, date: sdate }} />
      )}

      {geography ? <PatientGeographyPanel data={geography} /> : null}

      {canActivity ? <RecentActivityPanel data={recentActivity ?? null} canViewTeam={can(user, "users.read")} /> : null}

      {ownerView && can(user, "reports.read") ? (
        <section aria-label="Owner reports" className="flex flex-col gap-3 print:hidden">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-medium max-[720px]:text-base">Owner reports</h2>
            <span className="text-xs text-[#5E6B7E]">
              The reports that matter for running the clinic · open one to
              preview, print or download it as PDF
            </span>
          </div>
          <div className="report-stagger grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3 max-[720px]:grid-cols-1 max-[720px]:gap-2.5">
            {REPORTS.filter((r) => BILLING_ENABLED || !r.money).map((r) => (
              <Link
                key={r.title}
                href={r.href}
                className={cn(
                  "flex min-h-[140px] flex-col gap-2 rounded-[22px] p-4 transition-transform max-[720px]:min-h-0 max-[720px]:rounded-[18px] max-[720px]:p-3 hover:-translate-y-0.5",
                  r.dark ? "card-navy text-white" : "glass-card",
                )}
              >
                <span className="flex justify-between">
                  <span
                    className={cn(
                      "text-xs",
                      r.dark ? "text-[#A9C8F0]" : "text-[#5E6B7E]",
                    )}
                  >
                    {r.group}
                  </span>
                  <ArrowUpRight className="size-4" aria-hidden />
                </span>
                <span className="text-base font-medium">{r.title}</span>
                <span
                  className={cn(
                    "grow text-xs leading-[1.45]",
                    r.dark ? "text-[#D3E2F5]" : "text-[#5E6B7E]",
                  )}
                >
                  {r.desc}
                </span>
                <span
                  className={cn(
                    "text-xs",
                    r.dark ? "text-white" : "text-[#1D5296]",
                  )}
                >
                  {r.cta}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      </ReportDocument>
    </div>
  );
}
