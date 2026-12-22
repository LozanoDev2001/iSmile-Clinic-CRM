import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { AccessDenied } from "@/components/shared/access-denied";
import { Pill } from "@/components/shared/pill";
import { ClinicalProfileCard } from "@/features/settings/components/clinical-profile-card";
import { KeyedListCard } from "@/features/settings/components/keyed-list-card";
import { SettingsShell } from "@/features/settings/components/settings-shell";
import { SignInRulesCard } from "@/features/settings/components/sign-in-rules-card";
import { WorkingHoursCard } from "@/features/settings/components/working-hours-card";
import { AccessLogView } from "@/features/settings/components/team/access-log-view";
import { EmployeeDirectory } from "@/features/settings/components/team/employee-directory";
import { MemberAvatar } from "@/features/settings/components/team/member-avatar";
import { MemberOverview } from "@/features/settings/components/team/member-overview";
import { MemberPermissions } from "@/features/settings/components/team/member-permissions";
import { MemberSecurity } from "@/features/settings/components/team/member-security";
import { TabNav } from "@/features/settings/components/team/tab-nav";
import { TeamHeader } from "@/features/settings/components/team/team-header";
import {
  MEMBER_TABS,
  STATUS_PILL,
  TEAM_VIEWS,
  firstNameOf,
  lastSignInText,
  memberHref,
  memberSubtitle,
  providerWarning,
  viewHref,
  type MemberTab,
  type TeamView,
} from "@/features/settings/components/team/team-routes";
import { GuardedLink, TeamWorkspace } from "@/features/settings/components/team/team-workspace";
import { cn } from "@/lib/utils";
import { CLINICAL_PROVIDER_ROLES, pickableRoles } from "@backend/config/permissions";
import { clinicHours } from "@backend/features/appointments/appointments.service";
import { updatePositionsAction, updateSpecialtiesAction } from "@backend/features/providers/providers.controller";
import { getClinicalProfile, getPositions, getSpecialties } from "@backend/features/providers/providers.service";
import { getSchedule } from "@backend/features/providers/schedule.service";
import { getSignInRules } from "@backend/features/settings/settings.service";
import { accessLogQuerySchema } from "@backend/features/users/user.schema";
import type { MemberAccessDetail, TeamMember, TeamSummary } from "@backend/features/users/users.types";
import { getAccessLogPage, getMemberAccess, getTeamSummary, searchTeam } from "@backend/features/users/team.service";
import { getInviteOptions } from "@backend/features/users/users.service";
import { can, pageCan, type AuthUser } from "@backend/lib/authorization";
import { isAppError } from "@backend/lib/errors/app-error";

export const metadata: Metadata = { title: "Team & roles" };

type SearchParams = Record<string, string | undefined>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TeamSettingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await pageCan("users.read");
  if (!allowed) return <AccessDenied />;
  const params = await searchParams;

  const views = TEAM_VIEWS.filter((v) => v.key === "employees" || (v.key === "logs" ? can(user, "audit.read") : can(user, "settings.read")));
  const view: TeamView = views.find((v) => v.key === params.view)?.key ?? "employees";

  return (
    <SettingsShell>
      <TeamWorkspace>
        <TeamHeader inviteOptions={can(user, "users.create") ? await getInviteOptions(user) : null} />
        {views.length > 1 ? <TabNav label="Team administration" items={views.map((v) => ({ ...v, href: viewHref(v.key) }))} active={view} /> : null}
        {view === "employees" ? <EmployeesView user={user} params={params} /> : null}
        {view === "specialties" ? <SpecialtiesView user={user} /> : null}
        {view === "positions" ? <PositionsView user={user} /> : null}
        {view === "security" ? <SignInRulesCard rules={await getSignInRules(user)} canEdit={can(user, "settings.update")} /> : null}
        {view === "logs" ? <LogsView user={user} params={params} /> : null}
      </TeamWorkspace>
    </SettingsShell>
  );
}

async function SpecialtiesView({ user }: { user: AuthUser }) {
  return (
    <KeyedListCard
      title="Clinical specialties"
      description="Practice areas you can pick on a clinical profile. A label, not proof of qualification. Switched-off entries stay on profiles that already use them."
      noun="specialty"
      nounPlural="specialties"
      entries={await getSpecialties(user)}
      canEdit={can(user, "settings.update")}
      save={updateSpecialtiesAction}
    />
  );
}

async function PositionsView({ user }: { user: AuthUser }) {
  return (
    <KeyedListCard
      title="Clinical positions"
      description="Roles a dentist holds at the clinic, such as Head Dentist or Consultant. The website lists dentists in this order. Switched-off entries stay on profiles that already use them."
      noun="position"
      nounPlural="positions"
      entries={await getPositions(user)}
      canEdit={can(user, "settings.update")}
      save={updatePositionsAction}
    />
  );
}

async function LogsView({ user, params }: { user: AuthUser; params: SearchParams }) {
  const filters = accessLogQuerySchema.parse({ type: params.type, from: params.from, to: params.to });
  const page = await getAccessLogPage(user, filters);
  return <AccessLogView key={`${filters.type}|${filters.from}|${filters.to}`} initial={page} filters={filters} />;
}

