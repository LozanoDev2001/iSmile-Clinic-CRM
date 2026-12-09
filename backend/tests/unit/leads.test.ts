import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@backend/generated/prisma/client";
import { grantKey } from "@backend/config/access";
import { CLINIC_A, makeUser, userIdFor } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  leads: {
    findDetail: vi.fn(),
    sourceExists: vi.fn(),
    contactByPhone: vi.fn(),
    createContact: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    setServices: vi.fn(),
    addActivity: vi.fn(),
    createPatientFromContact: vi.fn(),
    markContactAsPatient: vi.fn(),
    closedLeads: vi.fn(),
    closedCount: vi.fn(),
  },
  catalog: { findActive: vi.fn(), findActiveByIds: vi.fn(), searchTreatments: vi.fn() },
  categories: vi.fn(),
  patients: { maxPatientNumber: vi.fn(), isClinicDentist: vi.fn() },
  staff: { activeWithAccess: vi.fn() },
  book: vi.fn(),
  audit: vi.fn(),
  findPatientByContact: vi.fn(),
  findPatientOrThrow: vi.fn(),
  updatePatient: vi.fn(),
}));

vi.mock("@backend/features/leads/leads.repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/features/leads/leads.repository")>()),
  leadsRepository: mocks.leads,
}));
vi.mock("@backend/features/catalog/catalog.repository", () => ({ catalogRepository: mocks.catalog }));
vi.mock("@backend/features/settings/settings.repository", () => ({
  settingsRepository: { findClinicSettings: async () => ({ settings: { catalog: { categories: await mocks.categories() } } }) },
}));
vi.mock("@backend/features/users/staff.repository", () => ({ staffRepository: mocks.staff }));
vi.mock("@backend/features/patients/patients.repository", () => ({ patientsRepository: mocks.patients }));
vi.mock("@backend/features/appointments/appointments.service", () => ({ bookInTransaction: mocks.book }));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));
vi.mock("@backend/lib/prisma", () => ({ prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({ patient: { findUnique: mocks.findPatientByContact, findUniqueOrThrow: mocks.findPatientOrThrow, update: mocks.updatePatient } }) } }));

const { createLead, getClosedLeads, searchLeadTreatments, updateLead } = await import("@backend/features/leads/leads.service");

const LEAD_ID = "00000000-0000-4000-8000-c00000000001";
const CONTACT_ID = "00000000-0000-4000-8000-c00000000002";
const FRONT_DESK_ID = userIdFor("FRONT_DESK");
const DENTIST_ID = userIdFor("DENTIST");
const SERVICE_ID = "00000000-0000-4000-8000-700000000001";
const CLEANING_ID = "00000000-0000-4000-8000-700000000002";
const NAMES: Record<string, string> = { [SERVICE_ID]: "Clear aligner treatment, monthly", [CLEANING_ID]: "Cleaning" };
const PRICES: Record<string, number> = { [SERVICE_ID]: 5000, [CLEANING_ID]: 1200.5 };
const treatment = (id: string) => ({ service: { id, name: NAMES[id], active: true, price: new Prisma.Decimal(PRICES[id]) } });
const frontDesk = makeUser("FRONT_DESK");
const accounts = makeUser("ACCOUNTS");

/** A staff row as the repository returns it, with role grants that do or don't include working leads. */
const staff = (id: string, name: string, leadsFull: boolean) => ({
  id,
  fullName: name,
  userRoles: [{ role: { code: leadsFull ? "FRONT_DESK" : "DENTIST", rolePermissions: (leadsFull ? [grantKey("leads", "view"), grantKey("leads", "full")] : [grantKey("calendar", "view")]).map((k) => ({ permission: { resource: k.split(":")[0], action: k.split(":").slice(1).join(":") } })) } }],
  userPermissionOverrides: [],
});

const leadRow = (patch: Record<string, unknown> = {}) => ({
  id: LEAD_ID,
  contactId: CONTACT_ID,
  stage: "new",
  status: "open",
  hot: false,
  nextActionAt: null,
  attempts: 0,
  createdAt: new Date(),
  closedAt: null,
  closedReason: null,
  wonValue: null,
  message: null,
  contact: { fullName: "Carla Mendoza", phone: "+63 917 555 0301", email: null, preferredChannel: "viber" },
  source: null,
  interestedService: null,
  services: [],
  assignedTo: null,
  convertedPatient: null,
  appointment: null,
  leadActivities: [],
  ...patch,
});

