import "server-only";
import { randomUUID } from "node:crypto";
import { activeStaffAccess, type StaffAccess } from "@backend/features/users/staff.service";
import type { AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { logger } from "@backend/lib/logging/logger";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { visibleRowIds, type Viewer } from "./notification-access";
import { processEmailOutbox } from "./notification-email";
import { CATEGORY_INFO, NOTIFICATION_EVENTS, type EventDefinition, type NotificationPayload, type NotificationType } from "./notification-events";
import { signal } from "./notification-hub";
import { notificationsRepository, type NotificationRow } from "./notifications.repository";
import { archiveSchema, idSchema, listQuerySchema, markReadSchema, preferenceSchema, type ArchiveInput, type ListQuery, type PreferenceInput } from "./notifications.schema";
import { VISIBLE_CATEGORIES, type NotificationCategory, type NotificationDto, type NotificationPage, type NotificationPreferenceDto, type NotificationPriority } from "./notifications.types";

const DAY_MS = 86_400_000;
/** Unread rows looked at for the badge; the badge shows "99+" well before this. */
const UNREAD_SCAN_CAP = 500;
const MAX_PAGE_ROUNDS = 4;

// ─── Delivery ────────────────────────────────────────────────────────────────

interface Origin {
  clinicId: string;
  actorId: string | null;
}

/**
 * Collects the notifications raised during one change and signals open streams only after the
 * change has committed. Usage:
 *   const outbox = new NotificationOutbox();
 *   await prisma.$transaction(async (tx) => { …; await outbox.notify(tx, "lead.assigned", {...}, origin) });
 *   outbox.publish();
 * Rows are written inside the caller's transaction, so they exist exactly when the change does.
 */
export class NotificationOutbox {
  private readonly touched = new Set<string>();
  private emails = false;

  async notify<T extends NotificationType>(tx: TransactionClient, type: T, payload: NotificationPayload<T>, origin: Origin): Promise<void> {
    try {
      const { recipients, email } = await deliver(tx, type, payload, origin);
      recipients.forEach((id) => this.touched.add(id));
      this.emails ||= email;
    } catch (error) {
      // A notification must never undo the change that raised it; the failure is logged instead.
      logger.error("notifications.deliver_failed", { type, error: error instanceof Error ? error.message : String(error) });
    }
  }

  /** Marks open notices of `types` about a record as read for everyone, e.g. call reminders once the call is logged. */
  async resolve(tx: TransactionClient, clinicId: string, entityType: string, entityId: string, types: NotificationType[]): Promise<void> {
    try {
      const affected = await notificationsRepository.recipientsOf(clinicId, entityType, entityId, types, tx);
      if (!affected.length) return;
      await notificationsRepository.resolve(clinicId, entityType, entityId, types, tx);
      affected.forEach((r) => this.touched.add(r.recipientId));
    } catch (error) {
      logger.error("notifications.resolve_failed", { types, error: error instanceof Error ? error.message : String(error) });
    }
  }

  /** Call after the transaction has committed. */
  publish(): void {
    signal(this.touched);
    if (this.emails) void processEmailOutbox().catch((error) => logger.error("notifications.email_outbox_failed", { error: error instanceof Error ? error.message : String(error) }));
    this.touched.clear();
    this.emails = false;
  }
}

/** One-off delivery outside a business transaction (e.g. after sign-out everywhere). */
export async function notifyNow<T extends NotificationType>(type: T, payload: NotificationPayload<T>, origin: Origin): Promise<void> {
  const outbox = new NotificationOutbox();
  await outbox.notify(prisma, type, payload, origin);
  outbox.publish();
}

async function deliver<T extends NotificationType>(tx: TransactionClient, type: T, payload: NotificationPayload<T>, origin: Origin) {
  const event: EventDefinition<NotificationPayload<T>> = NOTIFICATION_EVENTS[type];
  let staff: Promise<StaffAccess[]> | undefined;
  const loadStaff = () => (staff ??= activeStaffAccess(origin.clinicId, tx));

  const wanted = new Set(await event.recipients(payload, { ...origin, staff: loadStaff }));
  // Ordinary actions don't notify the person who did them; security notices about their own account do.
  if (!event.mandatory && origin.actorId) wanted.delete(origin.actorId);
  if (!wanted.size) return { recipients: [], email: false };

  // Only active staff of this clinic, and only those who may see this notice right now.
  const rendered = event.render(payload);
  const candidates = (await loadStaff()).filter((s) => wanted.has(s.id));
  const recipients: StaffAccess[] = [];
  for (const person of candidates) {
    const probe = { id: person.id, recipientId: person.id, clinicId: origin.clinicId, requiredPermission: event.permission, entityType: event.entity, entityId: rendered.entityId, assigneeBound: event.assigneeBound ?? false };
    if ((await visibleRowIds(person, [probe], tx)).has(person.id)) recipients.push(person);
  }
  if (!recipients.length) return { recipients: [], email: false };

  const prefs = new Map((await notificationsRepository.preferencesFor(recipients.map((r) => r.id), event.category, tx)).map((p) => [p.userId, p]));
  const now = new Date();
  const priority: NotificationPriority = event.priority(payload);
  const delivered: string[] = [];
  let email = false;

  for (const person of recipients) {
    const pref = prefs.get(person.id);
    const inApp = event.mandatory || (pref?.inApp ?? true);
    const wantsEmail = Boolean(person.email) && (event.mandatory || (pref?.email ?? false));
    if (!inApp && !wantsEmail) continue;

    const content = { title: rendered.title, body: rendered.body, link: rendered.link, priority };
    if (event.collapse && rendered.entityId) {
      const open = await notificationsRepository.findCollapsible(person.id, type, rendered.entityId, tx);
      if (open) {
        await notificationsRepository.refresh(open.id, { ...content, createdAt: now }, tx);
        delivered.push(person.id);
        continue;
      }
    }
    await notificationsRepository.createMany(
      [
        {
          clinicId: origin.clinicId,
          recipientId: person.id,
          actorId: origin.actorId,
          type,
          category: event.category,
          ...content,
          entityType: event.entity,
          entityId: rendered.entityId,
          requiredPermission: event.permission,
          assigneeBound: event.assigneeBound ?? false,
          dedupeKey: event.dedupeKey?.(payload) ?? `${type}:${rendered.entityId ?? "-"}:${randomUUID()}`,
          createdAt: now,
          // In-app turned off: kept out of the inbox (archived) but still tracked for its email.
          archivedAt: inApp ? null : now,
          readAt: inApp ? null : now,
          expiresAt: event.expiresInDays ? new Date(now.getTime() + event.expiresInDays * DAY_MS) : null,
          emailStatus: wantsEmail ? "pending" : "none",
          emailNextAt: wantsEmail ? now : null,
        },
      ],
      tx,
    );
    delivered.push(person.id);
    email ||= wantsEmail;
  }
  return { recipients: delivered, email };
}

// ─── Inbox (always the signed-in user's own, filtered by current access) ─────

const viewerOf = (user: AuthUser): Viewer => ({ id: user.id, clinicId: user.clinicId, role: user.role, permissions: user.permissions });

const toDto = (r: NotificationRow): NotificationDto => ({
  id: r.id,
  type: r.type,
  category: r.category as NotificationCategory,
  priority: r.priority as NotificationPriority,
  title: r.title,
  body: r.body,
  link: r.link,
  createdAt: r.createdAt,
  read: r.readAt !== null,
  archived: r.archivedAt !== null,
});

const cursorOf = (r: NotificationRow) => `${r.createdAt.getTime()}.${r.id}`;
function parseCursor(cursor: string | undefined) {
  if (!cursor) return undefined;
  const [ms, id] = cursor.split(".");
  return { createdAt: new Date(Number(ms)), id };
}

/** A page of the user's notifications they may still see; hidden ones are skipped, not counted. */
export async function listNotifications(user: AuthUser, input: ListQuery = {}): Promise<NotificationPage> {
  const query = listQuerySchema.parse(input);
  const viewer = viewerOf(user);
  const items: NotificationRow[] = [];
  let before = parseCursor(query.cursor);
  let exhausted = false;
  for (let round = 0; round < MAX_PAGE_ROUNDS && items.length < query.limit && !exhausted; round++) {
    const take = (query.limit - items.length) * 2;
    const rows = await notificationsRepository.page(user.id, user.clinicId, { status: query.status, category: query.category, before }, take);
    exhausted = rows.length < take;
    if (!rows.length) break;
    const visible = await visibleRowIds(viewer, rows);
    items.push(...rows.filter((r) => visible.has(r.id)));
    const last = rows[rows.length - 1];
    before = { createdAt: last.createdAt, id: last.id };
  }
  const page = items.slice(0, query.limit);
  const more = items.length > query.limit || !exhausted;
  return { items: page.map(toDto), nextCursor: more && page.length ? cursorOf(page[page.length - 1]) : null };
}

/** Unread notifications the user may see right now, and when the newest arrived (to know when to refresh lists). */
export async function getUnreadSummary(user: Pick<AuthUser, "id" | "clinicId" | "role" | "permissions">): Promise<{ unread: number; latest: string | null }> {
  const rows = await notificationsRepository.unread(user.id, user.clinicId, UNREAD_SCAN_CAP);
  const visible = await visibleRowIds(user, rows);
  const newest = rows.find((r) => visible.has(r.id));
  return { unread: visible.size, latest: newest ? `${newest.createdAt.getTime()}.${newest.id}` : null };
}

/** Opens one notification: marks it read and returns where to go. Hidden or someone else's → not found. */
export async function openNotification(user: AuthUser, rawId: unknown): Promise<{ link: string | null }> {
  const id = idSchema.parse(rawId);
  const row = await notificationsRepository.findOwn(user.id, user.clinicId, id);
  if (!row || !(await visibleRowIds(viewerOf(user), [row])).has(row.id)) throw Errors.notFound("notification");
  if (!row.readAt) {
    await notificationsRepository.markRead(user.id, user.clinicId, [row.id]);
    signal([user.id]);
  }
  return { link: row.link };
}

/** Marks the user's own notifications read; ids that aren't theirs simply match nothing. */
export async function markNotificationsRead(user: AuthUser, input: unknown): Promise<{ updated: number }> {
  const ids = markReadSchema.parse(input);
  const { count } = await notificationsRepository.markRead(user.id, user.clinicId, ids);
  if (count) signal([user.id]);
  return { updated: count };
}

export async function archiveNotifications(user: AuthUser, input: ArchiveInput): Promise<{ updated: number }> {
  const { ids, archived } = archiveSchema.parse(input);
  const { count } = await notificationsRepository.setArchived(user.id, user.clinicId, ids, archived);
  if (count) signal([user.id]);
  return { updated: count };
}

// ─── Preferences ─────────────────────────────────────────────────────────────

export async function getNotificationPreferences(user: AuthUser): Promise<NotificationPreferenceDto[]> {
  const saved = new Map((await notificationsRepository.preferences(user.id)).map((p) => [p.category, p]));
  return VISIBLE_CATEGORIES.map((category) => {
    const info = CATEGORY_INFO[category];
    const row = saved.get(category);
    return { category, label: info.label, description: info.description, mandatory: info.mandatory, inApp: info.mandatory || (row?.inApp ?? true), email: info.mandatory || (row?.email ?? false) };
  });
}

export async function saveNotificationPreference(user: AuthUser, input: PreferenceInput): Promise<void> {
  const data = preferenceSchema.parse(input);
  if (CATEGORY_INFO[data.category].mandatory) throw Errors.forbidden("Security notifications can't be turned off.");
  await notificationsRepository.savePreference(user.id, data.category, { inApp: data.inApp, email: data.email });
}