/** Loads the requested member; a stale or foreign link shows a notice instead of failing the page. */
async function loadDetail(user: AuthUser, userId: string): Promise<MemberAccessDetail | null> {
  try {
    return await getMemberAccess(user, { userId });
  } catch (error) {
    if (isAppError(error) && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) return null;
    throw error;
  }
}

function availableTabs(member: TeamMember): MemberTab[] {
  const clinical = CLINICAL_PROVIDER_ROLES.includes(member.role);
  return MEMBER_TABS.map((t) => t.key).filter((t) => (t === "clinical" ? clinical : t === "hours" ? clinical && !!member.provider : true));
}

async function EmployeesView({ user, params }: { user: AuthUser; params: SearchParams }) {
  const requested = params.member && UUID.test(params.member) ? params.member : undefined;
  const [summary, initial] = await Promise.all([getTeamSummary(user), searchTeam(user, {})]);
  const fallback = initial.members.find((m) => m.editable) ?? initial.members[0];
  const selectedId = requested ?? fallback?.id;
  const detail = selectedId ? await loadDetail(user, selectedId) : null;
  const tabs = detail ? availableTabs(detail.member) : [];
  const tab = tabs.find((t) => t === params.tab) ?? "overview";
  // On small screens the list comes first; the detail opens once someone is picked.
  const explicit = !!params.member;

  return (
    <>
      <SummaryTiles summary={summary} />
      <div className="grid gap-4 lg:grid-cols-[minmax(260px,320px)_minmax(0,1fr)] lg:items-start">
        <EmployeeDirectory
          initial={initial}
          selectedId={detail?.member.id}
          tab={tab}
          className={cn("lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100dvh-2rem)]", explicit ? "hidden" : "flex max-h-[70dvh]")}
        />
        <section aria-label="Selected employee" className={cn("glass-card min-w-0 flex-col gap-4 rounded-[24px] p-4 sm:p-5 lg:flex", explicit ? "flex" : "hidden")}>
          <GuardedLink href={viewHref("employees")} className="inline-flex items-center gap-1.5 self-start text-sm text-[#1D5296] lg:hidden">
            <ArrowLeft className="size-4" aria-hidden />
            Back to employees
          </GuardedLink>
          {detail ? (
            <>
              <EmployeeHeader member={detail.member} />
              <TabNav
                label={`${detail.member.name} settings`}
                size="sm"
                items={tabs.map((t) => ({ key: t, label: MEMBER_TABS.find((m) => m.key === t)?.label ?? t, href: memberHref(detail.member.id, t) }))}
                active={tab}
              />
              <MemberTabContent key={`${detail.member.id}-${tab}`} user={user} detail={detail} tab={tab} />
            </>
          ) : (
            <p className="py-10 text-center text-sm text-[#5E6B7E]">{selectedId ? "This employee could not be found." : "No employees yet. Invite someone to get started."}</p>
          )}
        </section>
      </div>
    </>
  );
}

function SummaryTiles({ summary }: { summary: TeamSummary }) {
  const tiles = [
    { label: "Total accounts", value: summary.total },
    { label: "Active accounts", value: summary.active },
    { label: "Invited", value: summary.invited },
    { label: "Deactivated", value: summary.deactivated },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="glass-card flex flex-col-reverse rounded-[20px] px-4 py-3">
          <dt className="text-xs text-[#5E6B7E]">{t.label}</dt>
          <dd className="text-2xl leading-tight">{t.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function EmployeeHeader({ member }: { member: TeamMember }) {
  const status = STATUS_PILL[member.status];
  const warning = providerWarning(member);
  return (
    <div className="flex flex-wrap items-start gap-3">
      <MemberAvatar member={member} className="size-14 text-base" />
      <div className="flex min-w-0 flex-1 flex-col">
        <h2 className="text-xl leading-tight [overflow-wrap:anywhere]">{member.name}</h2>
        <span className="text-[13px] text-[#46566B]">{memberSubtitle(member)}</span>
        <span className="text-xs text-[#5E6B7E] [overflow-wrap:anywhere]">{member.email}</span>
        <span className="text-xs text-[#5E6B7E]">Last sign-in: {lastSignInText(member.lastLoginAt)}</span>
      </div>
      <span className="flex flex-wrap gap-1 max-sm:order-last max-sm:basis-full sm:justify-end">
        <Pill tone={status.tone}>{status.label}</Pill>
        {member.locked ? <Pill tone="red">Locked</Pill> : null}
        {warning ? <Pill tone={warning.tone}>{warning.label}</Pill> : null}
      </span>
    </div>
  );
}

/** Only the active tab's data is loaded and only its editor is mounted. */
async function MemberTabContent({ user, detail, tab }: { user: AuthUser; detail: MemberAccessDetail; tab: MemberTab }) {
  const { member } = detail;
  switch (tab) {
    case "permissions":
      return <MemberPermissions detail={detail} ceiling={user.access} />;
    case "clinical":
      return <ClinicalProfileCard view={await getClinicalProfile(user, member.id)} />;
    case "hours": {
      const [schedule, hours] = await Promise.all([getSchedule(user, member.id), clinicHours(user.clinicId)]);
      return <WorkingHoursCard userId={member.id} firstName={firstNameOf(member.name)} view={schedule} clinicHours={hours} />;
    }
    case "security":
      return <MemberSecurity member={member} />;
    default:
      return <MemberOverview detail={detail} assignableRoles={[...new Set([member.role, ...pickableRoles(user.role)])]} />;
  }
}
