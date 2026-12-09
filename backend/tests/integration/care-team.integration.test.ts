/** The dental care team against a real database: treating dentists' access while treatment is active, transfers and reassignment. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@backend/config/permissions";
import { connectTestDatabase, resetDatabase } from "../helpers/db";

const enabled = connectTestDatabase();
const session = vi.hoisted(() => ({ current: null as null | { user: { id: string; role: string }; sessionId: string; sessionSecret: string } }));
vi.mock("@backend/lib/auth", () => ({ auth: async () => session.current }));
vi.mock("@backend/lib/email/mailer", () => ({ sendEmail: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

describe.skipIf(!enabled)("dental care team against the database", async () => {
  const { prisma } = await import("@backend/lib/prisma");
  const authz = await import("@backend/lib/authorization");
  const { startSession } = await import("@backend/features/auth/auth.service");
  const patients = await import("@backend/features/patients/patients.service");
  const careTeam = await import("@backend/features/care-team/care-team.service");
  const { careTeamRepository } = await import("@backend/features/care-team/care-team.repository");

  const ids: Record<string, string> = {};
  let roleIds: Map<Role, string>;

  async function signInAs(key: string) {
    const started = await startSession(ids[key], false);
    session.current = { user: { id: ids[key], role: "x" }, ...started };
    return authz.requireAuth();
  }

  const mk = async (key: string, role: Role, services: string[] = []) => {
    const user = await prisma.user.create({
      data: { email: `${key.toLowerCase()}@ismile.test`, fullName: key, status: "active", passwordHash: "unused", clinicId: ids.clinic, userRoles: { create: { roleId: roleIds.get(role)! } } },
    });
    ids[key] = user.id;
    if (role === "DENTIST") {
      await prisma.dentistProfile.create({ data: { userId: user.id, clinicId: ids.clinic, practiceAreas: [], services: { create: services.map((serviceId) => ({ serviceId })) } } });
    }
  };

  const newPatient = (treatments: { serviceId: string; dentistId: string | null }[], primaryDentistId: string | null = null) => ({
    fullName: "Andrea Santos", dob: null, sex: null, civilStatus: null, occupation: null, phone: null, email: null, address: null, preferredChannel: null,
    primaryDentistId, payerId: null, hmoMemberNo: null, scPwdId: null, emergencyName: null, emergencyRelationship: null, emergencyPhone: null, marketingOptIn: false, treatments,
  });

  const canOpen = async (key: string, patientId: string) => {
    const user = await signInAs(key);
    return patients.getPatientFile(user, patientId).then(() => true, (e: { code?: string }) => (e.code === "NOT_FOUND" ? false : Promise.reject(e)));
  };

  beforeAll(async () => {
    roleIds = await resetDatabase(prisma);
    ids.clinic = (await prisma.clinic.create({ data: { name: "Clinic", settings: {} } })).id;
    ids.cleaning = (await prisma.service.create({ data: { clinicId: ids.clinic, code: "CLEAN", name: "Cleaning", price: 800, kind: "service", durationMinutes: 60 } })).id;
    ids.braces = (await prisma.service.create({ data: { clinicId: ids.clinic, code: "BRACE", name: "Braces", price: 50000, kind: "service", durationMinutes: 60 } })).id;
    await mk("owner", "OWNER");
    await mk("frontDesk", "FRONT_DESK");
    await mk("general", "DENTIST", [ids.cleaning]);
    await mk("ortho", "DENTIST", [ids.braces]);
    await mk("other", "DENTIST", [ids.cleaning, ids.braces]);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(() => {
    session.current = null;
  });

  it("registers a patient with a primary dentist and per-service treating dentists", async () => {
    const frontDesk = await signInAs("frontDesk");
    const { id } = await patients.createPatient(frontDesk, newPatient([{ serviceId: ids.cleaning, dentistId: ids.general }, { serviceId: ids.braces, dentistId: ids.ortho }], ids.general));
    ids.patient = id;

    const team = await careTeam.getCareTeam(frontDesk, id);
    expect(team.primary?.id).toBe(ids.general);
    expect(team.treating.map((t) => [t.id, t.treatments.map((x) => x.service.name)])).toEqual([
      [ids.general, ["Cleaning"]],
      [ids.ortho, ["Braces"]],
    ]);
    expect(team.canManage).toBe(true);
  });

  it("refuses a treating dentist who isn't assigned to the service", async () => {
    const frontDesk = await signInAs("frontDesk");
    await expect(patients.createPatient(frontDesk, newPatient([{ serviceId: ids.braces, dentistId: ids.general }]))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("lets a treating dentist open the record only while their treatment is planned", async () => {
    expect(await canOpen("ortho", ids.patient)).toBe(true);
    expect(await canOpen("other", ids.patient)).toBe(false);

    const item = await prisma.treatmentItem.findFirstOrThrow({ where: { dentistId: ids.ortho, status: "planned" } });
    await prisma.$transaction((tx) => careTeamRepository.completePlanned(ids.patient, [ids.braces], ids.ortho, tx));
    expect((await prisma.treatmentItem.findUniqueOrThrow({ where: { id: item.id } })).status).toBe("done");
    expect(await canOpen("ortho", ids.patient)).toBe(false);

    const team = await careTeam.getCareTeam(await signInAs("owner"), ids.patient);
    expect(team.previous.map((p) => p.id)).toContain(ids.ortho);
  });

  it("ends access when the treatment is reassigned or cancelled, and records why", async () => {
    const owner = await signInAs("owner");
    await careTeam.addTreatments(owner, { patientId: ids.patient, treatments: [{ serviceId: ids.braces, dentistId: ids.ortho }] });
    const item = await prisma.treatmentItem.findFirstOrThrow({ where: { dentistId: ids.ortho, status: "planned" } });

    await expect(careTeam.reassignTreatment(owner, { itemId: item.id, dentistId: ids.other, expectedDentistId: ids.ortho, reason: "" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(careTeam.reassignTreatment(owner, { itemId: item.id, dentistId: ids.other, expectedDentistId: ids.general, reason: "Leave" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await careTeam.reassignTreatment(owner, { itemId: item.id, dentistId: ids.other, expectedDentistId: ids.ortho, reason: "On leave" })).toEqual({ upcomingWithPrevious: 0 });
    expect(await canOpen("ortho", ids.patient)).toBe(false);
    expect(await canOpen("other", ids.patient)).toBe(true);

    await careTeam.cancelTreatment(await signInAs("owner"), { itemId: item.id, reason: "Patient declined" });
    expect(await canOpen("other", ids.patient)).toBe(false);
    const actions = (await prisma.auditLog.findMany({ where: { entityId: ids.patient }, select: { action: true } })).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["patient.treatment.dentist_assigned", "patient.treatment.cancelled"]));
  });

  it("transfers the primary dentist with a reason and guards against stale screens", async () => {
    const owner = await signInAs("owner");
    await expect(careTeam.transferPrimaryDentist(owner, { patientId: ids.patient, dentistId: ids.other, expectedCurrentId: ids.ortho, reason: "Moved" })).rejects.toMatchObject({ code: "CONFLICT" });
    await careTeam.transferPrimaryDentist(owner, { patientId: ids.patient, dentistId: ids.other, expectedCurrentId: ids.general, reason: "Patient request" });

    const team = await careTeam.getCareTeam(owner, ids.patient);
    expect(team.primary?.id).toBe(ids.other);
    expect(team.primary?.since).toBeInstanceOf(Date);
    // The general dentist still treats the cleaning, so they keep access as a treating dentist.
    expect(await canOpen("general", ids.patient)).toBe(true);
    expect(await canOpen("other", ids.patient)).toBe(true);
  });

  it("keeps care-team changes away from dentists", async () => {
    const dentist = await signInAs("general");
    await expect(careTeam.transferPrimaryDentist(dentist, { patientId: ids.patient, dentistId: ids.general, expectedCurrentId: ids.other, reason: "Mine" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await careTeam.getCareTeam(dentist, ids.patient)).canManage).toBe(false);
  });
});