const soon = () => new Date(Date.now() + 3_600_000);
const input = { fullName: "Carla Mendoza", phone: "+63 917 555 0301", email: "", preferredChannel: "viber", sourceId: "", interestedServiceIds: [] as string[], message: "", hot: true, assigneeId: "" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.staff.activeWithAccess.mockResolvedValue([staff(FRONT_DESK_ID, "Joy Ramirez", true), staff(DENTIST_ID, "Dr. Ana Reyes", false)]);
  mocks.leads.findDetail.mockResolvedValue(leadRow());
  mocks.leads.contactByPhone.mockResolvedValue(null);
  mocks.leads.createContact.mockResolvedValue({ id: CONTACT_ID });
  mocks.leads.create.mockResolvedValue({ id: LEAD_ID });
  mocks.catalog.findActive.mockResolvedValue({ id: SERVICE_ID, name: "Clear aligner treatment, monthly", price: new Prisma.Decimal(5000) });
  mocks.catalog.findActiveByIds.mockImplementation(async (_c: string, ids: string[]) => ids.map((id) => ({ id, name: NAMES[id] ?? "Other" })));
  mocks.patients.maxPatientNumber.mockResolvedValue(7);
  mocks.patients.isClinicDentist.mockResolvedValue(1);
  mocks.findPatientOrThrow.mockResolvedValue({ primaryDentistId: DENTIST_ID });
  mocks.leads.createPatientFromContact.mockResolvedValue({ id: "new-patient" });
  mocks.findPatientByContact.mockResolvedValue(null);
  mocks.book.mockResolvedValue({ id: "appt-1" });
});

