/**
 * Notification isolation, revalidation, delivery and scheduling against a real database.
 * Requires DATABASE_URL_TEST (a disposable database). Skipped otherwise.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@backend/config/permissions";
import { connectTestDatabase, resetDatabase } from "../helpers/db";

const enabled = connectTestDatabase();
const session = vi.hoisted(() => ({ current: null as null | { user: { id: string; role: string }; sessionId: string; sessionSecret: string } }));
vi.mock("@backend/lib/auth", () => ({ auth: async () => session.current }));
const mail = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("@backend/lib/email/mailer", () => ({ sendEmail: mail.sendEmail }));

const MINUTE = 60_000;

// Loaded after the test database is selected (the Prisma client reads DATABASE_URL on import).
let prisma: typeof import("@backend/lib/prisma")["prisma"];
let authz: typeof import("@backend/lib/authorization");
let authService: typeof import("@backend/features/auth/auth.service");
let svc: typeof import("@backend/features/notifications/notifications.service");
let scheduler: typeof import("@backend/features/notifications/notification-scheduler");
let email: typeof import("@backend/features/notifications/notification-email");
let stream: typeof import("@backend/features/notifications/notifications.stream");
let staff: typeof import("@backend/features/users/staff.service");

const ids: Record<string, string> = {};
let roleIds: Map<Role, string>;

async function signInAs(key: string) {
  const started = await authService.startSession(ids[key], false);
  session.current = { user: { id: ids[key], role: "x" }, ...started };
  return authz.requireAuth();
}
const rowsOf = (key: string, type?: string) => prisma.notification.findMany({ where: { recipientId: ids[key], ...(type ? { type } : {}) } });
const setRole = (key: string, role: Role) => prisma.userRole.deleteMany({ where: { userId: ids[key] } }).then(() => prisma.userRole.create({ data: { userId: ids[key], roleId: roleIds.get(role)! } }));
const origin = (actorKey: string | null) => ({ clinicId: ids.clinicA, actorId: actorKey ? ids[actorKey] : null });

describe.skipIf(!enabled)("notifications against the database", () => {
  beforeAll(async () => {
    ({ prisma } = await import("@backend/lib/prisma"));
    authz = await import("@backend/lib/authorization");
    authService = await import("@backend/features/auth/auth.service");
    svc = await import("@backend/features/notifications/notifications.service");
    scheduler = await import("@backend/features/notifications/notification-scheduler");
    email = await import("@backend/features/notifications/notification-email");
    stream = await import("@backend/features/notifications/notifications.stream");
    staff = await import("@backend/features/users/staff.service");

    roleIds = await resetDatabase(prisma);
    const settings = { signIn: { lockAfterFailedLogins: true, idleSignOut: false } };
    const a = await prisma.clinic.create({ data: { name: "Clinic A", settings } });
    const b = await prisma.clinic.create({ data: { name: "Clinic B", settings } });
    Object.assign(ids, { clinicA: a.id, clinicB: b.id });
    const mk = (key: string, role: Role, clinicId: string, status = "active") =>
      prisma.user
        .create({ data: { email: `${key.toLowerCase()}@ismile.test`, fullName: key, status, passwordHash: "unused", clinicId, userRoles: { create: { roleId: roleIds.get(role)! } } } })
        .then((u) => (ids[key] = u.id));
    await mk("ownerA", "OWNER", a.id);
    await mk("managerA", "GENERAL_MANAGER", a.id);
    await mk("accountsA", "ACCOUNTS", a.id);
    await mk("frontA", "FRONT_DESK", a.id);
    await mk("front2A", "FRONT_DESK", a.id);
    await mk("dentist1A", "DENTIST", a.id);
    await mk("dentist2A", "DENTIST", a.id);
    await mk("assistantA", "DENTAL_ASSISTANT", a.id);
    await mk("disabledA", "FRONT_DESK", a.id, "disabled");
    await mk("ownerB", "OWNER", b.id);

    const contact = await prisma.contact.create({ data: { clinicId: a.id, contactType: "patient", fullName: "Patient Secret" } });
    const patient = await prisma.patient.create({ data: { clinicId: a.id, contactId: contact.id, patientNo: "P-1", primaryDentistId: ids.dentist1A } });
    ids.patient = patient.id;
    const leadContact = await prisma.contact.create({ data: { clinicId: a.id, contactType: "lead", fullName: "Lead Person" } });
    ids.leadContact = leadContact.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(() => {
    session.current = null;
    mail.sendEmail.mockReset();
  });

  it("sends a management notice only to people who can act on it, in the same clinic", async () => {
    await svc.notifyNow("team.account_locked", { userId: ids.frontA, userName: "frontA" }, origin(null));
    const rows = await prisma.notification.findMany({ where: { type: "team.account_locked" } });
    const recipients = rows.map((r) => r.recipientId).sort();
    const expected = (await staff.staffWithPermission(ids.clinicA, "users.update")).map((s) => s.id).sort();

    expect(recipients).toEqual(expected);
    expect(recipients).toContain(ids.ownerA);
    for (const outsider of ["frontA", "dentist1A", "assistantA", "disabledA", "ownerB"]) expect(recipients).not.toContain(ids[outsider]);
    expect(rows.every((r) => r.clinicId === ids.clinicA)).toBe(true);
  });

  it("never lets one user see, open, read or archive another user's notification", async () => {
    const [mine] = await rowsOf("ownerA", "team.account_locked");
    for (const intruder of ["frontA", "managerA", "ownerB"]) {
      const user = await signInAs(intruder);
      const page = await svc.listNotifications(user, { status: "all" });
      expect(page.items.map((i) => i.id)).not.toContain(mine.id);
      await expect(svc.openNotification(user, mine.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(await svc.markNotificationsRead(user, [mine.id])).toEqual({ updated: 0 });
      expect(await svc.archiveNotifications(user, { ids: [mine.id], archived: true })).toEqual({ updated: 0 });
    }
    const after = await prisma.notification.findUniqueOrThrow({ where: { id: mine.id } });
    expect(after.readAt).toBeNull();
    expect(after.archivedAt).toBeNull();
    expect((await svc.getUnreadSummary(await signInAs("ownerB"))).unread).toBe(0);
  });

  it("keeps read state per person: reading a shared notice doesn't read it for others", async () => {
    const owner = await signInAs("ownerA");
    const managerBefore = (await svc.getUnreadSummary(await signInAs("managerA"))).unread;
    expect(managerBefore).toBeGreaterThan(0);
    await svc.markNotificationsRead(owner, "all");
    expect((await svc.getUnreadSummary(owner)).unread).toBe(0);
    expect((await svc.getUnreadSummary(await signInAs("managerA"))).unread).toBe(managerBefore);
  });

  it("hides a notice everywhere when the recipient loses the permission, and shows it again when restored", async () => {
    const [notice] = await rowsOf("managerA", "team.account_locked");
    await setRole("managerA", "FRONT_DESK");
    const demoted = await signInAs("managerA");
    expect((await svc.listNotifications(demoted, {})).items.map((i) => i.id)).not.toContain(notice.id);
    expect((await svc.getUnreadSummary(demoted)).unread).toBe(0);
    await expect(svc.openNotification(demoted, notice.id)).rejects.toMatchObject({ code: "NOT_FOUND" });

    await setRole("managerA", "GENERAL_MANAGER");
    const restored = await signInAs("managerA");
    expect((await svc.listNotifications(restored, {})).items.map((i) => i.id)).toContain(notice.id);
  });

  it("doesn't notify the person who acted, except security notices about their own account", async () => {
    await svc.notifyNow("lead.assigned", { leadId: ids.leadContact, leadName: "x", assigneeId: ids.frontA, hot: false, actorName: "frontA" }, origin("frontA"));
    expect(await rowsOf("frontA", "lead.assigned")).toHaveLength(0);

    await svc.notifyNow("security.password_changed", { userId: ids.frontA }, origin("frontA"));
    const rows = await prisma.notification.findMany({ where: { type: "security.password_changed" } });
    expect(rows.map((r) => r.recipientId)).toEqual([ids.frontA]);
    // Queued for email; the background send may already have picked it up.
    expect(rows[0].emailStatus).not.toBe("none");
  });

  it("delivers nothing to deactivated staff", async () => {
    await svc.notifyNow("security.access_changed", { userId: ids.disabledA }, origin("ownerA"));
    expect(await rowsOf("disabledA")).toHaveLength(0);
  });

  it("refuses at database level a notice whose recipient is in another clinic", async () => {
    await expect(
      prisma.notification.create({ data: { clinicId: ids.clinicA, recipientId: ids.ownerB, type: "x", category: "team", title: "x", dedupeKey: "cross-clinic" } }),
    ).rejects.toThrow();
  });

  it("moves call reminders with the lead, and repeated or restarted runs never duplicate them", async () => {
    const now = new Date();
    const lead = await prisma.lead.create({ data: { clinicId: ids.clinicA, contactId: ids.leadContact, assignedToId: ids.frontA, stage: "assigned", nextActionAt: new Date(now.getTime() + 5 * MINUTE) } });
    ids.lead = lead.id;

    await scheduler.runLeadReminders(now);
    await scheduler.runLeadReminders(now); // a second tick, or a restarted server
    expect(await rowsOf("frontA", "lead.call_due")).toHaveLength(1);

    await prisma.lead.update({ where: { id: lead.id }, data: { assignedToId: ids.front2A } });
    const previous = await signInAs("frontA");
    expect((await svc.listNotifications(previous, {})).items.some((i) => i.type === "lead.call_due")).toBe(false);

    await scheduler.runLeadReminders(now);
    await scheduler.runLeadReminders(now);
    expect(await rowsOf("front2A", "lead.call_due")).toHaveLength(1);

    const later = new Date(now.getTime() + 60 * MINUTE);
    await scheduler.runLeadReminders(later);
    await scheduler.runLeadReminders(later);
    expect(await rowsOf("front2A", "lead.call_overdue")).toHaveLength(1);

    await prisma.lead.update({ where: { id: lead.id }, data: { status: "won", nextActionAt: new Date(later.getTime() + 5 * MINUTE) } });
    await scheduler.runLeadReminders(later);
    expect(await rowsOf("front2A", "lead.call_due")).toHaveLength(1);
    const closed = await signInAs("front2A");
    expect((await svc.listNotifications(closed, {})).items.some((i) => i.type.startsWith("lead.call"))).toBe(false);
  });

  it("stores one notice per recipient for a repeated event", async () => {
    await svc.notifyNow("lead.hot_unassigned", { leadId: ids.lead, sourceName: null }, origin(null));
    await svc.notifyNow("lead.hot_unassigned", { leadId: ids.lead, sourceName: null }, origin(null));
    const rows = await prisma.notification.findMany({ where: { type: "lead.hot_unassigned" } });
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.recipientId)).size).toBe(rows.length);
  });

  it("shows a dentist only their own visits, and drops the notice when the visit moves to another dentist", async () => {
    const startsAt = new Date(Date.now() + 2 * 24 * 60 * MINUTE);
    const appt = await prisma.appointment.create({ data: { clinicId: ids.clinicA, patientId: ids.patient, dentistId: ids.dentist1A, startsAt, endsAt: new Date(startsAt.getTime() + 30 * MINUTE) } });
    await svc.notifyNow("appointment.booked", { appointmentId: appt.id, dentistId: ids.dentist1A, startsAt, patientName: "Patient Secret", actorName: "frontA" }, origin("frontA"));

    expect(await rowsOf("dentist1A", "appointment.booked")).toHaveLength(1);
    expect(await rowsOf("dentist2A", "appointment.booked")).toHaveLength(0);
    const d2 = await signInAs("dentist2A");
    expect(JSON.stringify(await svc.listNotifications(d2, {}))).not.toContain("Patient Secret");

    await prisma.appointment.update({ where: { id: appt.id }, data: { dentistId: ids.dentist2A } });
    const d1 = await signInAs("dentist1A");
    expect((await svc.listNotifications(d1, {})).items.some((i) => i.type === "appointment.booked")).toBe(false);
    expect((await svc.getUnreadSummary(d1)).unread).toBe(0);
  });

  it("honours preferences, but security notices can't be turned off", async () => {
    const user = await signInAs("front2A");
    await svc.saveNotificationPreference(user, { category: "leads", inApp: false, email: false });
    await svc.notifyNow("lead.assigned", { leadId: ids.lead, leadName: "Lead Person", assigneeId: ids.front2A, hot: false, actorName: "ownerA" }, origin("ownerA"));
    expect(await rowsOf("front2A", "lead.assigned")).toHaveLength(0);
    await expect(svc.saveNotificationPreference(user, { category: "security", inApp: false, email: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("re-checks eligibility before emailing, retries failures, gives up after five tries, and keeps names out of email", async () => {
    const emailState = async (key: string, type: string) => (await rowsOf(key, type))[0];

    // Sent: publishing kicks the outbox straight away; the text is generic.
    mail.sendEmail.mockResolvedValue(undefined);
    await svc.notifyNow("security.password_changed", { userId: ids.accountsA }, origin("accountsA"));
    await vi.waitFor(async () => expect((await emailState("accountsA", "security.password_changed")).emailStatus).toBe("sent"));
    const sent = mail.sendEmail.mock.calls.find(([m]) => m.to === "accountsa@ismile.test");
    expect(sent).toBeDefined();
    expect(JSON.stringify(sent)).not.toMatch(/Patient Secret|Lead Person|accountsA/);

    // Skipped: a queued email whose recipient lost access before it went out.
    const fd = await signInAs("frontA");
    await svc.saveNotificationPreference(fd, { category: "leads", inApp: true, email: true });
    await svc.notifyNow("lead.assigned", { leadId: ids.lead, leadName: "Lead Person", assigneeId: ids.frontA, hot: false, actorName: "ownerA" }, origin("ownerA"));
    await vi.waitFor(async () => expect((await emailState("frontA", "lead.assigned")).emailStatus).toBe("sent"));
    await setRole("frontA", "DENTIST");
    await prisma.notification.updateMany({ where: { recipientId: ids.frontA, type: "lead.assigned" }, data: { emailStatus: "pending", emailNextAt: new Date() } });
    mail.sendEmail.mockClear();
    await email.processEmailOutbox(new Date());
    const skipped = await emailState("frontA", "lead.assigned");
    expect(skipped).toMatchObject({ emailStatus: "skipped", emailError: "no_longer_authorised" });
    expect(mail.sendEmail).not.toHaveBeenCalled();
    await setRole("frontA", "FRONT_DESK");

    // Failed: retried with backoff (not before it is due), then given up after five attempts.
    mail.sendEmail.mockRejectedValue(new Error("SMTP down"));
    await svc.notifyNow("security.password_reset", { userId: ids.accountsA }, origin("accountsA"));
    await vi.waitFor(async () => expect(await emailState("accountsA", "security.password_reset")).toMatchObject({ emailStatus: "pending", emailAttempts: 1 }));
    let clock = Date.now();
    await email.processEmailOutbox(new Date(clock));
    expect((await emailState("accountsA", "security.password_reset")).emailAttempts).toBe(1);
    for (let i = 0; i < 6; i++) {
      clock += 24 * 60 * MINUTE;
      await email.processEmailOutbox(new Date(clock));
    }
    expect(await emailState("accountsA", "security.password_reset")).toMatchObject({ emailStatus: "failed", emailAttempts: 5 });
  });

  it("streams only the session user's count, and refuses without a valid session", async () => {
    session.current = null;
    expect((await stream.streamNotifications(new Request("http://localhost/api/notifications/stream"))).status).toBe(401);

    const owner = await signInAs("ownerA");
    const controller = new AbortController();
    const res = await stream.streamNotifications(new Request("http://localhost/api/notifications/stream", { signal: controller.signal }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const reader = res.body!.getReader();
    let text = "";
    while (!text.includes("event: summary")) text += new TextDecoder().decode((await reader.read()).value);
    const data = JSON.parse(text.split("event: summary\ndata: ")[1].split("\n")[0]) as { unread: number };
    expect(data.unread).toBe((await svc.getUnreadSummary(owner)).unread);
    expect(text).not.toMatch(/Patient Secret|Lead Person/);
    controller.abort();
    await reader.cancel();

    await authService.revokeAllSessions(owner);
    expect(await authz.userForSession(session.current!.sessionId, session.current!.sessionSecret)).toBeNull();
  });

  it("purges read notices past retention but keeps unread ones and the audit log", async () => {
    const auditBefore = await prisma.auditLog.count();
    const unreadBefore = await prisma.notification.count({ where: { readAt: null, expiresAt: null } });
    const [old] = await rowsOf("ownerA", "team.account_locked");
    await prisma.notification.update({ where: { id: old.id }, data: { readAt: new Date(Date.now() - 400 * 24 * 60 * MINUTE) } });

    await scheduler.purgeNotifications(new Date());
    expect(await prisma.notification.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await prisma.notification.count({ where: { readAt: null, expiresAt: null } })).toBe(unreadBefore);
    expect(await prisma.auditLog.count()).toBe(auditBefore);
  });
});
