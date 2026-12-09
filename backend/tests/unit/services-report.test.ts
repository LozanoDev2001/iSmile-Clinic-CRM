import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@backend/generated/prisma/client";
import { CLINIC_A, makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  reports: { serviceInvoices: vi.fn(), serviceAppointments: vi.fn() },
  settings: { findClinicSettings: vi.fn() },
}));

vi.mock("@backend/features/reports/reports.repository", () => ({ reportsRepository: mocks.reports }));
vi.mock("@backend/features/settings/settings.repository", () => ({ settingsRepository: mocks.settings }));
vi.mock("@backend/lib/prisma", () => ({ prisma: {} }));

const { getServicesReport } = await import("@backend/features/reports/services-report.service");

const d = (n: number) => new Prisma.Decimal(n);
const line = (name: string, kind: string, categoryKey: string | null, lineTotal: number, qty = 1, taxType = "vat", discount = 0) => ({
  qty: d(qty),
  lineTotal: d(lineTotal),
  discount: d(discount),
  taxType,
  description: name,
  service: { name, kind, categoryKey },
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.settings.findClinicSettings.mockResolvedValue({ settings: { catalog: { categories: [{ key: "endodontics", label: "Endodontics", active: true }] } } });
  mocks.reports.serviceInvoices.mockResolvedValue([
    {
      grandTotal: d(14000),
      hmoDue: d(0),
      dentist: { fullName: "Dr. Reyes" },
      appointment: null,
      invoiceItems: [line("Root canal treatment", "service", "endodontics", 11200), line("Pain relief", "medicine", null, 2800, 2, "exempt_item")],
    },
    { grandTotal: d(1120), hmoDue: d(800), dentist: null, appointment: { dentist: { fullName: "Dr. Lim" } }, invoiceItems: [line("Consultation", "service", null, 1120)] },
  ]);
  const at = (h: number) => new Date(Date.UTC(2026, 11, 3, h));
  mocks.reports.serviceAppointments.mockResolvedValue([
    { startsAt: at(1), endsAt: at(2), services: [{ service: { name: "Consultation" } }] },
    { startsAt: at(3), endsAt: at(5), services: [{ service: { name: "Root canal treatment" } }, { service: { name: "Consultation" } }] },
  ]);
});

describe("getServicesReport", () => {
  it("adds up revenue without VAT by service, category and dentist, counting procedures only for dental services", async () => {
    const r = await getServicesReport(makeUser("OWNER"), { month: "2026-12" });
    expect(mocks.reports.serviceInvoices).toHaveBeenCalledWith(CLINIC_A, expect.any(Date), expect.any(Date));
    expect(r.byService[0]).toEqual({ label: "Root canal treatment", count: 1, revenue: 10000 });
    expect(r.byCategory).toEqual(
      expect.arrayContaining([
        { label: "Endodontics", count: 1, revenue: 10000 },
        { label: "Medicines and products", count: 2, revenue: 2800 },
        { label: "Uncategorized", count: 1, revenue: 1000 },
      ]),
    );
    expect(r.byDentist).toEqual([
      { label: "Dr. Reyes", count: 1, revenue: 12800 },
      { label: "Dr. Lim", count: 1, revenue: 1000 },
    ]);
    expect(r.procedures).toBe(2);
    expect(r.revenue).toBe(13800);
  });

  it("splits HMO and self-paying bills and measures bookings and their length", async () => {
    const r = await getServicesReport(makeUser("OWNER"), { month: "2026-12" });
    expect(r.payerMix).toEqual([
      { label: "HMO", invoices: 1, total: 1120 },
      { label: "Self-paying", invoices: 1, total: 14000 },
    ]);
    expect(r.bookings).toMatchObject({ total: 2, averageMinutes: 90 });
    expect(r.bookings.byService[0]).toEqual({ label: "Consultation", bookings: 2, share: 1, bookedMinutes: 180, averageMinutes: 90 });
  });

  it("is limited to people who can see reports", async () => {
    await expect(getServicesReport(makeUser("DENTAL_ASSISTANT"), {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