describe("createLead", () => {
  it("creates a contact and an unassigned lead", async () => {
    await expect(createLead(frontDesk, input)).resolves.toEqual({ id: LEAD_ID, existingPatientNo: null });
    expect(mocks.leads.create).toHaveBeenCalledWith(expect.objectContaining({ contactId: CONTACT_ID, stage: "new", hot: true, assignedToId: null, nextActionAt: null }), expect.anything());
  });

  it("schedules the first call when someone is assigned", async () => {
    await createLead(frontDesk, { ...input, assigneeId: FRONT_DESK_ID });
    const [data] = mocks.leads.create.mock.calls[0];
    expect(data.stage).toBe("assigned");
    expect(data.nextActionAt.getTime() - Date.now()).toBeLessThanOrEqual(3_600_000);
  });

  it("reuses an existing patient's contact instead of creating a duplicate", async () => {
    mocks.leads.contactByPhone.mockResolvedValue({ id: "c-existing", phone: "0917 555 0301", patient: { id: "p1", patientNo: "P-0003" }, leads: [] });
    await expect(createLead(frontDesk, input)).resolves.toEqual({ id: LEAD_ID, existingPatientNo: "P-0003" });
    expect(mocks.leads.createContact).not.toHaveBeenCalled();
    expect(mocks.leads.create.mock.calls[0][0]).toMatchObject({ contactId: "c-existing" });
  });

  it("refuses a second open lead for the same number", async () => {
    mocks.leads.contactByPhone.mockResolvedValue({ id: "c-existing", phone: "+63 917 555 0301", patient: null, leads: [{ id: "other" }] });
    await expect(createLead(frontDesk, input)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("only assigns staff who can work leads", async () => {
    await expect(createLead(frontDesk, { ...input, assigneeId: DENTIST_ID })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("needs a way to reach them, and permission to add leads", async () => {
    await expect(createLead(frontDesk, { ...input, phone: "", email: "" })).rejects.toThrow();
    await expect(createLead(accounts, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("updateLead", () => {
  it("counts call attempts on a retry", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ stage: "assigned", attempts: 2 }));
    await updateLead(frontDesk, LEAD_ID, { type: "retry", assigneeId: FRONT_DESK_ID, result: "no_answer", nextAt: soon() });
    expect(mocks.leads.update).toHaveBeenCalledWith(LEAD_ID, expect.objectContaining({ stage: "assigned", attempts: 3 }), expect.anything());
    expect(mocks.leads.addActivity.mock.calls[0][0].content).toContain("Call attempt 3 · no answer");
  });

  it("adds a won lead to Patients when no consult was booked", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(SERVICE_ID)] }));
    await updateLead(frontDesk, LEAD_ID, { type: "won", assigneeId: FRONT_DESK_ID, dentistId: DENTIST_ID });
    expect(mocks.leads.createPatientFromContact).toHaveBeenCalledWith(expect.objectContaining({ contactId: CONTACT_ID, patientNo: "P-0008", primaryDentistId: DENTIST_ID }), expect.anything());
    expect(mocks.leads.update).toHaveBeenCalledWith(LEAD_ID, expect.objectContaining({ status: "won", convertedPatientId: "new-patient" }), expect.anything());
  });

  it("keeps the existing patient when a won lead already converted", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(SERVICE_ID)], convertedPatient: { id: "p1", patientNo: "P-0001" } }));
    await updateLead(frontDesk, LEAD_ID, { type: "won", assigneeId: FRONT_DESK_ID, dentistId: DENTIST_ID });
    expect(mocks.leads.createPatientFromContact).not.toHaveBeenCalled();
    expect(mocks.leads.update).toHaveBeenCalledWith(LEAD_ID, expect.objectContaining({ convertedPatientId: "p1", convertedAt: undefined }), expect.anything());
  });

  it("makes the chosen dentist the won patient's attending dentist", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(SERVICE_ID)], convertedPatient: { id: "p1", patientNo: "P-0001" } }));
    mocks.findPatientOrThrow.mockResolvedValue({ primaryDentistId: null });
    await updateLead(frontDesk, LEAD_ID, { type: "won", assigneeId: FRONT_DESK_ID, dentistId: DENTIST_ID });
    expect(mocks.updatePatient).toHaveBeenCalledWith({ where: { id: "p1" }, data: { primaryDentistId: DENTIST_ID } });
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ resourceId: "p1", metadata: { fromDentistId: null, toDentistId: DENTIST_ID, fromLead: LEAD_ID } }), expect.anything());
  });

  it("needs a clinic dentist to win a lead", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(SERVICE_ID)] }));
    await expect(updateLead(frontDesk, LEAD_ID, { type: "won", assigneeId: FRONT_DESK_ID } as never)).rejects.toThrow();
    mocks.patients.isClinicDentist.mockResolvedValue(0);
    await expect(updateLead(frontDesk, LEAD_ID, { type: "won", assigneeId: FRONT_DESK_ID, dentistId: DENTIST_ID })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.leads.update).not.toHaveBeenCalled();
  });

  it("values a won lead at the total price of its treatments, and needs at least one", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(SERVICE_ID), treatment(CLEANING_ID)] }));
    await updateLead(frontDesk, LEAD_ID, { type: "won", assigneeId: FRONT_DESK_ID, dentistId: DENTIST_ID });
    expect(mocks.leads.update).toHaveBeenCalledWith(LEAD_ID, expect.objectContaining({ status: "won", wonValue: 6200.5 }), expect.anything());
    expect(mocks.leads.setServices).not.toHaveBeenCalled();
    expect(mocks.leads.addActivity.mock.calls[0][0].content).toBe("Won · Clear aligner treatment, monthly, Cleaning");

    mocks.leads.findDetail.mockResolvedValue(leadRow());
    await expect(updateLead(frontDesk, LEAD_ID, { type: "won", assigneeId: FRONT_DESK_ID, dentistId: DENTIST_ID })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("books a consult by turning the lead into a patient", async () => {
    await updateLead(frontDesk, LEAD_ID, { type: "book_consult", assigneeId: FRONT_DESK_ID, serviceId: SERVICE_ID, dentistId: DENTIST_ID, date: "2099-01-05", startMinutes: 540, durationMinutes: 30, note: null });
    expect(mocks.leads.createPatientFromContact).toHaveBeenCalledWith({ clinicId: CLINIC_A, contactId: CONTACT_ID, patientNo: "P-0008", primaryDentistId: DENTIST_ID }, expect.anything());
    expect(mocks.book).toHaveBeenCalledWith(frontDesk, expect.objectContaining({ patientId: "new-patient", bookingSource: "lead" }), expect.anything(), expect.anything());
    expect(mocks.leads.update).toHaveBeenCalledWith(LEAD_ID, expect.objectContaining({ stage: "consult_booked", appointmentId: "appt-1", convertedPatientId: "new-patient" }), expect.anything());
  });

  it("books an existing patient without creating another record", async () => {
    mocks.findPatientByContact.mockResolvedValue({ id: "p-existing" });
    await updateLead(frontDesk, LEAD_ID, { type: "book_consult", assigneeId: FRONT_DESK_ID, serviceId: null, dentistId: DENTIST_ID, date: "2099-01-05", startMinutes: 540, durationMinutes: 30, note: null });
    expect(mocks.leads.createPatientFromContact).not.toHaveBeenCalled();
    expect(mocks.book.mock.calls[0][1]).toMatchObject({ patientId: "p-existing" });
  });

  it("protects closed leads until they are reopened", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ status: "lost", closedReason: "Price or budget" }));
    await expect(updateLead(frontDesk, LEAD_ID, { type: "follow_up", assigneeId: FRONT_DESK_ID, reason: "Comparing two clinics", nextAt: soon() })).rejects.toMatchObject({ code: "CONFLICT" });
    await updateLead(frontDesk, LEAD_ID, { type: "reopen", assigneeId: FRONT_DESK_ID, nextAt: soon() });
    expect(mocks.leads.update).toHaveBeenCalledWith(LEAD_ID, expect.objectContaining({ status: "open", stage: "assigned", closedReason: null }), expect.anything());
  });

  it("refuses call-backs scheduled hours in the past", async () => {
    const past = new Date(Date.now() - 3 * 3_600_000);
    await expect(updateLead(frontDesk, LEAD_ID, { type: "assign", assigneeId: FRONT_DESK_ID, nextAt: past })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("allows notes on any lead without changing it", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ status: "won" }));
    await updateLead(frontDesk, LEAD_ID, { type: "note", note: "Asked about HMO coverage" });
    expect(mocks.leads.update).not.toHaveBeenCalled();
    expect(mocks.leads.addActivity).toHaveBeenCalledWith(expect.objectContaining({ activityType: "note", content: "Asked about HMO coverage" }), expect.anything());
  });

  it("sets several treatments without moving the lead or changing who is calling", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ stage: "follow_up", assignedTo: { id: FRONT_DESK_ID, fullName: "Joy Ramirez" } }));
    await updateLead(frontDesk, LEAD_ID, { type: "set_services", serviceIds: [SERVICE_ID, CLEANING_ID, SERVICE_ID], expectedServiceIds: [] });
    expect(mocks.leads.update).not.toHaveBeenCalled();
    expect(mocks.leads.setServices).toHaveBeenCalledWith(LEAD_ID, [SERVICE_ID, CLEANING_ID], expect.anything());
    expect(mocks.leads.addActivity).toHaveBeenCalledWith(expect.objectContaining({ activityType: "set_services", content: "Treatments · added Clear aligner treatment, monthly, Cleaning" }), expect.anything());
  });

  it("logs what changed, refuses a no-op, and checks the price list", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(CLEANING_ID)] }));
    await updateLead(frontDesk, LEAD_ID, { type: "set_services", serviceIds: [SERVICE_ID], expectedServiceIds: [CLEANING_ID] });
    expect(mocks.leads.addActivity.mock.calls[0][0].content).toBe("Treatments · added Clear aligner treatment, monthly · removed Cleaning");

    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(SERVICE_ID)] }));
    await expect(updateLead(frontDesk, LEAD_ID, { type: "set_services", serviceIds: [SERVICE_ID], expectedServiceIds: [SERVICE_ID] })).rejects.toMatchObject({ code: "CONFLICT" });

    mocks.leads.findDetail.mockResolvedValue(leadRow());
    mocks.catalog.findActiveByIds.mockResolvedValue([]);
    await expect(updateLead(frontDesk, LEAD_ID, { type: "set_services", serviceIds: [SERVICE_ID], expectedServiceIds: [] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("refuses to overwrite treatments someone else changed since the editor opened the lead", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(CLEANING_ID)] }));
    await expect(updateLead(frontDesk, LEAD_ID, { type: "set_services", serviceIds: [SERVICE_ID], expectedServiceIds: [] })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.leads.setServices).not.toHaveBeenCalled();
  });

  it("keeps a treatment taken off the price list when other treatments change, but won't add a new archived one", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(CLEANING_ID)] }));
    mocks.catalog.findActiveByIds.mockImplementation(async (_c: string, ids: string[]) => ids.filter((id) => id !== CLEANING_ID).map((id) => ({ id, name: NAMES[id] })));
    await updateLead(frontDesk, LEAD_ID, { type: "set_services", serviceIds: [CLEANING_ID, SERVICE_ID], expectedServiceIds: [CLEANING_ID] });
    expect(mocks.catalog.findActiveByIds).toHaveBeenCalledWith(CLINIC_A, [SERVICE_ID], expect.anything());
    expect(mocks.leads.setServices).toHaveBeenCalledWith(LEAD_ID, [CLEANING_ID, SERVICE_ID], expect.anything());

    mocks.leads.findDetail.mockResolvedValue(leadRow());
    await expect(updateLead(frontDesk, LEAD_ID, { type: "set_services", serviceIds: [CLEANING_ID], expectedServiceIds: [] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("makes the treatment a plan or win names the main one, keeping the others", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ services: [treatment(CLEANING_ID), treatment(SERVICE_ID)] }));
    await updateLead(frontDesk, LEAD_ID, { type: "plan_sent", assigneeId: FRONT_DESK_ID, serviceId: SERVICE_ID, nextAt: soon() });
    expect(mocks.leads.setServices).toHaveBeenCalledWith(LEAD_ID, [SERVICE_ID, CLEANING_ID], expect.anything());
  });

  it("keeps the treatments of closed leads fixed, and needs permission to update leads", async () => {
    mocks.leads.findDetail.mockResolvedValue(leadRow({ status: "won" }));
    await expect(updateLead(frontDesk, LEAD_ID, { type: "set_services", serviceIds: [SERVICE_ID], expectedServiceIds: [] })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(updateLead(accounts, LEAD_ID, { type: "set_services", serviceIds: [SERVICE_ID], expectedServiceIds: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getClosedLeads", () => {
  const card = (patch: Record<string, unknown>) => ({ stage: "follow_up", closedReason: null, wonValue: null, source: { id: "s1", name: "TikTok" }, createdAt: new Date("2026-10-01T00:00:00Z"), closedAt: new Date("2026-10-05T00:00:00Z"), ...patch });

  it("sums up terminated leads by reason, stage and platform", async () => {
    mocks.leads.closedLeads.mockResolvedValue([card({ closedReason: "Price or budget" }), card({ closedReason: "Price or budget", stage: "assigned" }), card({ closedReason: "Chose another clinic", source: null })]);
    mocks.leads.closedCount.mockResolvedValue(1);
    const r = await getClosedLeads(frontDesk, { status: "lost", month: "2026-10" });
    expect(mocks.leads.closedCount).toHaveBeenCalledWith(CLINIC_A, "won", expect.objectContaining({ from: expect.any(Date) }));
    expect(r).toMatchObject({ total: 3, otherTotal: 1, avgDaysToWin: null });
    expect(r.reasons).toEqual([{ label: "Price or budget", count: 2 }, { label: "Chose another clinic", count: 1 }]);
    expect(r.stages[0]).toEqual({ label: "follow_up", count: 2 });
    expect(r.sources).toEqual([{ label: "TikTok", count: 2 }]);
  });

  it("covers every month and averages the days to win", async () => {
    mocks.leads.closedLeads.mockResolvedValue([card({ wonValue: 5000 }), card({ wonValue: 15000, closedAt: new Date("2026-10-07T00:00:00Z") })]);
    mocks.leads.closedCount.mockResolvedValue(0);
    const r = await getClosedLeads(frontDesk, { status: "won", month: "all" });
    expect(mocks.leads.closedLeads).toHaveBeenCalledWith(CLINIC_A, "won", undefined);
    expect(r).toMatchObject({ total: 2, value: 20000, avgDaysToWin: 5 });
  });
});

describe("searchLeadTreatments", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `Treatment ${i}`, categoryKey: null }));

  it("asks the database for one page plus one, to know whether more exist", async () => {
    mocks.catalog.searchTreatments.mockResolvedValue(rows(51));
    const page = await searchLeadTreatments(frontDesk, { q: " crown ", category: "all", page: 2 });
    expect(mocks.catalog.searchTreatments).toHaveBeenCalledWith(CLINIC_A, { q: "crown", category: null, skip: 100, take: 51 });
    expect(page.items).toHaveLength(50);
    expect(page.hasMore).toBe(true);
  });

  it("filters by one category, or by treatments outside every switched-on category", async () => {
    mocks.catalog.searchTreatments.mockResolvedValue(rows(3));
    await searchLeadTreatments(frontDesk, { category: "orthodontics" });
    expect(mocks.catalog.searchTreatments.mock.calls[0][1].category).toEqual({ key: "orthodontics" });

    mocks.categories.mockResolvedValue([{ key: "orthodontics", label: "Orthodontics", active: true }, { key: "old", label: "Old", active: false }]);
    await expect(searchLeadTreatments(frontDesk, { category: "uncategorized" })).resolves.toMatchObject({ hasMore: false });
    expect(mocks.catalog.searchTreatments.mock.calls[1][1].category).toEqual({ uncategorizedBesides: ["orthodontics"] });
  });

  it("is limited to people who can see leads", async () => {
    await expect(searchLeadTreatments(accounts, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
