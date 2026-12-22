import { ROLE_LABELS } from "@backend/config/permissions";
import type { MemberStatus, TeamMember } from "@backend/features/users/users.types";
import type { PillTone } from "@/components/shared/pill";
import { CLINIC_TIME_ZONE } from "@/config/clinic";

export const TEAM_PATH = "/settings/team";

export const TEAM_VIEWS = [
  { key: "employees", label: "Employees" },
  { key: "specialties", label: "Clinical specialties" },
  { key: "positions", label: "Clinical positions" },
  { key: "security", label: "Security policies" },
  { key: "logs", label: "Access logs" },
] as const;
export type TeamView = (typeof TEAM_VIEWS)[number]["key"];

export const MEMBER_TABS = [
  { key: "overview", label: "Overview" },
  { key: "permissions", label: "Access permissions" },
  { key: "clinical", label: "Clinical profile" },
  { key: "hours", label: "Working hours" },
  { key: "security", label: "Account security" },
] as const;
export type MemberTab = (typeof MEMBER_TABS)[number]["key"];

export const viewHref = (view: TeamView) => (view === "employees" ? TEAM_PATH : `${TEAM_PATH}?view=${view}`);

export const memberHref = (id: string, tab?: MemberTab) => `${TEAM_PATH}?member=${id}${tab && tab !== "overview" ? `&tab=${tab}` : ""}`;

export const STATUS_PILL: Record<MemberStatus, { tone: PillTone; label: string }> = {
  ACTIVE: { tone: "green", label: "Active" },
  INVITED: { tone: "amber", label: "Invited" },
  DEACTIVATED: { tone: "muted", label: "Deactivated" },
};

export const memberSubtitle = (member: Pick<TeamMember, "role" | "position" | "jobTitle">) => [ROLE_LABELS[member.role], member.position, member.jobTitle].filter(Boolean).join(" · ");

export const firstNameOf = (name: string) => name.replace(/^Dr\.?\s*/i, "").split(" ")[0];

const signInFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: CLINIC_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export const lastSignInText = (at: Date | null) => (at ? signInFormat.format(new Date(at)) : "Has not signed in yet");

/** Setup gaps worth flagging next to a provider's name. */
export function providerWarning(member: Pick<TeamMember, "provider">): { tone: PillTone; label: string } | null {
  if (!member.provider) return null;
  if (!member.provider.bookable) return { tone: "muted", label: "No bookings" };
  return member.provider.servicesConfigured ? null : { tone: "amber", label: "Services not set" };
}
