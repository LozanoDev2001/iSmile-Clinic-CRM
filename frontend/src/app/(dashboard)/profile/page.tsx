import type { Metadata } from "next";
import { Camera } from "lucide-react";
import { StaffAvatar } from "@/components/shared/staff-avatar";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { MyAccess, ProfileDetails, SignOutEverywhere } from "@/features/auth/components/my-profile";
import { ProfilePhotoTrigger } from "@/features/auth/components/profile-photo-dialog";
import { ClinicalProfileCard } from "@/features/settings/components/clinical-profile-card";
import { SettingsShell } from "@/features/settings/components/settings-shell";
import { TabNav } from "@/features/settings/components/team/tab-nav";
import { firstNameOf } from "@/features/settings/components/team/team-routes";
import { TeamWorkspace } from "@/features/settings/components/team/team-workspace";
import { WorkingHoursCard } from "@/features/settings/components/working-hours-card";
import { CLINICAL_PROVIDER_ROLES, ROLE_LABELS } from "@backend/config/permissions";
import { clinicHours } from "@backend/features/appointments/appointments.service";
import { getMyAccount, getMyPhoto } from "@backend/features/auth/auth.service";
import type { MyAccount } from "@backend/features/auth/auth.types";
import { getClinicalProfile } from "@backend/features/providers/providers.service";
import { getSchedule } from "@backend/features/providers/schedule.service";
import { requirePageUser, type AuthUser } from "@backend/lib/authorization";

export const metadata: Metadata = { title: "My profile" };

const PROFILE_PATH = "/profile";

const TABS = [
  { key: "details", label: "Details" },
  { key: "security", label: "Password & sessions" },
  { key: "access", label: "My access" },
  { key: "clinical", label: "Clinical profile" },
  { key: "hours", label: "Working hours" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePageUser();
  const provider = CLINICAL_PROVIDER_ROLES.includes(user.role);
  const tabs = TABS.filter((t) => provider || (t.key !== "clinical" && t.key !== "hours"));
  const requested = (await searchParams).tab;
  const tab: Tab = tabs.find((t) => t.key === requested)?.key ?? "details";
  const [account, photo] = await Promise.all([getMyAccount(user), getMyPhoto(user)]);
  const subtitle = [ROLE_LABELS[user.role], account.jobTitle].filter(Boolean).join(" · ");

  return (
    <SettingsShell>
      <TeamWorkspace>
        <section aria-label="My profile" className="glass-card flex min-w-0 flex-col gap-4 rounded-[24px] p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-4">
            <ProfilePhotoTrigger
              name={user.name}
              photo={photo}
              className="group relative shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296]"
            >
              <StaffAvatar name={user.name} photo={photo} className="size-16 text-lg" />
              <span className="absolute -right-0.5 -bottom-0.5 grid size-7 place-items-center rounded-full border-2 border-white bg-[#0E2A47] text-white group-hover:brightness-110">
                <Camera className="size-3.5" aria-hidden />
              </span>
            </ProfilePhotoTrigger>
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 className="text-xl leading-tight [overflow-wrap:anywhere]">{user.name}</h2>
              <span className="text-[13px] text-[#46566B]">{subtitle}</span>
              <span className="text-xs text-[#5E6B7E] [overflow-wrap:anywhere]">{user.email}</span>
            </div>
          </div>
          <TabNav label="Profile sections" size="sm" items={tabs.map((t) => ({ ...t, href: t.key === "details" ? PROFILE_PATH : `${PROFILE_PATH}?tab=${t.key}` }))} active={tab} />
          <ProfileTab key={tab} user={user} tab={tab} account={account} />
        </section>
      </TeamWorkspace>
    </SettingsShell>
  );
}

/** Only the active section's data is loaded. */
async function ProfileTab({ user, tab, account }: { user: AuthUser; tab: Tab; account: MyAccount }) {
  switch (tab) {
    case "security":
      return (
        <div className="flex flex-col gap-6">
          <section aria-label="Change password" className="flex flex-col gap-3">
            <h3 className="text-[15px] font-medium">Change password</h3>
            <ChangePasswordForm />
          </section>
          <SignOutEverywhere account={account} />
        </div>
      );
    case "access":
      return <MyAccess access={user.access} firstName={firstNameOf(user.name)} />;
    case "clinical":
      return <ClinicalProfileCard view={await getClinicalProfile(user, user.id)} />;
    case "hours": {
      const [clinical, schedule, hours] = await Promise.all([getClinicalProfile(user, user.id), getSchedule(user, user.id), clinicHours(user.clinicId)]);
      if (!clinical.profile) {
        return <p className="rounded-2xl bg-[#F4F6F9] px-4 py-3 text-sm text-[#46566B]">Set up your clinical profile first; working hours apply once you take appointments.</p>;
      }
      return <WorkingHoursCard userId={user.id} firstName={firstNameOf(user.name)} view={schedule} clinicHours={hours} />;
    }
    default:
      return (
        <ProfileDetails
          name={user.name}
          email={user.email}
          roleLabel={ROLE_LABELS[user.role]}
          account={account}
        />
      );
  }
}

