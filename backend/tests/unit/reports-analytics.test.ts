import { beforeEach, describe, expect, it, vi } from "vitest";
import { clinicInstant } from "@backend/config/clinic";
import { Prisma } from "@backend/generated/prisma/client";
import { makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: {
    analyticsLeads: vi.fn(),
    leadsTreated: vi.fn(),
    completedVisits: vi.fn(),
    patientsCreatedBefore: vi.fn(),
    overviewInvoices: vi.fn(),
    leadsCreatedCount: vi.fn(),
  },
}));
vi.mock("@backend/features/reports/reports.repository", () => ({ reportsRepository: mocks.repo }));

const { analyticsRange, analyticsUnit, getPatientAnalytics } = await import("@backend/features/reports/analytics.service");

const owner = makeUser("OWNER");
const frontDesk = makeUser("FRONT_DESK");
const at = (date: string, hour = 10) => clinicInstant(date, hour * 60);
const WEEK = { span: "custom", from: "2026-10-01", to: "2026-10-07" };

const lead = (patch: Record<string, unknown> = {}) => ({
  createdAt: at("2026-10-02"),
  status: "open",
  attempts: 0,
  appointmentId: null,
  source: { name: "Facebook" },
  contact: { city: "Makati" },
  appointment: null,
  leadActivities: [],
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.leadsCreatedCount.mockResolvedValue(4);
  mocks.repo.analyticsLeads.mockResolvedValue([
    lead(),
    lead({ attempts: 2, source: null, contact: { city: null } }),
    lead({ createdAt: at("2026-10-05"), appointmentId: "a1", appointment: { status: "scheduled" } }),
    lead({ createdAt: at("2026-10-05"), appointmentId: "a2", appointment: { status: "completed" }, status: "won" }),
  ]);
});

describe("analytics range", () => {
  it("covers the span's last days up to today and picks the bar size from its length", () => {
    expect(analyticsRange("7d", "2026-11-02")).toEqual({ from: "2026-10-27", to: "2026-11-02" });
    expect(analyticsUnit(analyticsRange("7d", "2026-11-02"))).toBe("day");
    expect(analyticsUnit(analyticsRange("90d", "2026-11-02"))).toBe("week");
    expect(analyticsUnit(analyticsRange("1y", "2026-11-02"))).toBe("month");
  });

  it("uses valid custom dates and falls back to 7 days otherwise", () => {
    expect(analyticsRange("custom", "2026-11-02", { from: "2026-10-01", to: "2026-10-07" })).toEqual({ from: "2026-10-01", to: "2026-10-07" });
    expect(analyticsRange("custom", "2026-11-02", { from: "2026-10-07", to: "2026-10-01" })).toEqual({ from: "2026-10-27", to: "2026-11-02" });
  });
});

describe("getPatientAnalytics", () => {
  it("counts leads per day of the range", async () => {
    const r = await getPatientAnalytics(owner, WEEK);
    expect(r.leads).toBe(4);
    expect(r.data.kind === "columns" && r.data.points.map((p) => p.value)).toEqual([0, 2, 0, 0, 2, 0, 0]);
  });

  it("follows the leads in range through contacted, booked and treated", async () => {
    const r = await getPatientAnalytics(owner, { ...WEEK, chart: "funnel" });
    expect(r.data).toEqual({
      kind: "rows",
      rows: [
        { label: "New leads", value: 4 },
        { label: "Contacted", value: 3 },
        { label: "Booked", value: 2 },
        { label: "Treated", value: 1 },
      ],
    });
  });

  it("splits leads by platform, naming the missing one", async () => {
    const r = await getPatientAnalytics(owner, { ...WEEK, chart: "source" });
    expect(r.data.kind === "rows" && r.data.rows).toEqual([
      { label: "Facebook", value: 3 },
      { label: "Unknown platform", value: 1 },
    ]);
  });

  it("counts each visiting patient once under their HMO, or as self-pay", async () => {
    mocks.repo.completedVisits.mockResolvedValue([
      { patientId: "p1", startsAt: at("2026-10-02"), patient: { payer: { name: "Maxicare" } } },
      { patientId: "p1", startsAt: at("2026-10-04"), patient: { payer: { name: "Maxicare" } } },
      { patientId: "p2", startsAt: at("2026-10-03"), patient: { payer: null } },
    ]);
    const r = await getPatientAnalytics(owner, { ...WEEK, chart: "payer" });
    expect(r.leads).toBe(4);
    expect(r.data.kind === "rows" && r.data.rows.map((b) => [b.label, b.value])).toEqual([
      ["Maxicare", 1],
      ["Self-pay", 1],
    ]);
  });

  it("splits patients on file into active and non-active by their last 12 months of visits", async () => {
    mocks.repo.patientsCreatedBefore.mockResolvedValue([
      { id: "p1", createdAt: at("2024-01-01") },
      { id: "p2", createdAt: at("2024-01-01") },
      { id: "p3", createdAt: at("2026-10-05") },
    ]);
    mocks.repo.completedVisits.mockResolvedValue([
      { patientId: "p1", startsAt: at("2026-03-01"), patient: { payer: null } },
      { patientId: "p2", startsAt: at("2025-09-01"), patient: { payer: null } },
    ]);
    const r = await getPatientAnalytics(owner, { ...WEEK, chart: "active" });
    const points = r.data.kind === "columns" ? r.data.points : [];
    expect([points[0].value, points[0].second]).toEqual([1, 1]);
    expect([points[6].value, points[6].second]).toEqual([1, 2]);
  });

  it("totals invoices issued per day, VAT included, leaving out cancelled ones", async () => {
    mocks.repo.overviewInvoices.mockResolvedValue([
      { issuedAt: at("2026-10-01"), status: "paid", grandTotal: new Prisma.Decimal(1120) },
      { issuedAt: at("2026-10-01"), status: "void", grandTotal: new Prisma.Decimal(500) },
    ]);
    const r = await getPatientAnalytics(owner, { ...WEEK, chart: "production" });
    expect(r.data.kind === "columns" && r.data.points[0].value).toBe(1120);
  });

  it("splits leads by the city picked, counting the rest as not recorded", async () => {
    const r = await getPatientAnalytics(owner, { ...WEEK, chart: "city" });
    expect(r.data.kind === "rows" && r.data.rows).toEqual([
      { label: "Makati", value: 3 },
      { label: "Not recorded", value: 1 },
    ]);
  });

  it("says why a chart has no data instead of showing zeros", async () => {
    const r = await getPatientAnalytics(owner, { ...WEEK, chart: "tier" });
    expect(r.data.kind).toBe("unavailable");
  });

  it("is only for people with Reports access", async () => {
    await expect(getPatientAnalytics(frontDesk, WEEK)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
