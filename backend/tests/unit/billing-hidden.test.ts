import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@backend/generated/prisma/client";
import { makeUser } from "../helpers/fixtures";

// Billing off, as in production for the current contract; set before any module reads the flag.
const mocks = vi.hoisted(() => {
  process.env.FEATURE_BILLING = "false";
  return {
    repo: { listAll: vi.fn(), findById: vi.fn(), nameTaken: vi.fn(), create: vi.fn(), update: vi.fn(), assignedDentists: vi.fn() },
    settings: { findClinicSettings: vi.fn() },
    audit: vi.fn(),
    dashboard: { completedVisits: vi.fn(), invoicesByDentist: vi.fn() },
    billingReports: { billedTotals: vi.fn() },
  };
});

vi.mock("@backend/features/catalog/catalog.repository", () => ({ catalogRepository: mocks.repo }));
vi.mock("@backend/features/settings/settings.repository", () => ({ settingsRepository: mocks.settings }));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));
vi.mock("@backend/features/dashboard/dashboard.repository", () => ({ dashboardRepository: mocks.dashboard }));
vi.mock("@backend/features/billing/reports/billing-reports.repository", () => ({ billingReportsRepository: mocks.billingReports }));
vi.mock("@backend/features/appointments/appointments.service", () => ({}));
vi.mock("@backend/features/messaging/messaging.service", () => ({}));
vi.mock("@backend/lib/prisma", () => ({ prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({}) } }));

const { BILLING_ENABLED } = await import("@backend/config/features");
const { getPermissions, VISIBLE_MODULES } = await import("@backend/config/access");
const { pickableRoles } = await import("@backend/config/permissions");
const { createService, getServicesTable, listServices, restoreDefaultPriceList, updateService } = await import("@backend/features/catalog/catalog.service");
const { buildSystemPrompt } = await import("@backend/features/crwdforce/crwdforce.prompt");
const { DEFAULT_MIA_SETTINGS } = await import("@backend/features/crwdforce/crwdforce.types");
const { getOwnerMonth } = await import("@backend/features/dashboard/dashboard.service");
const { ACADEMY_QUESTIONS } = await import("@backend/features/academy/academy.questions");

const SERVICE_ID = "00000000-0000-4000-8000-700000000001";
const owner = makeUser("OWNER");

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

beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.nameTaken.mockResolvedValue(0);
  mocks.repo.findById.mockResolvedValue(row());
  mocks.repo.create.mockResolvedValue({ id: SERVICE_ID });
  mocks.repo.update.mockResolvedValue({ id: SERVICE_ID });
  mocks.settings.findClinicSettings.mockResolvedValue({ settings: {} });
});

it("runs with billing switched off", () => {
  expect(BILLING_ENABLED).toBe(false);
});

describe("access", () => {
  it("grants no billing permission to any role, the owner included", () => {
    for (const role of ["OWNER", "GENERAL_MANAGER", "ACCOUNTS"] as const) {
      expect(getPermissions(role).filter((p) => p.startsWith("billing.") || p === "dashboards.accounts")).toEqual([]);
    }
  });

  it("hides the billing windows and the Accounts role from pickers", () => {
    expect(VISIBLE_MODULES.map((m) => m.key)).not.toContain("billing");
    expect(VISIBLE_MODULES.map((m) => m.key)).not.toContain("dash_accounts");
    expect(pickableRoles("OWNER")).not.toContain("ACCOUNTS");
  });
});

