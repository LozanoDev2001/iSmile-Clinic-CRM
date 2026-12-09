import type { PrismaClient, Prisma } from "../src/generated/prisma/client";
import { NOTIFICATION_EVENTS, type EventDefinition, type NotificationPayloads, type NotificationType } from "../src/features/notifications/notification-events";
import { toStaffAccess, type StaffAccess } from "../src/features/users/staff-access";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Older demo notices start out read, so the bell shows both states. */
const READ_AFTER_MINUTES = 6 * 60;
/** Channel names as the inbox shows them. */
const CHANNEL_NAMES: Record<string, string> = { messenger: "Messenger", instagram: "Instagram", whatsapp: "WhatsApp", viber: "Viber", sms: "SMS", email: "Email" };

interface SeedEvent<T extends NotificationType> {
  type: T;
  payload: NotificationPayloads[T];
  actorId: string | null;
  minutesAgo: number;
}
type AnySeedEvent = { [T in NotificationType]: SeedEvent<T> }[NotificationType];

async function activeStaff(prisma: PrismaClient, clinicId: string): Promise<StaffAccess[]> {
  const rows = await prisma.user.findMany({
    where: { clinicId, status: "active" },
    select: {
      id: true,
      fullName: true,
      email: true,
      userRoles: { take: 1, select: { role: { select: { code: true, rolePermissions: { select: { permission: { select: { resource: true, action: true } } } } } } } },
      userPermissionOverrides: { select: { decision: true, permission: { select: { resource: true, action: true } } } },
    },
  });
  return rows.flatMap((u) => toStaffAccess(u, clinicId) ?? []);
}

/**
 * Turns one event into notification rows with the app's own rules: the registry picks the recipients,
 * the person who acted is left out (unless it's a security notice), and only staff holding the event's
 * permission get it. Seeded notices are never emailed.
 */
async function rowsFor(event: AnySeedEvent, clinicId: string, staff: StaffAccess[], now: number): Promise<Prisma.NotificationCreateManyInput[]> {
  const def = NOTIFICATION_EVENTS[event.type] as EventDefinition<typeof event.payload>;
  const wanted = new Set(await def.recipients(event.payload, { clinicId, actorId: event.actorId, staff: async () => staff }));
  if (!def.mandatory && event.actorId) wanted.delete(event.actorId);
  const rendered = def.render(event.payload);
  const createdAt = new Date(now - event.minutesAgo * MINUTE);
  return staff
    .filter((s) => wanted.has(s.id) && (def.permission === null || s.permissions.includes(def.permission)))
    .map((s) => ({
      clinicId,
      recipientId: s.id,
      actorId: event.actorId,
      type: event.type,
      category: def.category,
      priority: def.priority(event.payload),
      title: rendered.title,
      body: rendered.body,
      link: rendered.link,
      entityType: def.entity,
      entityId: rendered.entityId,
      requiredPermission: def.permission,
      assigneeBound: def.assigneeBound ?? false,
      dedupeKey: def.dedupeKey?.(event.payload) ?? `seed:${event.type}:${rendered.entityId ?? "-"}`,
      createdAt,
      readAt: event.minutesAgo >= READ_AFTER_MINUTES ? new Date(createdAt.getTime() + 30 * MINUTE) : null,
      expiresAt: def.expiresInDays ? new Date(now + def.expiresInDays * DAY) : null,
      emailStatus: "none",
    }));
}

/**
 * Demo notifications drawn from the seeded leads and inbox, so each person sees what their role would
 * really receive: lead assignments and call reminders for the receptionist, hot unassigned leads for
 * everyone who can assign them, new patient messages for the chat's assignee. Nothing is invented: no
 * fake security alerts, and roles whose events need records the seed doesn't create (appointments,
 * invoices) get none. Safe to re-run: each notice has a fixed key per person.
 */
export async function seedNotifications(prisma: PrismaClient, clinicId: string, actor: { id: string; name: string }) {
  const actorId = actor.id;
  const now = Date.now();
  const staff = await activeStaff(prisma, clinicId);
  const events: AnySeedEvent[] = [];

  const leads = await prisma.lead.findMany({
    where: { clinicId, status: "open" },
    orderBy: { createdAt: "asc" },
    select: { id: true, hot: true, assignedToId: true, nextActionAt: true, contact: { select: { fullName: true } }, source: { select: { name: true } } },
  });
  leads.forEach((lead, i) => {
    const minutesAgo = 20 + i * 75;
    if (lead.assignedToId) {
      events.push({ type: "lead.assigned", payload: { leadId: lead.id, leadName: lead.contact.fullName, assigneeId: lead.assignedToId, hot: lead.hot, actorName: actor.name }, actorId, minutesAgo });
      if (lead.nextActionAt) events.push({ type: "lead.call_due", payload: { leadId: lead.id, leadName: lead.contact.fullName, assigneeId: lead.assignedToId, dueAt: lead.nextActionAt }, actorId: null, minutesAgo: Math.max(5, minutesAgo - 10) });
    } else if (lead.hot) {
      events.push({ type: "lead.hot_unassigned", payload: { leadId: lead.id, sourceName: lead.source?.name ?? null }, actorId: null, minutesAgo });
    }
  });

  const conversations = await prisma.conversation.findMany({
    where: { clinicId, status: "open", assignedToId: { not: null } },
    select: { id: true, channel: true, assignedToId: true, contact: { select: { fullName: true } }, messages: { orderBy: { sentAt: "desc" }, take: 1, select: { direction: true, sentAt: true } } },
  });
  for (const c of conversations) {
    const last = c.messages[0];
    if (last?.direction !== "in") continue;
    const channel = CHANNEL_NAMES[c.channel] ?? c.channel;
    events.push({ type: "message.received", payload: { conversationId: c.id, contactName: c.contact.fullName, channel, assigneeId: c.assignedToId }, actorId: null, minutesAgo: Math.max(1, Math.round((now - last.sentAt.getTime()) / MINUTE)) });
  }

  const rows = (await Promise.all(events.map((e) => rowsFor(e, clinicId, staff, now)))).flat();
  const { count } = await prisma.notification.createMany({ data: rows, skipDuplicates: true });
  return count;
}
