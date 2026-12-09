import type { Metadata } from "next";
import { NotificationCentre } from "@/features/notifications/components/notification-centre";
import { NotificationPreferences } from "@/features/notifications/components/notification-preferences";
import { SettingsShell } from "@/features/settings/components/settings-shell";
import { getNotificationPreferences } from "@backend/features/notifications/notifications.service";
import { requirePageUser } from "@backend/lib/authorization";

export const metadata: Metadata = { title: "Notifications" };

/** Every signed-in user has their own notifications; no module permission is needed to see your own. */
export default async function NotificationSettingsPage() {
  const user = await requirePageUser();
  const preferences = await getNotificationPreferences(user);
  return (
    <SettingsShell>
      <section className="glass-card flex flex-col gap-0.5 rounded-[24px] px-5 py-4">
        <h2 className="text-xl font-normal">Notifications</h2>
        <p className="text-[13px] text-[#46566B]">Every request, reminder and alert meant for you. Open, mark read or archive them, and choose how you are told.</p>
      </section>
      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_360px]">
        <NotificationCentre />
        <NotificationPreferences initial={preferences} />
      </div>
    </SettingsShell>
  );
}
