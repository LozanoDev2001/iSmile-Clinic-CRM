import "server-only";
import type { Prisma } from "@backend/generated/prisma/client";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import type { NotificationCategory } from "./notifications.types";

/** The columns the access gate needs, plus what the list shows. */
export const notificationSelect = {
  id: true,
  recipientId: true,
  clinicId: true,
  requiredPermission: true,
  entityType: true,
  entityId: true,
  assigneeBound: true,
  type: true,
  category: true,
  priority: true,
  title: true,
  body: true,
  link: true,
  createdAt: true,
  readAt: true,
  archivedAt: true,
} satisfies Prisma.NotificationSelect;

export type NotificationRow = Prisma.NotificationGetPayload<{ select: typeof notificationSelect }>;

export type InboxStatus = "all" | "unread" | "archived";

/** Every query is pinned to one recipient in one clinic; there is no "any user's notifications" query. */
const own = (recipientId: string, clinicId: string) => ({ recipientId, clinicId });

export const notificationsRepository = {
  page(
    recipientId: string,
    clinicId: string,
    filter: { status: InboxStatus; category?: NotificationCategory; before?: { createdAt: Date; id: string } },
    take: number,
  ) {
    const { status, category, before } = filter;
    return prisma.notification.findMany({
      where: {
        AND: [
          own(recipientId, clinicId),
          { archivedAt: status === "archived" ? { not: null } : null },
          status === "unread" ? { readAt: null } : {},
          category ? { category } : {},
          before ? { OR: [{ createdAt: { lt: before.createdAt } }, { createdAt: before.createdAt, id: { lt: before.id } }] } : {},
          { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        ],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
      select: notificationSelect,
    });
  },

  /** Unread, unarchived and unexpired rows (newest first, capped) for the badge count. */
  unread(recipientId: string, clinicId: string, cap: number) {
    return prisma.notification.findMany({
      where: { ...own(recipientId, clinicId), readAt: null, archivedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      orderBy: { createdAt: "desc" },
      take: cap,
      select: notificationSelect,
    });
  },

  findOwn(recipientId: string, clinicId: string, id: string) {
    return prisma.notification.findFirst({ where: { ...own(recipientId, clinicId), id }, select: notificationSelect });
  },

  markRead(recipientId: string, clinicId: string, ids: string[] | "all") {
    return prisma.notification.updateMany({
      where: { ...own(recipientId, clinicId), readAt: null, ...(ids === "all" ? { archivedAt: null } : { id: { in: ids } }) },
      data: { readAt: new Date() },
    });
  },

  setArchived(recipientId: string, clinicId: string, ids: string[], archived: boolean) {
    return prisma.notification.updateMany({
      where: { ...own(recipientId, clinicId), id: { in: ids } },
      data: archived ? { archivedAt: new Date(), readAt: new Date() } : { archivedAt: null },
    });
  },

  /** Insert rows; a repeated dedupe key for the same recipient is skipped by the unique index. */
  createMany(rows: Prisma.NotificationCreateManyInput[], tx: TransactionClient) {
    return tx.notification.createMany({ data: rows, skipDuplicates: true });
  },

  /** The open, unread notice of `type` about one record for one person, to refresh instead of repeating. */
  findCollapsible(recipientId: string, type: string, entityId: string, tx: TransactionClient) {
    return tx.notification.findFirst({ where: { recipientId, type, entityId, readAt: null, archivedAt: null }, select: { id: true } });
  },

  refresh(id: string, data: Prisma.NotificationUpdateInput, tx: TransactionClient) {
    return tx.notification.update({ where: { id }, data, select: { id: true } });
  },

  /** Marks every person's open notices of these types about a record as read, e.g. reminders once a call is logged. */
  resolve(clinicId: string, entityType: string, entityId: string, types: string[], tx: TransactionClient) {
    return tx.notification.updateMany({ where: { clinicId, entityType, entityId, type: { in: types }, readAt: null }, data: { readAt: new Date() } });
  },

  recipientsOf(clinicId: string, entityType: string, entityId: string, types: string[], tx: TransactionClient) {
    return tx.notification.findMany({ where: { clinicId, entityType, entityId, type: { in: types }, readAt: null }, select: { recipientId: true }, distinct: ["recipientId"] });
  },

  preferences(userId: string, tx: TransactionClient = prisma) {
    return tx.notificationPreference.findMany({ where: { userId }, select: { category: true, inApp: true, email: true } });
  },

  preferencesFor(userIds: string[], category: string, tx: TransactionClient) {
    return tx.notificationPreference.findMany({ where: { userId: { in: userIds }, category }, select: { userId: true, inApp: true, email: true } });
  },

  savePreference(userId: string, category: string, data: { inApp: boolean; email: boolean }) {
    return prisma.notificationPreference.upsert({ where: { userId_category: { userId, category } }, create: { userId, category, ...data }, update: data });
  },

  // ─── Email outbox (scheduler) ──────────────────────────────────────────────

  /** Puts emails stuck in "sending" (the server stopped mid-send) back in the queue. */
  releaseStuckEmails(olderThan: Date) {
    return prisma.notification.updateMany({ where: { emailStatus: "sending", emailClaimedAt: { lt: olderThan } }, data: { emailStatus: "pending" } });
  },

  dueEmails(now: Date, take: number) {
    return prisma.notification.findMany({
      where: { emailStatus: "pending", emailNextAt: { lte: now } },
      orderBy: { emailNextAt: "asc" },
      take,
      select: { ...notificationSelect, emailAttempts: true, recipient: { select: { email: true } } },
    });
  },

  /** Claims one email for this worker; false when another run already took it. */
  async claimEmail(id: string, now: Date) {
    const { count } = await prisma.notification.updateMany({ where: { id, emailStatus: "pending" }, data: { emailStatus: "sending", emailClaimedAt: now } });
    return count === 1;
  },

  finishEmail(id: string, data: Prisma.NotificationUpdateInput) {
    return prisma.notification.update({ where: { id }, data, select: { id: true } });
  },

  // ─── Retention (scheduler) ─────────────────────────────────────────────────

  /** Deletes notices read before `readBefore` or expired, except emails still waiting to go out. Audit logs are a separate table and untouched. */
  purge(readBefore: Date, now: Date) {
    return prisma.notification.deleteMany({
      where: { emailStatus: { notIn: ["pending", "sending"] }, OR: [{ readAt: { lt: readBefore } }, { expiresAt: { lt: now } }] },
    });
  },
};
