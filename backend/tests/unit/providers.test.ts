import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@backend/config/permissions";
import { DEFAULT_POSITIONS, DEFAULT_SPECIALTIES } from "@backend/features/providers/providers.types";
import { serviceCompatibility } from "@backend/features/providers/service-compatibility";
import { treatmentAreaKeys } from "@backend/features/providers/treatment-areas";
import { CLINIC_A, CLINIC_B, makeUser, userIdFor } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  providers: { findProfile: vi.fn(), saveProfile: vi.fn(), upcomingAppointments: vi.fn(), countUpcoming: vi.fn(), ensureProfile: vi.fn() },
  users: { findMember: vi.fn() },
  catalog: { findActiveByIds: vi.fn(), listBookable: vi.fn(), namesByIds: vi.fn(), categoryCounts: vi.fn(), assignableByIds: vi.fn() },
  settings: { findClinicSettings: vi.fn(), updateClinicSettings: vi.fn(), setSettingsField: vi.fn() },
  lockDentist: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@backend/features/providers/providers.repository", () => ({ providersRepository: mocks.providers }));
vi.mock("@backend/features/users/users.repository", () => ({ usersRepository: mocks.users }));
vi.mock("@backend/features/catalog/catalog.repository", () => ({ catalogRepository: mocks.catalog }));
vi.mock("@backend/features/settings/settings.repository", () => ({ settingsRepository: mocks.settings }));
vi.mock("@backend/features/appointments/appointments.repository", () => ({ appointmentsRepository: { lockDentist: mocks.lockDentist } }));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));
vi.mock("@backend/lib/prisma", () => ({ prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({}) } }));

const { activeSpecialties, assertProviderExitConfirmed, getClinicalProfile, previewClinicalProfileImpact, saveClinicalProfile, setInvitedClinicalProfile, specialtiesFrom, updatePositions, updateSpecialties } = await import(
  "@backend/features/providers/providers.service"
);

const DENTIST_ID = userIdFor("DENTIST");
const OWNER_ID = userIdFor("OWNER");
const SERVICE_A = "00000000-0000-4000-8000-a00000000001";
const SERVICE_B = "00000000-0000-4000-8000-a00000000002";
const owner = makeUser("OWNER");
const manager = makeUser("GENERAL_MANAGER");

const memberRow = (id: string, role: Role, clinicId = CLINIC_A) => ({ id, fullName: `Dr. ${role}`, clinicId, userRoles: [{ role: { code: role } }] });
const profile = (overrides = {}) => ({ bookable: true, primarySpecialty: null, practiceAreas: [], serviceIds: [SERVICE_A, SERVICE_B], ...overrides });
const upcoming = (id: string, serviceIds: string[]) => ({
  id,
  startsAt: new Date("2030-01-01T01:00:00Z"),
  patient: { contact: { fullName: "Ana Cruz" } },
  services: serviceIds.map((sid) => ({ service: { id: sid, name: sid === SERVICE_A ? "Cleaning" : "Braces" } })),
});
const save = (overrides = {}) => ({ userId: DENTIST_ID, ...profile(), ...overrides });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.users.findMember.mockImplementation(async (id: string) => (id === OWNER_ID ? memberRow(OWNER_ID, "OWNER") : memberRow(id, "DENTIST")));
  mocks.settings.findClinicSettings.mockResolvedValue({ name: "iSmile", settings: {} });
  mocks.catalog.categoryCounts.mockResolvedValue([]);
  mocks.catalog.namesByIds.mockResolvedValue([]);
  mocks.catalog.assignableByIds.mockResolvedValue([]);
  mocks.providers.findProfile.mockResolvedValue(profile());
  mocks.providers.upcomingAppointments.mockResolvedValue([upcoming("appt-1", [SERVICE_A]), upcoming("appt-2", [SERVICE_B])]);
  mocks.catalog.findActiveByIds.mockImplementation(async (_c: string, ids: string[]) => ids.map((id) => ({ id, kind: "service" })));
  mocks.catalog.listBookable.mockResolvedValue([]);
});

describe("serviceCompatibility", () => {
  it("is verified only when every visit service is configured", () => {
    expect(serviceCompatibility([SERVICE_A, SERVICE_B], [SERVICE_A])).toBe("verified");
    expect(serviceCompatibility([SERVICE_A], [SERVICE_A, SERVICE_B])).toBe("unverified");
  });

  it("never reads an empty setup as qualified", () => {
    expect(serviceCompatibility([], [SERVICE_A])).toBe("not_configured");
    expect(serviceCompatibility([SERVICE_A], [])).toBe("unverified");
  });
});

