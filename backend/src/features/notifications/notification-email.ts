import "server-only";
import { activeStaffAccess } from "@backend/features/users/staff.service";
import { sendEmail } from "@backend/lib/email/mailer";
import { env } from "@backend/lib/env";
import { logger } from "@backend/lib/logging/logger";
import { prisma } from "@backend/lib/prisma";
import { visibleRowIds } from "./notification-access";
import { CATEGORY_INFO, eventFor } from "./notification-events";
import { notificationsRepository } from "./notifications.repository";
import type { NotificationCategory } from "./notifications.types";

const BATCH = 50;
const MAX_ATTEMPTS = 5;
const STUCK_AFTER_MS = 10 * 60_000;
const BASE_BACKOFF_MS = 60_000;

let running = false;

/** Why a queued email was not sent; stored instead of the text so nothing sensitive is kept. */
async function ineligibleReason(row: Awaited<ReturnType<typeof notificationsRepository.dueEmails>>[number]): Promise<string | null> {
  const event = eventFor(row.type);
  if (!event) return "unknown_type";
  if (!row.recipient.email) return "no_email";
  const [recipient] = await activeStaffAccess(row.clinicId, undefined, [row.recipientId]);
  if (!recipient) return "recipient_inactive";
  if (!(await visibleRowIds(recipient, [row])).has(row.id)) return "no_longer_authorised";
  const mandatory = CATEGORY_INFO[row.category as NotificationCategory]?.mandatory ?? false;
  if (mandatory) return null;
  const [pref] = await notificationsRepository.preferencesFor([row.recipientId], row.category, prisma);
  return pref?.email ? null : "email_turned_off";
}

/**
 * Sends queued notification emails. Each row is claimed with a conditional update so two runs (or
 * two servers) never send the same email; eligibility is checked again right before sending; failures
 * retry with backoff and give up after a few attempts. Email text is generic: no patient details.
 */
export async function processEmailOutbox(now = new Date()): Promise<{ sent: number; failed: number; skipped: number }> {
  const tally = { sent: 0, failed: 0, skipped: 0 };
  if (running) return tally;
  running = true;
  try {
    await notificationsRepository.releaseStuckEmails(new Date(now.getTime() - STUCK_AFTER_MS));
    for (const row of await notificationsRepository.dueEmails(now, BATCH)) {
      if (!(await notificationsRepository.claimEmail(row.id, now))) continue;
      const reason = await ineligibleReason(row);
      if (reason) {
        await notificationsRepository.finishEmail(row.id, { emailStatus: "skipped", emailError: reason });
        tally.skipped++;
        continue;
      }
      const { subject, text } = eventFor(row.type)!.email;
      try {
        await sendEmail({ to: row.recipient.email, subject, text: `${text}\n\n${env.APP_URL.replace(/\/$/, "")}/notifications` });
        await notificationsRepository.finishEmail(row.id, { emailStatus: "sent", emailAttempts: { increment: 1 }, emailError: null });
        tally.sent++;
      } catch (error) {
        const attempts = row.emailAttempts + 1;
        const giveUp = attempts >= MAX_ATTEMPTS;
        await notificationsRepository.finishEmail(row.id, {
          emailStatus: giveUp ? "failed" : "pending",
          emailAttempts: attempts,
          emailNextAt: new Date(now.getTime() + BASE_BACKOFF_MS * 2 ** attempts),
          emailError: (error instanceof Error ? error.message : "send failed").slice(0, 255),
        });
        logger.warn("notifications.email_failed", { notificationId: row.id, attempts, giveUp });
        tally.failed++;
      }
    }
  } finally {
    running = false;
  }
  return tally;
}
