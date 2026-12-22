import "server-only";
import { addDays, clinicToday } from "@backend/config/clinic";
import { env } from "@backend/lib/env";
import { logger } from "@backend/lib/logging/logger";
import { prisma } from "@backend/lib/prisma";
import { runBirthdayGreetings } from "@backend/features/messaging/messaging.service";
import { processEmailOutbox } from "./notification-email";
import { notificationsRepository } from "./notifications.repository";
import { NotificationOutbox } from "./notifications.service";
import { BILLING_ENABLED } from "@backend/config/features";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const TICK_MS = MINUTE_MS;
const PURGE_EVERY_MS = 60 * MINUTE_MS;
/** A call counts as "due" from this long before its time… */
const DUE_AHEAD_MS = 15 * MINUTE_MS;
/** …and as "overdue" once this long has passed without it being logged. */
const OVERDUE_AFTER_MS = 30 * MINUTE_MS;
/** Older missed calls are left to the board; this avoids a burst after a long outage. */
const LOOKBACK_MS = 7 * DAY_MS;
const INSTALMENT_LOOKBACK_DAYS = 60;
// Due dates are stored as plain dates (UTC midnight).
const dateOnly = (day: string) => new Date(`${day}T00:00:00Z`);

/**
 * Lead call reminders. The scan is driven by the leads table, not by timers held in memory, so a
 * restart loses nothing: the next tick finds the same calls. Each reminder's dedupe key includes the
 * call time, so a call reminds once as due and at most once as overdue, however many runs or servers
 * see it; a rescheduled call gets its own reminders. Only open leads still assigned are considered,
 * and delivery re-checks that the assignee is active and may see the lead.
 */
export async function runLeadReminders(now = new Date()): Promise<number> {
  const leads = await prisma.lead.findMany({
    where: { status: "open", assignedToId: { not: null }, nextActionAt: { gte: new Date(now.getTime() - LOOKBACK_MS), lte: new Date(now.getTime() + DUE_AHEAD_MS) } },
    select: { id: true, clinicId: true, assignedToId: true, nextActionAt: true, contact: { select: { fullName: true } } },
  });
  const outbox = new NotificationOutbox();
  for (const lead of leads) {
    const dueAt = lead.nextActionAt as Date;
    const overdue = now.getTime() - dueAt.getTime() >= OVERDUE_AFTER_MS;
    const payload = { leadId: lead.id, leadName: lead.contact.fullName, assigneeId: lead.assignedToId as string, dueAt };
    await outbox.notify(prisma, overdue ? "lead.call_overdue" : "lead.call_due", payload, { clinicId: lead.clinicId, actorId: null });
  }
  outbox.publish();
  return leads.length;
}

/** Plan instalments past their due date and still unpaid: one notice per instalment, ever. */
export async function runInstalmentReminders(today = clinicToday()): Promise<number> {
  if (!BILLING_ENABLED) return 0;
  const rows = await prisma.paymentInstallment.findMany({
    where: { status: "due", dueOn: { lt: dateOnly(today), gte: dateOnly(addDays(today, -INSTALMENT_LOOKBACK_DAYS)) }, plan: { status: "active" } },
    select: { id: true, dueOn: true, plan: { select: { id: true, clinicId: true, patient: { select: { contact: { select: { fullName: true } } } } } } },
  });
  const outbox = new NotificationOutbox();
  for (const row of rows) {
    await outbox.notify(prisma, "installment.overdue", { installmentId: row.id, planId: row.plan.id, patientName: row.plan.patient.contact.fullName, dueOn: row.dueOn }, { clinicId: row.plan.clinicId, actorId: null });
  }
  outbox.publish();
  return rows.length;
}

/** Deletes notices read longer ago than the retention period, and expired ones. Audit logs are not touched. */
export async function purgeNotifications(now = new Date()): Promise<number> {
  const { count } = await notificationsRepository.purge(new Date(now.getTime() - env.NOTIFICATION_RETENTION_DAYS * DAY_MS), now);
  return count;
}

/** Runs one task, logging (not throwing) failures so the next tick simply tries again. */
async function safely(task: string, run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    logger.error("notifications.scheduler_failed", { task, error });
  }
}

const globalScheduler = globalThis as unknown as { notificationScheduler?: { timer: ReturnType<typeof setInterval> } };

/** Starts the per-minute loop once per server process (hot reloads keep the existing one). */
export function startNotificationScheduler() {
  if (globalScheduler.notificationScheduler) return;
  let busy = false;
  let lastPurge = 0;
  const tick = async () => {
    if (busy) return;
    busy = true;
    await safely("lead_reminders", () => runLeadReminders());
    await safely("instalment_reminders", () => runInstalmentReminders());
    await safely("email_outbox", () => processEmailOutbox());
    await safely("birthday_greetings", () => runBirthdayGreetings());
    if (Date.now() - lastPurge >= PURGE_EVERY_MS) {
      lastPurge = Date.now();
      await safely("retention", () => purgeNotifications());
    }
    busy = false;
  };
  const timer = setInterval(() => void tick(), TICK_MS);
  timer.unref?.();
  globalScheduler.notificationScheduler = { timer };
  void tick();
  logger.info("notifications.scheduler_started", { everySeconds: TICK_MS / 1000 });
}
