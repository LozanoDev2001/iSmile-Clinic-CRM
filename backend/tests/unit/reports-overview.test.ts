import { beforeEach, describe, expect, it, vi } from "vitest";
import { clinicInstant } from "@backend/config/clinic";
import { Prisma } from "@backend/generated/prisma/client";
import { WEEKDAYS } from "@backend/features/settings/settings.schema";
import { makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: {
    overviewInvoices: vi.fn(),
    overviewPayments: vi.fn(),
    overviewAppointments: vi.fn(),
    overviewNewPatients: vi.fn(),
    patientsSeenBefore: vi.fn(),
    patientIdsFromSource: vi.fn(),
    leadsBySource: vi.fn(),
    miaDrafts: vi.fn(),
    messages: vi.fn(),
    dentists: vi.fn(),
    chairs: vi.fn(),
    services: vi.fn(),
    leadSources: vi.fn(),
  },
  clinicHours: vi.fn(),
}));
vi.mock("@backend/features/reports/reports.repository", () => ({ reportsRepository: mocks.repo }));
vi.mock("@backend/features/appointments/appointments.service", () => ({ clinicHours: mocks.clinicHours }));

const { getOverviewReport } = await import("@backend/features/reports/overview.service");

const owner = makeUser("OWNER");
const frontDesk = makeUser("FRONT_DESK");
const d = (n: number) => new Prisma.Decimal(n);
const OCTOBER = { range: "custom", from: "2026-10-01", to: "2026-10-31" };
const DR_A = "00000000-0000-4000-8000-00000000000a";
const DR_B = "00000000-0000-4000-8000-00000000000b";
// Open every day 09:00-17:00: 8 hours × 31 days in October.
const HOURS = WEEKDAYS.map((day) => ({ day, closed: false, open: "09:00", close: "17:00" }));
const OCTOBER_OPEN_HOURS = 248;
// October is compared with the 31 days before it: 31 Aug to 30 Sep, so 4 Sep lines up with 5 Oct.

const at = (date: string, hour: number) => clinicInstant(date, hour * 60);
const inOctober = (from: Date) => from.getTime() === clinicInstant("2026-10-01").getTime();

const invoice = (patch: Record<string, unknown> = {}) => ({
  id: "i1",
  issuedAt: at("2026-10-05", 10),
  status: "paid",
  grandTotal: d(1120),
  taxTotal: d(120),
  hmoDue: d(0),
  patientId: "p1",
  dentistId: DR_A,
  appointment: null,
  invoiceItems: [{ serviceId: "s1", lineTotal: d(1120), discount: d(0), taxType: "vat" }],
  paymentAllocations: [{ amount: d(1120), payment: { status: "posted" } }],
  ...patch,
});

