import { redirect } from "next/navigation";

// The notification centre now lives in Settings › Notifications.
export default function NotificationsPage() {
  redirect("/settings/notifications");
}
