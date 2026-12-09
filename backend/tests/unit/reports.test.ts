import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@backend/generated/prisma/client";
import { makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: { invoices: vi.fn(), payments: vi.fn(), leadsCreated: vi.fn(), leadsCreatedCount: vi.fn(), leadsClosed: vi.fn(), leadCalls: vi.fn() },
}));
vi.mock("@backend/features/reports/reports.repository", () => ({ reportsRepository: mocks.repo }));

const { addMonths, getLeadsReport, getSalesReport } = await import("@backend/features/reports/reports.service");

const owner = makeUser("OWNER");
const d = (n: number) => new Prisma.Decimal(n);

const invoice = (patch: Record<string, unknown> = {}) => ({
  id: "i1",
  number: "SI-0000001",
  issuedAt: new Date(),
  status: "paid",
  subtotal: d(2000),
  discountTotal: d(0),
  taxTotal: d(240),
  grandTotal: d(2240),
  hmoDue: d(0),
  discountType: "none",
  payer: null,
  patient: { patientNo: "P-0001", contact: { fullName: "Maria Lopez" } },
  appointment: { dentist: { id: "dr", fullName: "Dr. Ana Reyes" } },
  invoiceItems: [{ description: "Oral prophylaxis (cleaning)" }],
  paymentAllocations: [{ amount: d(2240), payment: { status: "posted" } }],
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.invoices.mockResolvedValue([]);
  mocks.repo.payments.mockResolvedValue([]);
  mocks.repo.leadsCreated.mockResolvedValue([]);
  mocks.repo.leadsClosed.mockResolvedValue([]);
  mocks.repo.leadsCreatedCount.mockResolvedValue(0);
  mocks.repo.leadCalls.mockResolvedValue([]);
});

describe("periods", () => {
  it("shifts months across years", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-11", 3)).toBe("2027-02");
  });

});

describe("getSalesReport", () => {
  it("totals the month and splits it by payer, dentist and payment method", async () => {
    mocks.repo.invoices.mockResolvedValue([
      invoice(),
      invoice({ id: "i2", discountType: "sc", subtotal: d(1300), discountTotal: d(260), taxTotal: d(0), grandTotal: d(1040), paymentAllocations: [] }),
      invoice({ id: "i3", payer: { name: "Maxicare" }, grandTotal: d(2240), hmoDue: d(560), paymentAllocations: [{ amount: d(1000), payment: { status: "posted" } }] }),
      invoice({ id: "i4", status: "void" }),
    ]);
    mocks.repo.payments.mockResolvedValue([{ amount: d(2240), method: "cash" }, { amount: d(1000), method: "gcash" }]);
    const r = await getSalesReport(owner, { month: "2026-11" });
    expect(r).toMatchObject({ invoiceCount: 3, gross: 5300, discounts: 260, vat: 480, total: 5520, collected: 3240, unpaid: 1720 });
    expect(r.byPayer.map((p) => p.label)).toEqual(["Self-pay", "Maxicare", "Senior citizen"]);
    expect(r.byMethod).toEqual([
      { label: "cash", value: 2240 },
      { label: "gcash", value: 1000 },
    ]);
    expect(r.invoices).toHaveLength(4);
    expect(r.invoices.find((i) => i.id === "i4")?.balance).toBe(0);
  });
});

describe("getLeadsReport", () => {
  it("works out the win rate and value by platform", async () => {
    const joy = { fullName: "Joy Ramirez" };
    mocks.repo.leadsCreated.mockResolvedValue([
      { status: "won", appointmentId: "a1", source: { name: "Facebook" }, assignedTo: joy, leadActivities: [{ activityType: "assign" }, { activityType: "book_consult" }] },
      { status: "open", appointmentId: null, source: { name: "Facebook" }, assignedTo: joy, leadActivities: [{ activityType: "assign" }] },
      { status: "open", appointmentId: null, source: null, assignedTo: null, leadActivities: [] },
    ]);
    const created = new Date("2026-11-02T00:00:00Z");
    mocks.repo.leadsClosed.mockImplementation((_c: string, from: Date) =>
      from < new Date("2026-10-15T00:00:00Z")
        ? [{ status: "won", wonValue: d(5000), closedReason: null, createdAt: created, closedAt: created, source: null, assignedTo: null }]
        : [
            { status: "won", wonValue: d(15000), closedReason: null, createdAt: created, closedAt: new Date("2026-11-06T00:00:00Z"), source: { name: "Facebook" }, assignedTo: joy },
            { status: "lost", wonValue: null, closedReason: "Price or budget", createdAt: created, closedAt: created, source: { name: "Facebook" }, assignedTo: joy },
            { status: "lost", wonValue: null, closedReason: "Price or budget", createdAt: created, closedAt: created, source: null, assignedTo: null },
          ],
    );
    mocks.repo.leadsCreatedCount.mockResolvedValue(2);
    mocks.repo.leadCalls.mockResolvedValue([{ actor: joy }, { actor: joy }, { actor: null }]);
    const r = await getLeadsReport(owner, { month: "2026-11" });
    expect(r).toMatchObject({ received: 3, won: 1, lost: 2, winRate: 33.33, wonValue: 15000, stillOpen: 2, avgDaysToWin: 4 });
    expect(r.previous).toEqual({ month: "2026-10", received: 2, won: 1, lost: 0, wonValue: 5000 });
    expect(r.bySource.find((s) => s.source === "Facebook")).toEqual({ source: "Facebook", received: 2, won: 1, lost: 1, value: 15000 });
    expect(r.byStaff).toEqual([
      { name: "Joy Ramirez", assigned: 2, calls: 2, won: 1, lost: 1, value: 15000 },
      { name: "Unassigned", assigned: 0, calls: 0, won: 0, lost: 1, value: 0 },
    ]);
    expect(r.lostReasons).toEqual([{ label: "Price or budget", value: 2 }]);
    expect(r.funnel.map((f) => f.value)).toEqual([3, 2, 1, 1, 1]);
  });

  it("has no win rate when nothing closed", async () => {
    expect((await getLeadsReport(owner, {})).winRate).toBeNull();
  });
});