const appointment = (patch: Record<string, unknown> = {}) => ({
  startsAt: at("2026-10-05", 9),
  endsAt: at("2026-10-05", 10),
  status: "completed",
  bookingSource: "front_desk",
  patientId: "p1",
  dentistId: DR_A,
  chairId: null,
  services: [{ serviceId: "s1" }],
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.clinicHours.mockResolvedValue(HOURS);
  // Money records are returned by date, like the real query, since the revenue chart reads its own window.
  const invoices = [
    invoice(),
    invoice({ id: "i2", patientId: "p2", dentistId: DR_B, grandTotal: d(2240), taxTotal: d(240), paymentAllocations: [] }),
    invoice({ id: "i3", status: "void", grandTotal: d(9999) }),
    invoice({ id: "i0", issuedAt: at("2026-09-04", 10), grandTotal: d(560), taxTotal: d(60) }),
  ];
  const payments = [
    { amount: d(1120), method: "cash", receivedAt: at("2026-10-05", 11), patientId: "p1", paymentAllocations: [{ amount: d(1120), invoice: { dentistId: DR_A, appointment: null, invoiceItems: [{ serviceId: "s1" }] } }] },
    { amount: d(500), method: "gcash", receivedAt: at("2026-10-06", 11), patientId: "p2", paymentAllocations: [{ amount: d(500), invoice: { dentistId: DR_B, appointment: null, invoiceItems: [{ serviceId: "s2" }] } }] },
  ];
  mocks.repo.overviewInvoices.mockImplementation(async (_c: string, from: Date, to: Date) => invoices.filter((i) => i.issuedAt >= from && i.issuedAt < to));
  mocks.repo.overviewPayments.mockImplementation(async (_c: string, from: Date, to: Date) => payments.filter((p) => p.receivedAt >= from && p.receivedAt < to));
  mocks.repo.overviewAppointments.mockImplementation(async (_c: string, from: Date) =>
    inOctober(from)
      ? [
          appointment(),
          appointment({ patientId: "p2", status: "no_show", bookingSource: "phone", startsAt: at("2026-10-06", 9), endsAt: at("2026-10-06", 10) }),
          appointment({ patientId: "p3", status: "cancelled", startsAt: at("2026-10-07", 9), endsAt: at("2026-10-07", 10) }),
          appointment({ patientId: "p4", dentistId: DR_B, startsAt: at("2026-10-08", 9), endsAt: at("2026-10-08", 11) }),
        ]
      : [],
  );
  mocks.repo.overviewNewPatients.mockImplementation(async (_c: string, from: Date) =>
    inOctober(from) ? [{ id: "p1", primaryDentistId: DR_A, leads: [{ source: { id: "fb", name: "Facebook" } }] }, { id: "p4", primaryDentistId: DR_B, leads: [] }] : [],
  );
  mocks.repo.patientsSeenBefore.mockResolvedValue(new Set(["p4"]));
  mocks.repo.leadsBySource.mockResolvedValue([{ status: "won", source: { name: "Facebook" } }, { status: "lost", source: { name: "Facebook" } }]);
  mocks.repo.miaDrafts.mockResolvedValue([
    { status: "used", handover: false, createdAt: at("2026-10-05", 20), decidedAt: at("2026-10-05", 21) },
    { status: "used", handover: false, createdAt: at("2026-10-06", 10), decidedAt: at("2026-10-06", 10) },
    { status: "pending", handover: true, createdAt: at("2026-10-07", 10), decidedAt: null },
  ]);
  mocks.repo.messages.mockResolvedValue([
    { conversationId: "c1", direction: "in", sentAt: at("2026-10-05", 20) },
    { conversationId: "c1", direction: "in", sentAt: at("2026-10-05", 20.25) },
    { conversationId: "c1", direction: "out", sentAt: at("2026-10-05", 20.5) },
    { conversationId: "c2", direction: "in", sentAt: at("2026-10-06", 10) },
    { conversationId: "c2", direction: "out", sentAt: at("2026-10-06", 10.1) },
  ]);
  mocks.repo.dentists.mockResolvedValue([
    { id: DR_A, fullName: "Dr. Ana Reyes", jobTitle: "General dentist" },
    { id: DR_B, fullName: "Dr. Katrina Lim", jobTitle: "Pediatric dentist" },
  ]);
  mocks.repo.chairs.mockResolvedValue([]);
});

const kpi = (r: Awaited<ReturnType<typeof getOverviewReport>>, key: string) => r.kpis.find((k) => k.key === key);