describe("services", () => {
  it("lists dental services only, with no price, tax or HMO data", async () => {
    mocks.repo.listAll.mockResolvedValue([row(), row({ id: "m", code: "MED-1", name: "Amoxicillin", kind: "medicine" })]);
    const services = await listServices(owner);
    expect(services.map((s) => s.name)).toEqual(["Oral prophylaxis (cleaning)"]);
    expect(services[0]).toMatchObject({ price: 0, hmoCoverable: false });
  });

  it("sends the Services table no price, tax or HMO data, only dental services with their dentists", async () => {
    mocks.repo.listAll.mockResolvedValue([row(), row({ id: "m", code: "MED-1", name: "Amoxicillin", kind: "medicine" })]);
    mocks.repo.assignedDentists.mockResolvedValue([{ serviceId: SERVICE_ID, profile: { user: { fullName: "Dr. Ana Reyes" } } }]);
    const table = await getServicesTable(owner);
    expect(table.services).toEqual([expect.objectContaining({ name: "Oral prophylaxis (cleaning)", dentists: ["Dr. Ana Reyes"] })]);
    expect(JSON.stringify(table)).not.toMatch(/price|taxClass|vatable|hmo|₱/i);
  });

  it("keeps the stored price, tax class and HMO flag when a service is edited", async () => {
    await updateService(owner, SERVICE_ID, { name: "Cleaning", price: 0, kind: "service", hmoCoverable: false, durationMinutes: 45 });
    expect(mocks.repo.update).toHaveBeenCalledWith(SERVICE_ID, expect.objectContaining({ name: "Cleaning", durationMinutes: 45, price: 1300, taxClass: "vatable", hmoCoverable: true }), {});
  });

  it("adds a new service at ₱0 and refuses medicines and products", async () => {
    await createService(owner, { name: "Fluoride varnish", price: 0, kind: "service", hmoCoverable: false, durationMinutes: 30 });
    expect(mocks.repo.create).toHaveBeenCalledWith(owner.clinicId, expect.any(String), expect.objectContaining({ price: 0 }), {});
    await expect(createService(owner, { name: "Mouthwash", price: 0, kind: "product", hmoCoverable: false, durationMinutes: 0 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("hides medicines and products from editing and the price list restore", async () => {
    mocks.repo.findById.mockResolvedValue(row({ kind: "medicine" }));
    await expect(updateService(owner, SERVICE_ID, { name: "Amoxicillin", price: 0, kind: "service", hmoCoverable: false, durationMinutes: 30 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(restoreDefaultPriceList(owner)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mocks.repo.update).not.toHaveBeenCalled();
  });
});

describe("Mia", () => {
  const profile = { name: "iSmile Dental Home", tagline: "", phone: "", email: "", address: "Makati", vatRegistered: true, hours: [] };
  const system = buildSystemPrompt(DEFAULT_MIA_SETTINGS, { profile, services: [{ name: "Oral prophylaxis (cleaning)", price: 1300 }], products: [{ name: "Mouthwash", price: 250 }] });

  it("lists services without prices, products, VAT or HMO", () => {
    expect(system).toContain("Dental services offered: Oral prophylaxis (cleaning)");
    expect(system).not.toContain("₱");
    expect(system).not.toContain("Mouthwash");
    expect(system).not.toContain("VAT.");
  });

  it("is told never to quote prices, with English and Taglish answers", () => {
    expect(system).toContain("Never quote prices");
    expect(system).toContain("Our dentist will advise the cost during your consultation");
    expect(system).toContain("Ang dentist po namin ang magsasabi ng exact na cost");
  });

  it("still hands billing, refunds and HMO approvals to a person", () => {
    expect(system).toContain("- Complaints, billing or payment disputes, refunds, HMO approvals, or anyone asking for a person.");
  });
});

it("gives the owner visits per dentist this month, with no money", async () => {
  mocks.dashboard.completedVisits.mockResolvedValue([
    { patientId: "p1", dentist: { fullName: "Dr. Reyes" } },
    { patientId: "p2", dentist: { fullName: "Dr. Reyes" } },
  ]);
  const result = await getOwnerMonth(owner);
  expect(result).toMatchObject({ trend: [], visits: 2, patientsSeen: 2, team: [{ name: "Dr. Reyes", visits: 2, revenue: 0 }] });
  expect(mocks.dashboard.invoicesByDentist).not.toHaveBeenCalled();
  expect(mocks.billingReports.billedTotals).not.toHaveBeenCalled();
});

it("drops the billing drills from the academy", () => {
  const ids = ACADEMY_QUESTIONS.map((q) => q.id);
  for (const id of ["comm-hmo-quote", "comm-price-fast", "billing-cancel-invoice"]) expect(ids).not.toContain(id);
});
