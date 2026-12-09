import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@backend/generated/prisma/client";
import { CLINIC_A, makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: { listAll: vi.fn(), findById: vi.fn(), nameTaken: vi.fn(), create: vi.fn(), update: vi.fn(), idsInCategory: vi.fn(), setActive: vi.fn(), upcomingBookings: vi.fn(), listActive: vi.fn() },
  dentistServiceWrites: vi.fn(),
  settings: { findClinicSettings: vi.fn(), setSettingsField: vi.fn() },
  audit: vi.fn(),
}));

vi.mock("@backend/features/catalog/catalog.repository", () => ({ catalogRepository: mocks.repo }));
vi.mock("@backend/features/settings/settings.repository", () => ({ settingsRepository: mocks.settings }));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));
// Any write to dentist_services from the catalog would land here; the price list must never make one.
vi.mock("@backend/lib/prisma", () => ({
  prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({}), dentistService: new Proxy({}, { get: () => mocks.dentistServiceWrites }) },
}));

const { changeTreatmentCategory, countUpcomingBookings, createService, listServices, offeredServices, setServiceActive, updateService } = await import("@backend/features/catalog/catalog.service");

const SERVICE_ID = "00000000-0000-4000-8000-700000000001";
const owner = makeUser("OWNER");
const frontDesk = makeUser("FRONT_DESK");

const row = (overrides: Record<string, unknown> = {}) => ({
  id: SERVICE_ID,
  code: "PROPH",
  name: "Oral prophylaxis (cleaning)",
  description: null,
  price: new Prisma.Decimal("1300.00"),
  kind: "service",
  taxClass: "vatable",
  hmoCoverable: true,
  durationMinutes: 60,
  categoryKey: "preventive_dentistry",
  bookable: true,
  active: true,
  ...overrides,
});

const input = { name: "  Fluoride   varnish ", price: 800, kind: "service" as const, hmoCoverable: true, durationMinutes: 30 };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.nameTaken.mockResolvedValue(0);
  mocks.repo.findById.mockResolvedValue(row());
  mocks.repo.create.mockResolvedValue({ id: SERVICE_ID });
  mocks.repo.update.mockResolvedValue({ id: SERVICE_ID });
  mocks.settings.findClinicSettings.mockResolvedValue({ settings: {} });
});

describe("listServices", () => {
  it("lists every item with prices as numbers, active first", async () => {
    mocks.repo.listAll.mockResolvedValue([
      row({ id: "x", active: false, code: "S-1" }),
      row(),
    ]);
    const list = await listServices(owner);
    expect(mocks.repo.listAll).toHaveBeenCalledWith(CLINIC_A);
    expect(list[0]).toMatchObject({ price: 1300, active: true });
    expect(list[0]).not.toHaveProperty("dentists");
    expect(list[1]).toMatchObject({ active: false });
  });
});

