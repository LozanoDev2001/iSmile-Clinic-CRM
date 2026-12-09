import type { NotificationCategory, NotificationPriority } from "@backend/features/notifications/notifications.types";

export const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  approvals: "Approvals",
  leads: "Leads",
  schedule: "Schedule",
  messages: "Messages",
  billing: "Billing",
  team: "Team",
  security: "Security",
};

export const PRIORITY_DOT: Record<NotificationPriority, string> = {
  high: "bg-[#D9483B]",
  normal: "bg-[#1D5296]",
  low: "bg-[#A9B6C6]",
};

export const PRIORITY_LABEL: Record<NotificationPriority, string> = { high: "High priority", normal: "Normal priority", low: "Low priority" };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const dateLabel = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "Asia/Manila" });

/** "just now", "5 minutes ago", "yesterday", then a date after a week. */
export function relativeTime(date: Date, now = Date.now()): string {
  const diff = now - date.getTime();
  if (diff < MINUTE) return "just now";
  if (diff < HOUR) return relative.format(-Math.floor(diff / MINUTE), "minute");
  if (diff < DAY) return relative.format(-Math.floor(diff / HOUR), "hour");
  if (diff < 7 * DAY) return relative.format(-Math.floor(diff / DAY), "day");
  return dateLabel.format(date);
}

export const badgeText = (n: number) => (n > 99 ? "99+" : String(n));
