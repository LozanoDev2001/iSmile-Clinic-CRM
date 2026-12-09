import { BILLING_ENABLED } from "@backend/config/features";

export const NOTIFICATION_CATEGORIES = ["approvals", "leads", "schedule", "messages", "billing", "team", "security"] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];
// Approvals and billing only carry invoice and payment events, so they are hidden while billing is off.
const BILLING_CATEGORIES: readonly NotificationCategory[] = ["approvals", "billing"];
export const VISIBLE_CATEGORIES = NOTIFICATION_CATEGORIES.filter((c) => BILLING_ENABLED || !BILLING_CATEGORIES.includes(c));

export const NOTIFICATION_PRIORITIES = ["low", "normal", "high"] as const;
export type NotificationPriority = (typeof NOTIFICATION_PRIORITIES)[number];

/** What the bell and the notification centre receive; only rows the viewer may see right now. */
export interface NotificationDto {
  id: string;
  type: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: Date;
  read: boolean;
  archived: boolean;
}

export interface NotificationPage {
  items: NotificationDto[];
  /** Pass back as `cursor` for the next page; null when there are no more. */
  nextCursor: string | null;
}

export interface NotificationPreferenceDto {
  category: NotificationCategory;
  label: string;
  description: string;
  inApp: boolean;
  email: boolean;
  /** Security notices can't be switched off. */
  mandatory: boolean;
}