describe("createService", () => {
  it("normalises the name, generates a code and audits the change, without assigning any dentist", async () => {
    await createService(owner, input);
    expect(mocks.repo.create).toHaveBeenCalledWith(
      CLINIC_A,
      expect.stringMatching(/^S-[0-9A-F]{8}$/),
      expect.objectContaining({ name: "Fluoride varnish", categoryKey: null, taxClass: "vatable", bookable: true, active: true, description: null }),
      {},
    );
    expect(mocks.dentistServiceWrites).not.toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "service.created", clinicId: CLINIC_A }), {});
  });

  it("rejects a name already on the list", async () => {
    mocks.repo.nameTaken.mockResolvedValue(1);
    await expect(createService(owner, input)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it.each([
    ["an active item at ₱0", { price: 0 }],
    ["more than 2 decimals", { price: 10.005 }],
    ["a too-short name", { name: "ab" }],
    ["a service with no duration", { durationMinutes: 0 }],
    ["a duration off the 15-minute step", { durationMinutes: 40 }],
    ["a duration over 4 hours", { durationMinutes: 255 }],
  ])("rejects %s", async (_label, patch) => {
    await expect(createService(owner, { ...input, ...patch })).rejects.toThrow();
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it("accepts an inactive draft without a price", async () => {
    await createService(owner, { ...input, price: 0, active: false });
    expect(mocks.repo.create).toHaveBeenCalledWith(CLINIC_A, expect.any(String), expect.objectContaining({ price: 0, active: false }), {});
  });

  it.each(["medicine", "product"] as const)("stores no duration, category or booking for a %s", async (kind) => {
    await createService(owner, { ...input, kind, durationMinutes: 0, categoryKey: "orthodontics" });
    expect(mocks.repo.create).toHaveBeenCalledWith(CLINIC_A, expect.any(String), expect.objectContaining({ kind, durationMinutes: null, categoryKey: null, bookable: false }), {});
  });

  it("requires full Settings access", async () => {
    await expect(createService(frontDesk, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("updateService", () => {
  it("excludes the service itself from the duplicate-name check and records before and after", async () => {
    await updateService(owner, SERVICE_ID, input);
    expect(mocks.repo.nameTaken).toHaveBeenCalledWith(CLINIC_A, "Fluoride varnish", SERVICE_ID, {});
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "service.updated", before: expect.objectContaining({ price: 1300 }) }), {});
  });

  it("leaves the dentists assigned in Team & roles untouched", async () => {
    await updateService(owner, SERVICE_ID, input);
    expect(mocks.repo.update).toHaveBeenCalledWith(SERVICE_ID, expect.not.objectContaining({ dentists: expect.anything() }), {});
    expect(mocks.dentistServiceWrites).not.toHaveBeenCalled();
  });

  it("returns not found for a service outside the clinic", async () => {
    mocks.repo.findById.mockResolvedValue(null);
    await expect(updateService(owner, SERVICE_ID, input)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mocks.repo.update).not.toHaveBeenCalled();
  });
});


const CATEGORIES = [
  { key: "consultation_examination", label: "Consultation & Examination", active: true },
  { key: "orthodontics", label: "Orthodontics", active: true },
  { key: "diagnostics", label: "Diagnostics & Imaging", active: false },
];
const savedCategories = () => mocks.settings.setSettingsField.mock.calls[0][4] as { key: string; label: string; active: boolean }[];

describe("changeTreatmentCategory", () => {
  beforeEach(() => mocks.settings.findClinicSettings.mockResolvedValue({ settings: { catalog: { categories: CATEGORIES } } }));

  it("switches a category off without touching its services, and audits the change", async () => {
    await changeTreatmentCategory(owner, { type: "active", key: "orthodontics", active: false });
    expect(savedCategories().map((c) => [c.key, c.active])).toEqual([
      ["consultation_examination", true],
      ["orthodontics", false],
      ["diagnostics", false],
    ]);
    expect(mocks.repo.update).not.toHaveBeenCalled();
    expect(mocks.repo.setActive).not.toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "clinic.treatment_categories.updated", metadata: expect.objectContaining({ change: { type: "active", key: "orthodontics", active: false } }) }), {});
  });

  it("moves a category, which is the order booking and Mia use", async () => {
    await changeTreatmentCategory(owner, { type: "move", key: "orthodontics", direction: "up" });
    expect(savedCategories().map((c) => c.key)).toEqual(["orthodontics", "consultation_examination", "diagnostics"]);
  });

  it("refuses a name another category already has", async () => {
    await expect(changeTreatmentCategory(owner, { type: "rename", key: "orthodontics", label: "diagnostics & imaging" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.settings.setSettingsField).not.toHaveBeenCalled();
  });

  it("adds a category with a key made from its name", async () => {
    await changeTreatmentCategory(owner, { type: "add", label: "Sleep Dentistry" });
    expect(savedCategories().at(-1)).toMatchObject({ key: "sleep_dentistry", label: "Sleep Dentistry", active: true });
  });

  it("deletes a category only when nothing is filed under it, switched-off services included", async () => {
    mocks.repo.idsInCategory.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    await expect(changeTreatmentCategory(owner, { type: "delete", key: "orthodontics" })).rejects.toMatchObject({ message: "Move or delete its 2 services first." });
    expect(mocks.settings.setSettingsField).not.toHaveBeenCalled();

    mocks.repo.idsInCategory.mockResolvedValue([]);
    await changeTreatmentCategory(owner, { type: "delete", key: "orthodontics" });
    expect(savedCategories().map((c) => c.key)).toEqual(["consultation_examination", "diagnostics"]);
  });

  it("needs full Settings access", async () => {
    await expect(changeTreatmentCategory(frontDesk, { type: "active", key: "orthodontics", active: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("setServiceActive", () => {
  it("switches only the service's own setting and audits it", async () => {
    await setServiceActive(owner, SERVICE_ID, false);
    expect(mocks.repo.setActive).toHaveBeenCalledWith(SERVICE_ID, false, {});
    expect(mocks.repo.update).not.toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "service.updated", before: { active: true }, metadata: { active: false } }), {});
  });

  it("checks the name is free before switching a service back on", async () => {
    mocks.repo.findById.mockResolvedValue(row({ active: false }));
    mocks.repo.nameTaken.mockResolvedValue(1);
    await expect(setServiceActive(owner, SERVICE_ID, true)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.repo.setActive).not.toHaveBeenCalled();
  });
});

describe("countUpcomingBookings", () => {
  it("counts upcoming bookings across every service in a category", async () => {
    mocks.repo.idsInCategory.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    mocks.repo.upcomingBookings.mockResolvedValue(3);
    await expect(countUpcomingBookings(owner, { categoryKey: "orthodontics" })).resolves.toBe(3);
    expect(mocks.repo.upcomingBookings).toHaveBeenCalledWith(CLINIC_A, ["a", "b"], expect.any(Date));
  });
});

describe("offeredServices", () => {
  it("lists services in category order and leaves out switched-off categories and products", async () => {
    mocks.settings.findClinicSettings.mockResolvedValue({ settings: { catalog: { categories: CATEGORIES } } });
    mocks.repo.listActive.mockResolvedValue([
      row({ id: "1", code: "S-1", name: "Braces adjustment", categoryKey: "orthodontics" }),
      row({ id: "2", code: "S-2", name: "Panoramic X-ray", categoryKey: "diagnostics" }),
      row({ id: "3", code: "S-3", name: "Check-up", categoryKey: "consultation_examination" }),
      row({ id: "4", code: "S-4", name: "Mouthwash", kind: "product", categoryKey: null }),
      row({ id: "5", code: "S-5", name: "Night guard", categoryKey: null }),
    ]);
    expect((await offeredServices(CLINIC_A)).map((s) => s.name)).toEqual(["Check-up", "Braces adjustment", "Night guard"]);
  });
});
