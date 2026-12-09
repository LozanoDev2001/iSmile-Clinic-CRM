/** Clinical provider profiles against a real database: who is bookable, owner-dentists, and that bookings survive profile changes. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, clinicToday } from "@backend/config/clinic";
import type { Role } from "@backend/config/permissions";
import { WEEKDAYS } from "@backend/features/settings/settings.schema";
import { resetDatabase, connectTestDatabase } from "../helpers/db";

const enabled = connectTestDatabase();
const session = vi.hoisted(() => ({ current: null as null | { user: { id: string; role: string }; sessionId: string; sessionSecret: string } }));
vi.mock("@backend/lib/auth", () => ({ auth: async () => session.current }));
vi.mock("@backend/lib/email/mailer", () => ({ sendEmail: vi.fn() }));

const NINE = 9 * 60;
const HOUR = 60;

describe.skipIf(!enabled)("clinical providers against the database", async () => {
  const { prisma } = await import("@backend/lib/prisma");
  const authz = await import("@backend/lib/authorization");
  const { startSession } = await import("@backend/features/auth/auth.service");
  const providers = await import("@backend/features/providers/providers.service");
  const { providersRepository } = await import("@backend/features/providers/providers.repository");
  const appointments = await import("@backend/features/appointments/appointments.service");
  const users = await import("@backend/features/users/users.service");
  const team = await import("@backend/features/users/team.service");

  const ids: Record<string, string> = {};
  let roleIds: Map<Role, string>;
  let day = addDays(clinicToday(), 1);

  async function signInAs(key: string) {
    const started = await startSession(ids[key], false);
    session.current = { user: { id: ids[key], role: "x" }, ...started };
    return authz.requireAuth();
  }

  const mk = (key: string, role: Role) =>
    prisma.user
      .create({ data: { email: `${key.toLowerCase()}@ismile.test`, fullName: key, status: "active", passwordHash: "unused", clinicId: ids.clinic, userRoles: { create: { roleId: roleIds.get(role)! } } } })
      .then((u) => (ids[key] = u.id));

  const book = async (actorKey: string, dentistKey: string) => {
    day = addDays(day, 1);
    return appointments.bookAppointment(await signInAs(actorKey), { patientId: ids.patient, dentistId: ids[dentistKey], date: day, startMinutes: NINE, durationMinutes: HOUR, serviceIds: [], bookingSource: "walk_in", notes: null });
  };

  const profileInput = (key: string, overrides: Partial<{ bookable: boolean; serviceIds: string[]; confirmImpact: boolean }> = {}) => ({
    userId: ids[key],
    bookable: true,
    primarySpecialty: "endodontics",
    practiceAreas: ["orthodontics"],
    serviceIds: [] as string[],
    ...overrides,
  });

  beforeAll(async () => {
    roleIds = await resetDatabase(prisma);
    const hours = WEEKDAYS.map((d) => ({ day: d, closed: false, open: "08:00", close: "18:00" }));
    const clinic = await prisma.clinic.create({ data: { name: "Clinic", settings: { profile: { tagline: "", phone: "", address: "", vatRegistered: true, hours } } } });
    ids.clinic = clinic.id;
    await mk("owner", "OWNER");
    await mk("manager", "GENERAL_MANAGER");
    await mk("frontDesk", "FRONT_DESK");
    const contact = await prisma.contact.create({ data: { clinicId: clinic.id, contactType: "patient", fullName: "Ana Cruz" } });
    ids.patient = (await prisma.patient.create({ data: { clinicId: clinic.id, contactId: contact.id, patientNo: "P-0001" } })).id;
    ids.service = (await prisma.service.create({ data: { clinicId: clinic.id, code: "CLEAN", name: "Cleaning", price: 800, durationMinutes: 60 } })).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(() => {
    session.current = null;
  });

  it("gives an invited dentist the bookable profile the role always implied", async () => {
    const owner = await signInAs("owner");
    const { userId } = await users.inviteUser(owner, { name: "Dr. Reyes", email: "reyes@ismile.test", role: "DENTIST", jobTitle: null });
    ids.dentist = userId;
    await prisma.user.update({ where: { id: userId }, data: { status: "active" } });
    await expect(prisma.dentistProfile.findUnique({ where: { userId } })).resolves.toMatchObject({ bookable: true });
    expect((await providersRepository.bookable(ids.clinic)).map((d) => d.id)).toEqual([userId]);
  });

  it("makes an owner bookable only once they have a clinical profile, keeping their owner access", async () => {
    await expect(book("frontDesk", "owner")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const owner = await signInAs("owner");
    await providers.saveClinicalProfile(owner, profileInput("owner", { serviceIds: [ids.service] }));
    await expect(book("frontDesk", "owner")).resolves.toHaveProperty("id");
    const reloaded = await signInAs("owner");
    expect(reloaded.role).toBe("OWNER");
    expect(authz.recordScope(reloaded).assigneeId).toBeUndefined();
    await expect(prisma.auditLog.count({ where: { action: "provider.profile.updated", entityId: ids.owner } })).resolves.toBe(1);
  });

  it("ignores a profile on a role that can't be a provider", async () => {
    await prisma.dentistProfile.create({ data: { userId: ids.frontDesk, clinicId: ids.clinic, bookable: true, practiceAreas: [] } });
    expect((await providersRepository.bookable(ids.clinic)).map((d) => d.id)).not.toContain(ids.frontDesk);
    await expect(providersRepository.isBookable(ids.clinic, ids.frontDesk)).resolves.toBe(0);
  });

  it("stops new bookings when bookings are switched off, but keeps existing ones on the calendar", async () => {
    const booked = await book("frontDesk", "dentist");
    const owner = await signInAs("owner");
    await expect(providers.saveClinicalProfile(owner, profileInput("dentist", { bookable: false }))).rejects.toMatchObject({ code: "CONFLICT" });
    await providers.saveClinicalProfile(owner, profileInput("dentist", { bookable: false, confirmImpact: true }));

    await expect(book("frontDesk", "dentist")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const stillThere = await prisma.appointment.findUniqueOrThrow({ where: { id: booked.id } });
    expect(stillThere).toMatchObject({ status: "booked", dentistId: ids.dentist });
    const options = await appointments.getBookingOptions(owner);
    expect(options.dentists.map((d) => d.id)).not.toContain(ids.dentist);
    await providers.saveClinicalProfile(owner, profileInput("dentist", { bookable: true }));
  });

  it("asks before a role change takes a bookable dentist with bookings out of the provider roles", async () => {
    const manager = await signInAs("manager");
    const change = (confirmImpact: boolean) => team.updateMember(manager, { userId: ids.dentist, role: "FRONT_DESK", jobTitle: null, confirmImpact, access: [] });
    await expect(change(false)).rejects.toMatchObject({ code: "CONFLICT" });
    await change(true);
    await expect(prisma.appointment.count({ where: { dentistId: ids.dentist, status: "booked" } })).resolves.toBeGreaterThan(0);
    await expect(providersRepository.isBookable(ids.clinic, ids.dentist)).resolves.toBe(0);
  });

  it("books only inside the dentist's own hours and asks before hours change under existing bookings", async () => {
    const owner = await signInAs("owner");
    const schedule = await import("@backend/features/providers/schedule.service");
    // Owner works 10:00–12:00 and 13:00–17:00 every day: 09:00 is outside, and a visit running into the break is refused.
    const weekly = Array.from({ length: 7 }, () => [{ start: 600, end: 720 }, { start: 780, end: 1020 }]);
    // The owner's earlier 09:00 booking falls outside these hours, so saving needs consent.
    await expect(schedule.saveWeeklyHours(owner, { userId: ids.owner, weekly })).rejects.toMatchObject({ code: "CONFLICT" });
    await schedule.saveWeeklyHours(owner, { userId: ids.owner, weekly, confirmImpact: true });
    await expect(book("frontDesk", "owner")).rejects.toMatchObject({ code: "CONFLICT" });
    const slots = await appointments.getOpenSlots(owner, { dentistId: ids.owner, date: addDays(day, 1), durationMinutes: HOUR });
    expect(slots).toContain(660);
    expect(slots).not.toContain(690);
    expect(slots).not.toContain(NINE);

    // A day off by date removes the day from the booking calendar; a booking already on it needs confirmation.
    const date = addDays(day, 1);
    const booked = await appointments.bookAppointment(await signInAs("frontDesk"), { patientId: ids.patient, dentistId: ids.owner, date, startMinutes: 600, durationMinutes: HOUR, serviceIds: [], bookingSource: "walk_in", notes: null });
    await expect(schedule.saveScheduleOverride(owner, { userId: ids.owner, date, intervals: [], note: "Seminar" })).rejects.toMatchObject({ code: "CONFLICT" });
    await schedule.saveScheduleOverride(owner, { userId: ids.owner, date, intervals: [], note: "Seminar", confirmImpact: true });
    await expect(appointments.getOpenSlots(owner, { dentistId: ids.owner, date, durationMinutes: HOUR })).resolves.toEqual([]);
    await expect(prisma.appointment.findUniqueOrThrow({ where: { id: booked.id } })).resolves.toMatchObject({ status: "booked" });

    // Back to clinic hours: 09:00 is open again on other days.
    await schedule.saveWeeklyHours(owner, { userId: ids.owner, weekly: null });
    await expect(appointments.getOpenSlots(owner, { dentistId: ids.owner, date: addDays(date, 1), durationMinutes: HOUR })).resolves.toContain(NINE);
    await expect(prisma.auditLog.count({ where: { entityId: ids.owner, action: { startsWith: "provider.schedule" } } })).resolves.toBe(3);
  });

  it("enforces the database relationships", async () => {
    await expect(prisma.service.delete({ where: { id: ids.service } })).rejects.toThrow();
    await prisma.dentistService.deleteMany({ where: { userId: ids.frontDesk } });
    await prisma.dentistProfile.delete({ where: { userId: ids.frontDesk } });
    await expect(prisma.dentistProfile.create({ data: { userId: "00000000-0000-4000-8000-ffffffffffff", clinicId: ids.clinic, practiceAreas: [] } })).rejects.toThrow();
  });
});
