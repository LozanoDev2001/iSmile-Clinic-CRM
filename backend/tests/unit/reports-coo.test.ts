import { beforeEach, describe, expect, it, vi } from "vitest";
import { clinicInstant } from "@backend/config/clinic";
import { Prisma } from "@backend/generated/prisma/client";
import { makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: {
    analyticsLeads: vi.fn(),
    overviewAppointments: vi.fn(),
    messages: vi.fn(),
    overviewInvoices: vi.fn(),
    clinicName: vi.fn(),
    academyAnswers: vi.fn(),
  },
}));
vi.mock("@backend/features/reports/reports.repository", () => ({ reportsRepository: mocks.repo }));
vi.mock("@backend/features/appointments/appointments.service", () => ({ clinicHours: vi.fn() }));

const { getCooReport } = await import("@backend/features/reports/coo.service");

const owner = makeUser("OWNER");
const frontDesk = makeUser("FRONT_DESK");
const at = (date: string, hour = 10) => clinicInstant(date, hour * 60);
const kpi = (r: Awaited<ReturnType<typeof getCooReport>>, key: string) => r.kpis.find((k) => k.key === key);

const lead = (date: string, patch: Record<string, unknown> = {}) => ({
  createdAt: at(date),
  status: "open",
  attempts: 0,
  appointmentId: null,
  source: { name: "Facebook" },
  contact: { city: "Pasig" },
  appointment: null,
  leadActivities: [],
  ...patch,
});
const isMonth = (from: Date, month: string) => from.getTime() === clinicInstant(`${month}-01`).getTime();

beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.clinicName.mockResolvedValue("iSmile Dental Home");
  // Window Aug–Oct 2026: 4 October leads (2 booked, 1 treated), 2 September leads (1 booked).
  mocks.repo.analyticsLeads.mockResolvedValue([
    lead("2026-10-02", { appointmentId: "a1", appointment: { status: "completed" } }),
    lead("2026-10-03", { appointmentId: "a2", appointment: { status: "scheduled" }, source: { name: "Referral" } }),
    lead("2026-10-04", { attempts: 1, contact: { city: null } }),
    lead("2026-10-05"),
    lead("2026-09-10", { appointmentId: "a3", appointment: { status: "completed" } }),
    lead("2026-09-11", { source: { name: "Walk-in" } }),
  ]);
  mocks.repo.overviewAppointments.mockImplementation(async (_c: string, from: Date) =>
    isMonth(from, "2026-10")
      ? [
          { status: "completed", startsAt: at("2026-10-02") },
          { status: "no_show", startsAt: at("2026-10-06") },
          { status: "cancelled", startsAt: at("2026-10-07") },
          { status: "completed", startsAt: at("2026-10-08") },
        ]
      : [],
  );
  mocks.repo.messages.mockImplementation(async (_c: string, from: Date) =>
    isMonth(from, "2026-10")
      ? [
          { conversationId: "c1", direction: "in", sentAt: at("2026-10-02", 10) },
          { conversationId: "c1", direction: "out", sentAt: at("2026-10-02", 10.05) },
        ]
      : [],
  );
  mocks.repo.overviewInvoices.mockImplementation(async (_c: string, from: Date) =>
    isMonth(from, "2026-10") ? [{ status: "paid", grandTotal: new Prisma.Decimal(1500) }, { status: "void", grandTotal: new Prisma.Decimal(900) }] : [{ status: "paid", grandTotal: new Prisma.Decimal(1000) }],
  );
  mocks.repo.academyAnswers.mockResolvedValue([
    ...["comm-no-diagnosis", "comm-unconfirmed", "comm-nervous-child", "a", "b"].map((q) => ({ userId: "u1", day: new Date("2026-10-02T00:00:00Z"), questionId: q, correct: true, user: { fullName: "Joy Ramirez" } })),
    { userId: "u2", day: new Date("2026-10-02T00:00:00Z"), questionId: "comm-unconfirmed", correct: false, user: { fullName: "Mae Domingo" } },
  ]);
});

describe("getCooReport", () => {
  it("measures the month against the month before", async () => {
    const r = await getCooReport(owner, { month: "2026-10" });
    expect(r.compareMonth).toBe("2026-09");
    expect(kpi(r, "new_leads")).toMatchObject({ value: 4, previous: 2 });
    expect(kpi(r, "booking_rate")).toMatchObject({ value: 50, previous: 50 });
    // 3 started and not cancelled, 1 no-show.
    expect(kpi(r, "no_show_rate")).toMatchObject({ value: 33.33, better: "down" });
    expect(kpi(r, "response_minutes")?.value).toBe(3);
    // No targets and nothing the clinic doesn't record, such as patient ratings.
    expect(r.kpis.map((k) => k.key)).toEqual(["new_leads", "booking_rate", "no_show_rate", "response_minutes", "referrals"]);
    expect(kpi(r, "referrals")?.value).toBe(1);
    expect(r.production).toEqual({ value: 1500, previous: 1000 });
  });

  it("works out the focus KPI against the month before, with its 3-month trend", async () => {
    const r = await getCooReport(owner, { month: "2026-10" });
    expect(r.focus).toMatchObject({ value: 50, previous: 50, booked: 2, leads: 4 });
    expect(r.focus.trend).toEqual([
      { month: "2026-08", value: null },
      { month: "2026-09", value: 50 },
      { month: "2026-10", value: 50 },
    ]);
  });

  it("compares sources with the other month and follows Website, Meta and Walk-in through to treatment", async () => {
    const r = await getCooReport(owner, { month: "2026-10" });
    expect(r.sources).toEqual([
      { label: "Facebook", current: 3, previous: 1 },
      { label: "Referral", current: 1, previous: 0 },
      { label: "Walk-in", current: 0, previous: 1 },
    ]);
    expect(r.cities).toEqual([
      { label: "Pasig", value: 3 },
      { label: "Not recorded", value: 1 },
    ]);
    expect(r.funnels.map((f) => f.source)).toEqual(["Website", "Meta", "Walk-in"]);
    expect(r.funnels[1]).toEqual({ source: "Meta", leads: 3, contacted: 2, booked: 1, treated: 1 });
  });

  it("totals the Front Desk Academy drills by staff and unit", async () => {
    const { training } = await getCooReport(owner, { month: "2026-10" });
    expect(training).toMatchObject({ drills: 1, answers: 6, accuracy: 83.33, safetyMisses: 0 });
    expect(training.byStaff.map((s) => s.name)).toEqual(["Joy Ramirez", "Mae Domingo"]);
    expect(training.byTopic.find((t) => t.topic === "Patient communication")).toEqual({ topic: "Patient communication", correct: 3, answered: 4 });
  });

  it("compares with the same month last year when asked", async () => {
    const r = await getCooReport(owner, { month: "2026-10", compare: "previous_year" });
    expect(r.compareMonth).toBe("2025-10");
    expect(mocks.repo.analyticsLeads).toHaveBeenCalledTimes(2);
  });

  it("is only for people with Reports access", async () => {
    await expect(getCooReport(frontDesk, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
