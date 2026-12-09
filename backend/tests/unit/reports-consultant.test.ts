import { beforeEach, describe, expect, it, vi } from "vitest";
import { clinicInstant } from "@backend/config/clinic";
import { Prisma } from "@backend/generated/prisma/client";
import { makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: { analyticsLeads: vi.fn(), overviewAppointments: vi.fn(), messages: vi.fn(), overviewInvoices: vi.fn() },
  claude: { isMiaConnected: vi.fn(), requestJson: vi.fn() },
}));
vi.mock("@backend/features/reports/reports.repository", () => ({ reportsRepository: mocks.repo }));
vi.mock("@backend/features/crwdforce/crwdforce.claude", () => mocks.claude);
vi.mock("@backend/features/appointments/appointments.service", () => ({ clinicHours: vi.fn() }));

const { getConsultantAdvice, getConsultantReport } = await import("@backend/features/reports/consultant.service");

const owner = makeUser("OWNER");
const frontDesk = makeUser("FRONT_DESK");
const at = (date: string) => clinicInstant(date, 600);
// 7 days, 1–7 Oct, compared with 24–30 Sep.
const WEEK = { span: "custom", from: "2026-10-01", to: "2026-10-07" };
const isCurrent = (from: Date) => from.getTime() === clinicInstant("2026-10-01").getTime();

const lead = (patch: Record<string, unknown> = {}) => ({
  createdAt: at("2026-10-02"),
  status: "open",
  attempts: 0,
  appointmentId: null,
  source: null,
  contact: { city: null },
  appointment: null,
  leadActivities: [],
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.claude.isMiaConnected.mockReturnValue(true);
  // Now: 4 leads, 1 booked; before: 2 leads, both booked.
  mocks.repo.analyticsLeads.mockImplementation(async (_c: string, from: Date) =>
    isCurrent(from) ? [lead({ appointmentId: "a1", appointment: { status: "completed" } }), lead(), lead(), lead()] : [lead({ appointmentId: "a2" }), lead({ appointmentId: "a3" })],
  );
  mocks.repo.overviewAppointments.mockResolvedValue([]);
  mocks.repo.messages.mockResolvedValue([]);
  mocks.repo.overviewInvoices.mockImplementation(async (_c: string, from: Date) => [{ status: "paid", grandTotal: new Prisma.Decimal(isCurrent(from) ? 3000 : 1000) }]);
});

describe("getConsultantReport", () => {
  it("compares the period with the same number of days before it", async () => {
    const r = await getConsultantReport(owner, WEEK);
    expect(r.previous).toEqual({ from: "2026-09-24", to: "2026-09-30" });
    expect(r.metrics.find((m) => m.key === "leads")).toMatchObject({ value: 4, previous: 2 });
    expect(r.metrics.find((m) => m.key === "booking_rate")).toMatchObject({ value: 25, previous: 100 });
  });

  it("ranks the figures that improved and slipped by their relative move, leaving out ones with no data", async () => {
    const r = await getConsultantReport(owner, WEEK);
    // Production +200%, leads +100%, conversion from 0% counts as 100%.
    expect(r.strengths.map((m) => m.key)).toEqual(["production", "leads", "conversion"]);
    expect(r.watch.map((m) => m.key)).toEqual(["booking_rate"]);
    expect(r.metrics.find((m) => m.key === "response_minutes")?.value).toBeNull();
  });

  it("is only for people with Reports access", async () => {
    await expect(getConsultantReport(frontDesk, WEEK)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getConsultantAdvice", () => {
  it("sends Mia the figures worked out on the server and returns her steps", async () => {
    mocks.claude.requestJson.mockResolvedValue({ output: { actions: [{ metric: "Booking rate", action: "Call every open lead within 24 hours." }] } });
    const advice = await getConsultantAdvice(owner, WEEK);
    expect(advice.actions).toHaveLength(1);
    const sent = JSON.parse(mocks.claude.requestJson.mock.calls[0][1]);
    expect(sent.figures.find((f: { label: string }) => f.label === "Booking rate")).toMatchObject({ now: 25, before: 100, betterWhen: "higher" });
    expect(sent.worsened).toEqual(["Booking rate"]);
  });
});
