import type { ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { IdleSignOut } from "@/components/layout/idle-sign-out";
import { TopBar } from "@/components/layout/top-bar";
import { ServiceUnavailable } from "@/components/shared/service-unavailable";
import { NAV_MODULES } from "@/config/navigation";
import { outfit } from "@/lib/fonts";
import { cn } from "@/lib/utils";
import { ROLE_LABELS } from "@backend/config/permissions";
import { SECURITY } from "@backend/config/security";
import {
  can,
  requirePageUser,
  type AuthUser,
} from "@backend/lib/authorization";
import { normalizeError } from "@backend/lib/errors/api-error-handler";
import { showsFrontDeskRail } from "@/features/dashboard/front-desk-access";
import { getMyPhoto } from "@backend/features/auth/auth.service";
import { miaStatus } from "@backend/features/crwdforce/crwdforce.service";
import { getNavBadges } from "@backend/features/dashboard/dashboard.service";

export default async function DashboardLayout({
  children,
  rail,
}: {
  children: ReactNode;
  rail: ReactNode;
}) {
  let user: AuthUser;
  try {
    user = await requirePageUser();
  } catch (error) {
    unstable_rethrow(error);
    if (normalizeError(error).code === "DATABASE_ERROR")
      return <ServiceUnavailable />;
    throw error;
  }

  const visibleKeys = NAV_MODULES.filter(
    (m) => !m.permission || can(user, m.permission),
  ).map((m) => m.key);
  // Settings already contains My profile; the stand-alone entry is for everyone else.
  const allowedKeys = visibleKeys.includes("settings")
    ? visibleKeys.filter((k) => k !== "profile")
    : visibleKeys;
  const roleLabel = ROLE_LABELS[user.role];
  const [photo, badges] = await Promise.all([
    getMyPhoto(user),
    getNavBadges(user),
  ]);

  return (
    <div
      className={cn(
        outfit.className,
        "app-bg flex min-h-dvh gap-4 p-3 text-[#0E2A47] sm:p-3.5",
        // A page marked data-fills-viewport fits the window and scrolls inside itself instead of the page growing.
        "inbox:has-[[data-fills-viewport]]:h-dvh inbox:has-[[data-fills-viewport]]:overflow-hidden workspace:has-[[data-fills-viewport=workspace]]:h-dvh workspace:has-[[data-fills-viewport=workspace]]:overflow-hidden",
      )}
    >
      {user.idleSignOut ? (
        <IdleSignOut minutes={SECURITY.idleSignOut.minutes} />
      ) : null}
      <AppSidebar
        allowedKeys={allowedKeys}
        userName={user.name}
        roleLabel={roleLabel}
        photo={photo}
        panel={rail}
        badges={badges}
        panelPaths={[
          "/crwdforce",
          ...(showsFrontDeskRail(user) ? ["/dashboard"] : []),
        ]}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-4 px-0 pb-[calc(88px+env(safe-area-inset-bottom))] sm:px-1 md:pb-6 has-[[data-hides-phone-nav]]:pb-[calc(24px+env(safe-area-inset-bottom))] inbox:has-[[data-fills-viewport]]:min-h-0 inbox:has-[[data-fills-viewport]]:pb-0 workspace:has-[[data-fills-viewport=workspace]]:min-h-0 workspace:has-[[data-fills-viewport=workspace]]:pb-0">
        <TopBar
          userName={user.name}
          roleLabel={roleLabel}
          photo={photo}
          miaConnected={
            can(user, "crwdforce.read") ? miaStatus().connected : null
          }
        />
        <main className="motion-page min-w-0 inbox:has-[[data-fills-viewport]]:flex inbox:has-[[data-fills-viewport]]:min-h-0 inbox:has-[[data-fills-viewport]]:flex-1 inbox:has-[[data-fills-viewport]]:flex-col workspace:has-[[data-fills-viewport=workspace]]:flex workspace:has-[[data-fills-viewport=workspace]]:min-h-0 workspace:has-[[data-fills-viewport=workspace]]:flex-1 workspace:has-[[data-fills-viewport=workspace]]:flex-col">
          {children}
        </main>
      </div>
    </div>
  );
}
