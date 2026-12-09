import type { ReactNode } from "react";
import { can, requirePageUser } from "@backend/lib/authorization";
import { SettingsNav } from "./settings-nav";
import { SETTINGS_SECTIONS } from "./settings-sections";

interface SettingsShellProps {
  actions?: ReactNode;
  children: ReactNode;
}

/** Shared frame for every settings page: title row, the sections this person may open, and content. */
export async function SettingsShell({ actions, children }: SettingsShellProps) {
  const user = await requirePageUser();
  const sections = SETTINGS_SECTIONS.filter((s) => !s.permission || can(user, s.permission)).map((s) => ({ title: s.title, description: s.description, href: s.href, mia: s.mia }));
  // Without Settings access the area only holds the person's own account pages.
  const clinicSettings = can(user, "settings.read");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-tight font-normal tracking-[-0.01em] sm:text-[34px]">{clinicSettings ? "Settings" : "My account"}</h1>
          <p className="text-[13px] text-[#5E6B7E]">
            {clinicSettings ? "Clinic profile, team access, your notifications and connected apps" : "Your profile, notifications, password and access"}
          </p>
        </div>
        {actions}
      </div>
      {sections.length > 1 ? (
        <div className="grid gap-4 xl:grid-cols-[272px_minmax(0,1fr)] xl:items-start">
          <SettingsNav sections={sections} />
          <div className="flex min-w-0 flex-col gap-4">{children}</div>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-4">{children}</div>
      )}
    </div>
  );
}