describe("specialty list", () => {
  it("starts from the default list and reads a saved one", () => {
    expect(specialtiesFrom({})).toEqual(DEFAULT_SPECIALTIES);
    const saved = [{ key: "orthodontics", label: "Ortho", active: false }];
    expect(specialtiesFrom({ clinical: { specialties: saved } })).toEqual(saved);
  });

  it("refuses to drop an existing specialty and derives keys for new ones", async () => {
    await expect(updateSpecialties(owner, DEFAULT_SPECIALTIES.slice(1))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const next = await updateSpecialties(owner, [...DEFAULT_SPECIALTIES, { label: "Implant dentistry", active: true }]);
    expect(next.at(-1)).toEqual({ key: "implant_dentistry", label: "Implant dentistry", active: true });
    expect(mocks.settings.setSettingsField).toHaveBeenCalledWith(CLINIC_A, {}, "clinical", "specialties", next, {});
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "clinic.specialties.updated" }), {});
  });

  it("needs full Settings access", async () => {
    await expect(updateSpecialties(makeUser("FRONT_DESK"), DEFAULT_SPECIALTIES)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("position list", () => {
  it("adds a position, keeps the defaults and audits it as a positions change", async () => {
    const next = await updatePositions(owner, [...DEFAULT_POSITIONS, { label: "Resident Dentist", active: true }]);
    expect(next.at(-1)).toEqual({ key: "resident_dentist", label: "Resident Dentist", active: true });
    expect(mocks.settings.setSettingsField).toHaveBeenCalledWith(CLINIC_A, {}, "clinical", "positions", next, {});
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "clinic.positions.updated" }), {});
  });

  it("refuses to drop a position profiles may use", async () => {
    await expect(updatePositions(owner, DEFAULT_POSITIONS.slice(1))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("saveClinicalProfile", () => {
  it("saves a position from the list with credentials and memberships", async () => {
    await saveClinicalProfile(owner, save({ position: "head_dentist", credentials: " DMD, FPPDSI ", affiliations: "Member, PDA" }));
    expect(mocks.providers.saveProfile.mock.calls[0][2]).toMatchObject({ position: "head_dentist", credentials: "DMD, FPPDSI", affiliations: "Member, PDA" });
  });

  it("refuses an unknown or switched-off position, unless the profile already had it", async () => {
    await expect(saveClinicalProfile(owner, save({ position: "janitor" }))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const off = DEFAULT_POSITIONS.map((p) => ({ ...p, active: p.key !== "consultant" }));
    mocks.settings.findClinicSettings.mockResolvedValue({ name: "iSmile", settings: { clinical: { positions: off } } });
    await expect(saveClinicalProfile(owner, save({ position: "consultant" }))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    mocks.providers.findProfile.mockResolvedValue(profile({ position: "consultant" }));
    await saveClinicalProfile(owner, save({ position: "consultant", credentials: "DMD" }));
    expect(mocks.providers.saveProfile).toHaveBeenCalledTimes(1);
  });

  it("keeps legacy practice areas on a normal save and clears them only after review", async () => {
    mocks.providers.findProfile.mockResolvedValue(profile({ practiceAreas: ["general_dentistry", "orthodontics"] }));
    mocks.catalog.findActiveByIds.mockResolvedValue([
      { id: SERVICE_A, kind: "service" },
      { id: SERVICE_B, kind: "service" },
    ]);
    mocks.providers.upcomingAppointments.mockResolvedValue([]);
    await saveClinicalProfile(owner, save({ designation: "general" }));
    expect(mocks.providers.saveProfile.mock.calls[0][2]).toMatchObject({ designation: "general", practiceAreas: ["general_dentistry", "orthodontics"] });

    await saveClinicalProfile(owner, save({ designation: "general", clearLegacyAreas: true }));
    expect(mocks.providers.saveProfile.mock.calls[1][2]).toMatchObject({ practiceAreas: [] });
  });

  it("requires a recognised specialty for a specialist dentist", async () => {
    await expect(saveClinicalProfile(owner, save({ designation: "specialist", primarySpecialty: null }))).rejects.toThrow();
    expect(mocks.providers.saveProfile).not.toHaveBeenCalled();
  });

  it("lets an owner set up their own profile, so a practising owner can be booked", async () => {
    mocks.providers.findProfile.mockResolvedValue(null);
    await saveClinicalProfile(owner, save({ userId: OWNER_ID }));
    expect(mocks.lockDentist).toHaveBeenCalledWith(OWNER_ID, {});
    expect(mocks.providers.saveProfile).toHaveBeenCalledWith(CLINIC_A, OWNER_ID, expect.objectContaining({ bookable: true }), {});
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "provider.profile.updated", resourceId: OWNER_ID }), {});
  });

  it("doesn't let a manager change the owner's profile", async () => {
    await expect(saveClinicalProfile(manager, save({ userId: OWNER_ID }))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("is closed to staff without user management, including dentists", async () => {
    await expect(saveClinicalProfile(makeUser("DENTIST"), save())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(saveClinicalProfile(makeUser("FRONT_DESK"), save())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("refuses roles that can't be providers", async () => {
    mocks.users.findMember.mockResolvedValue(memberRow(DENTIST_ID, "FRONT_DESK"));
    await expect(saveClinicalProfile(owner, save())).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("refuses a member of another clinic", async () => {
    mocks.users.findMember.mockResolvedValue(memberRow(DENTIST_ID, "DENTIST", CLINIC_B));
    await expect(saveClinicalProfile(owner, save())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("asks for confirmation before switching bookings off with upcoming appointments, then keeps them", async () => {
    await expect(saveClinicalProfile(owner, save({ bookable: false }))).rejects.toMatchObject({ code: "CONFLICT", fields: { confirmImpact: expect.any(Array) } });
    expect(mocks.providers.saveProfile).not.toHaveBeenCalled();

    await saveClinicalProfile(owner, save({ bookable: false, confirmImpact: true }));
    expect(mocks.providers.saveProfile).toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ affectedAppointmentIds: ["appt-1", "appt-2"] }) }), {});
  });

  it("lists only the bookings that use a removed service", async () => {
    const affected = await previewClinicalProfileImpact(owner, save({ serviceIds: [SERVICE_A] }));
    expect(affected).toEqual([expect.objectContaining({ id: "appt-2", reason: "service_removed", patientName: "Ana Cruz" })]);
  });

  it("rejects services that are no longer on the price list and unknown specialties", async () => {
    mocks.catalog.findActiveByIds.mockResolvedValue([]);
    await expect(saveClinicalProfile(owner, save({ serviceIds: [SERVICE_A, "00000000-0000-4000-8000-a00000000009"] }))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    mocks.catalog.findActiveByIds.mockImplementation(async (_c: string, ids: string[]) => ids.map((id) => ({ id, kind: "service" })));
    await expect(saveClinicalProfile(owner, save({ designation: "specialist", primarySpecialty: "astrology" }))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("writes nothing when nothing changed", async () => {
    await saveClinicalProfile(owner, save());
    expect(mocks.providers.saveProfile).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});

describe("getClinicalProfile", () => {
  it("marks non-provider roles as ineligible and read-only", async () => {
    mocks.users.findMember.mockResolvedValue(memberRow(DENTIST_ID, "ACCOUNTS"));
    await expect(getClinicalProfile(owner, DENTIST_ID)).resolves.toMatchObject({ eligible: false, editable: false });
  });

  it("lets a dentist read their own profile without users.read, but not change it or read a colleague's", async () => {
    const dentist = makeUser("DENTIST");
    await expect(getClinicalProfile(dentist, DENTIST_ID)).resolves.toMatchObject({ eligible: true, editable: false });
    await expect(getClinicalProfile(dentist, userIdFor("GENERAL_MANAGER"))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("assertProviderExitConfirmed", () => {
  const member = { id: DENTIST_ID, name: "Dr. Reyes", role: "DENTIST" as const };

  it("needs confirmation when a bookable provider still has upcoming appointments", async () => {
    mocks.providers.countUpcoming.mockResolvedValue(3);
    await expect(assertProviderExitConfirmed(CLINIC_A, member, false, {} as never)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(assertProviderExitConfirmed(CLINIC_A, member, true, {} as never)).resolves.toBe(3);
  });

  it("doesn't ask for staff who weren't taking bookings", async () => {
    mocks.providers.findProfile.mockResolvedValue(profile({ bookable: false }));
    await expect(assertProviderExitConfirmed(CLINIC_A, member, false, {} as never)).resolves.toBe(0);
    await expect(assertProviderExitConfirmed(CLINIC_A, { ...member, role: "FRONT_DESK" }, false, {} as never)).resolves.toBe(0);
  });
});

describe("invited dentist clinical setup", () => {
  const withList = (list: { key: string; label: string; active: boolean }[]) =>
    mocks.settings.findClinicSettings.mockResolvedValue({ name: "iSmile", settings: { clinical: { specialties: list } } });
  const list = [
    { key: "orthodontics", label: "Orthodontics", active: true },
    { key: "endodontics", label: "Endodontics", active: true },
    { key: "oral_surgery", label: "Oral surgery", active: false },
  ];

  it("offers only switched-on specialties", async () => {
    withList(list);
    await expect(activeSpecialties(CLINIC_A)).resolves.toEqual(list.slice(0, 2));
  });

  it("saves a specialist with their recognised specialty as a bookable profile", async () => {
    withList(list);
    await setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: "specialist", primarySpecialty: "orthodontics", position: null, credentials: null, serviceIds: [] }, {} as never);
    expect(mocks.providers.saveProfile).toHaveBeenCalledWith(CLINIC_A, DENTIST_ID, { bookable: true, designation: "specialist", qualifications: null, position: null, credentials: null, affiliations: null, primarySpecialty: "orthodontics", practiceAreas: [], serviceIds: [] }, {});
  });

  it("never gives a general dentist a specialty", async () => {
    withList(list);
    await setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: "general", primarySpecialty: "orthodontics", position: null, credentials: null, serviceIds: [] }, {} as never);
    expect(mocks.providers.saveProfile).toHaveBeenCalledWith(CLINIC_A, DENTIST_ID, expect.objectContaining({ designation: "general", primarySpecialty: null }), {});
  });

  it("refuses switched-off or unknown specialties and writes nothing", async () => {
    withList(list);
    await expect(setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: "specialist", primarySpecialty: "oral_surgery", position: null, credentials: null, serviceIds: [] }, {} as never)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: "specialist", primarySpecialty: "implant_dentistry", position: null, credentials: null, serviceIds: [] }, {} as never)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.providers.saveProfile).not.toHaveBeenCalled();
  });

  it("saves a chosen position and credentials, and refuses a position not on the list", async () => {
    await setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: null, primarySpecialty: null, position: "consultant", credentials: "DMD", serviceIds: [] }, {} as never);
    expect(mocks.providers.saveProfile).toHaveBeenCalledWith(CLINIC_A, DENTIST_ID, expect.objectContaining({ position: "consultant", credentials: "DMD" }), {});
    await expect(setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: null, primarySpecialty: null, position: "janitor", credentials: null, serviceIds: [] }, {} as never)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("leaves the default profile alone when nothing was chosen", async () => {
    await setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: null, primarySpecialty: null, position: null, credentials: null, serviceIds: [] }, {} as never);
    expect(mocks.providers.saveProfile).not.toHaveBeenCalled();
  });

  it("saves chosen services from the price list, once each", async () => {
    mocks.catalog.findActiveByIds.mockResolvedValue([{ id: SERVICE_A, kind: "service" }]);
    await setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: null, primarySpecialty: null, position: null, credentials: null, serviceIds: [SERVICE_A, SERVICE_A] }, {} as never);
    expect(mocks.catalog.findActiveByIds).toHaveBeenCalledWith(CLINIC_A, [SERVICE_A], {});
    expect(mocks.providers.saveProfile).toHaveBeenCalledWith(CLINIC_A, DENTIST_ID, expect.objectContaining({ serviceIds: [SERVICE_A] }), {});
  });

  it("refuses a service that is archived or not a treatment", async () => {
    mocks.catalog.findActiveByIds.mockResolvedValue([]);
    await expect(setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: null, primarySpecialty: null, position: null, credentials: null, serviceIds: [SERVICE_A] }, {} as never)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    mocks.catalog.findActiveByIds.mockResolvedValue([{ id: SERVICE_A, kind: "product" }]);
    await expect(setInvitedClinicalProfile(CLINIC_A, DENTIST_ID, { designation: null, primarySpecialty: null, position: null, credentials: null, serviceIds: [SERVICE_A] }, {} as never)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    expect(mocks.providers.saveProfile).not.toHaveBeenCalled();
  });
});

describe("treatment areas", () => {
  const order = ["consultation_examination", "preventive_dentistry", "endodontics"];
  it("are the distinct categories of the assigned services, in the clinic's order, one per category", () => {
    const services = [{ categoryKey: "endodontics" }, { categoryKey: "preventive_dentistry" }, { categoryKey: "preventive_dentistry" }, { categoryKey: null }];
    expect(treatmentAreaKeys(services, order)).toEqual(["preventive_dentistry", "endodontics", "uncategorized"]);
  });

  it("drop a category once its last assigned service is gone", () => {
    expect(treatmentAreaKeys([{ categoryKey: "preventive_dentistry" }], order)).toEqual(["preventive_dentistry"]);
    expect(treatmentAreaKeys([], order)).toEqual([]);
  });
});
