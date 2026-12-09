"use server";

import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import {
  archiveNotifications,
  getNotificationPreferences,
  getUnreadSummary,
  listNotifications,
  markNotificationsRead,
  openNotification,
  saveNotificationPreference,
} from "./notifications.service";
import type { ArchiveInput, ListQuery, PreferenceInput } from "./notifications.schema";
import type { NotificationPage, NotificationPreferenceDto } from "./notifications.types";

// Every action works on the signed-in user's own notifications; no user or clinic ID is accepted from the client.

export async function listNotificationsAction(query: ListQuery): Promise<ActionResult<NotificationPage>> {
  return runAction(async () => listNotifications(await requireAuth(), query));
}

export async function getUnreadSummaryAction(): Promise<ActionResult<{ unread: number; latest: string | null }>> {
  return runAction(async () => getUnreadSummary(await requireAuth()));
}

export async function openNotificationAction(id: string): Promise<ActionResult<{ link: string | null }>> {
  return runAction(async () => openNotification(await requireAuth(), id));
}

export async function markNotificationsReadAction(ids: string[] | "all"): Promise<ActionResult<{ updated: number }>> {
  return runAction(async () => markNotificationsRead(await requireAuth(), ids));
}

export async function archiveNotificationsAction(input: ArchiveInput): Promise<ActionResult<{ updated: number }>> {
  return runAction(async () => archiveNotifications(await requireAuth(), input));
}

export async function getNotificationPreferencesAction(): Promise<ActionResult<NotificationPreferenceDto[]>> {
  return runAction(async () => getNotificationPreferences(await requireAuth()));
}

export async function saveNotificationPreferenceAction(input: PreferenceInput): Promise<ActionResult> {
  return runAction(async () => {
    await saveNotificationPreference(await requireAuth(), input);
    return undefined;
  }, "Preference saved.");
}