describe("getOverviewReport", () => {
  it("works out the eight KPIs from the period's records, leaving out cancelled invoices and appointments", async () => {
    const r = await getOverviewReport(owner, OCTOBER);
    // Net of VAT: (1120 - 120) + (2240 - 240); the void invoice is ignored.
    expect(kpi(r, "revenue")).toMatchObject({ value: 3000, previous: 500 });
    expect(kpi(r, "collections")?.value).toBe(1620);
    // i2 has nothing paid on it.
    expect(kpi(r, "receivables")?.value).toBe(2240);
    expect(kpi(r, "new_patients")?.value).toBe(2);
    expect(kpi(r, "returning_patients")?.value).toBe(1);
    expect(kpi(r, "appointments")?.value).toBe(3);
    // 3 started, not cancelled: 2 completed, 1 no-show.
    expect(kpi(r, "completion_rate")?.value).toBe(66.67);
    expect(kpi(r, "no_show_rate")).toMatchObject({ value: 33.33, better: "down", previous: null });
  });

  it("narrows money, appointments and patients to one dentist", async () => {
    const r = await getOverviewReport(owner, { ...OCTOBER, dentist: DR_A });
    expect(kpi(r, "revenue")?.value).toBe(1000);
    // Only the payment applied to Dr. A's invoice.
    expect(kpi(r, "collections")?.value).toBe(1120);
    expect(kpi(r, "appointments")?.value).toBe(2);
    expect(kpi(r, "new_patients")?.value).toBe(1);
    expect(r.dentists.map((x) => x.name)).toEqual(["Dr. Ana Reyes"]);
  });

  it("counts only the chosen payment method in collections", async () => {
    const r = await getOverviewReport(owner, { ...OCTOBER, method: "gcash" });
    expect(kpi(r, "collections")?.value).toBe(500);
    expect(kpi(r, "revenue")?.value).toBe(3000);
  });

  it("reports Mia's measured activity separately from the staff-time estimate", async () => {
    const r = await getOverviewReport(owner, OCTOBER);
    const metric = (label: string) => r.mia.metrics.find((m) => m.label === label);
    expect(metric("Mia replies sent by staff")).toMatchObject({ value: 2, kind: "measured" });
    expect(metric("Chats handed to staff")?.value).toBe(1);
    // 20:00 and 20:15 are after hours; 10:00 is not.
    expect(metric("After-hours messages")?.value).toBe(2);
    // 30 minutes (from the first unanswered message) and 6 minutes.
    expect(metric("Average reply time")?.value).toBe(18);
    expect(metric("Staff hours saved")).toMatchObject({ kind: "estimate", value: 0.13 });
    expect(r.mia.unavailable.length).toBeGreaterThan(0);
  });

  it("splits new patients by source, booking channels, and utilisation against opening hours", async () => {
    const r = await getOverviewReport(owner, OCTOBER);
    expect(r.sources.find((s) => s.label === "Facebook")).toMatchObject({ patients: 1, share: 50, revenue: 1000, conversion: 50 });
    expect(r.channels.find((c) => c.source === "front_desk")).toMatchObject({ appointments: 2, completed: 2 });
    expect(r.dentists[0]).toMatchObject({ availableHours: OCTOBER_OPEN_HOURS, bookedHours: 1, occupiedHours: 1, level: "low" });
    expect(r.chairs).toBeNull();
  });

  it("charts a month by week (Mon–Sun, cut at the month's edges), compared week by week with the period before", async () => {
    const month = await getOverviewReport(owner, OCTOBER);
    expect(month.chartUnit).toBe("week");
    expect(month.revenue.map((p) => [p.from, p.to])).toEqual([
      ["2026-10-01", "2026-10-04"],
      ["2026-10-05", "2026-10-11"],
      ["2026-10-12", "2026-10-18"],
      ["2026-10-19", "2026-10-25"],
      ["2026-10-26", "2026-10-31"],
    ]);
    expect(month.revenue[1]).toMatchObject({ billed: 3360, collected: 1620 });
    expect(month.revenue[0].previousBilled).toBe(560);
  });

  it("charts a longer period by month, empty months included", async () => {
    const r = await getOverviewReport(owner, { range: "custom", from: "2026-04-01", to: "2026-10-31" });
    expect(r.chartUnit).toBe("month");
    expect(r.revenue.map((p) => p.key)).toEqual(["2026-04-01", "2026-05-01", "2026-06-01", "2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01"]);
    expect(r.revenue.slice(0, 5).every((p) => p.billed === 0)).toBe(true);
    expect(r.revenue[5].billed).toBe(560);
    expect(r.revenue[6]).toMatchObject({ billed: 3360, collected: 1620 });
  });

  it("is only for people with Reports access", async () => {
    await expect(getOverviewReport(frontDesk, OCTOBER)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
