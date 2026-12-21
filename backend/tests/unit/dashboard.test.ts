import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, clinicInstant, clinicToday, weekdayOf } from "@backend/config/clinic";
import { Prisma } from "@backend/generated/prisma/client";
import { CLINIC_A, makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: { leads: vi.fn(), bookingsMade: vi.fn(), visitOutcomes: vi.fn(), contactedLeads: vi.fn(), chatMessages: vi.fn(), completedVisits: vi.fn(), invoicesByDentist: vi.fn(), bookingSources: vi.fn(), statusCounts: vi.fn(), dentistInvoices: vi.fn(), completedStarts: vi.fn(), bookedStarts: vi.fn(), recentBookings: vi.fn(), lastVisit: vi.fn(), leadCount: vi.fn(), pendingDrafts: vi.fn(), dueLeads: vi.fn(), leadDates: vi.fn(), leadOutcomes: vi.fn(), visitedPatientCities: vi.fn(), noVisitPatientCities: vi.fn(), openLeadCities: vi.fn() },
  listAppointments: vi.fn(),
  clinicHours: vi.fn(),
  getOpenSlots: vi.fn(),
  listConversations: vi.fn(),
  billing: { billedTotals: vi.fn(), expensesByCategory: vi.fn(), revenueInvoices: vi.fn() },
}));

vi.mock("@backend/features/dashboard/dashboard.repository", () => ({ dashboardRepository: mocks.repo }));
vi.mock("@backend/features/billing/reports/billing-reports.repository", () => ({ billingReportsRepository: mocks.billing }));
vi.mock("@backend/lib/prisma", () => ({ prisma: {} }));
vi.mock("@backend/features/appointments/appointments.service", () => ({ listAppointments: mocks.listAppointments, clinicHours: mocks.clinicHours, getOpenSlots: mocks.getOpenSlots }));
vi.mock("@backend/features/messaging/messaging.service", () => ({ listConversations: mocks.listConversations }));

const { getBookingMix, getClinicKpis, getDentistBookings, getDentistBusyDays, getDentistMonths, getDentistSchedule, getDentistToday, getFrontDeskFollowUps, getFrontDeskMoney, getFrontDeskWeek, getLeadPerformance, getLeadTrend, getNavBadges, getOwnerMonth, getPatientGeography, kpiWindow, replyDelays } = await import("@backend/features/dashboard/dashboard.service");

const owner = makeUser("OWNER");
const frontDesk = makeUser("FRONT_DESK");
const dentist = makeUser("DENTIST");
const assistant = makeUser("DENTAL_ASSISTANT");
const accounts = makeUser("ACCOUNTS");
const at = (minutes: number) => new Date(Date.UTC(2026, 10, 2, 1, minutes));
const d = (n: number) => new Prisma.Decimal(n);

beforeEach(() => {
  vi.clearAllMocks();
  // First call is the current window, second the window before.
  mocks.repo.leads
    .mockResolvedValueOnce([
      { status: "won", appointmentId: "a1", source: { name: "Referral" } },
      { status: "open", appointmentId: "a2", source: { name: "Facebook" } },
      { status: "lost", appointmentId: null, source: null },
      { status: "open", appointmentId: null, source: { name: "Referral" } },
    ])
    .mockResolvedValueOnce([{ status: "open", appointmentId: null, source: null }]);
  mocks.repo.bookingsMade.mockResolvedValueOnce(12).mockResolvedValueOnce(8);
  mocks.repo.visitOutcomes
    .mockResolvedValueOnce([
      { status: "completed", _count: 18 },
      { status: "no_show", _count: 2 },
    ])
    .mockResolvedValueOnce([]);
  mocks.repo.contactedLeads.mockResolvedValueOnce([{ leadId: "l1" }, { leadId: "l2" }]).mockResolvedValueOnce([]);
  mocks.repo.chatMessages
    .mockResolvedValueOnce([
      { conversationId: "c1", direction: "in", sentAt: at(0) },
      { conversationId: "c1", direction: "in", sentAt: at(1) },
      { conversationId: "c1", direction: "out", sentAt: at(2) },
      { conversationId: "c2", direction: "in", sentAt: at(10) },
      { conversationId: "c2", direction: "out", sentAt: at(14) },
      { conversationId: "c3", direction: "in", sentAt: at(20) },
    ])
    .mockResolvedValueOnce([]);
});

describe("replyDelays", () => {
  it("times each patient turn from its first message, per conversation, ignoring unanswered turns", () => {
    expect(replyDelays([
      { conversationId: "c1", direction: "in", sentAt: at(0) },
      { conversationId: "c1", direction: "in", sentAt: at(1) },
      { conversationId: "c1", direction: "out", sentAt: at(2) },
      { conversationId: "c1", direction: "out", sentAt: at(3) },
      { conversationId: "c2", direction: "in", sentAt: at(5) },
      { conversationId: "c3", direction: "out", sentAt: at(6) },
    ])).toEqual([120]);
  });
});

describe("getClinicKpis", () => {
  it("computes the leading indicators and the previous window", async () => {
    const result = await getClinicKpis(owner, { days: "30" });
    const byKey = Object.fromEntries(result.kpis.map((k) => [k.key, k]));
    expect(result.days).toBe(30);
    expect(byKey.leads).toMatchObject({ value: 4, previous: 1 });
    expect(byKey.bookings).toMatchObject({ value: 12, previous: 8 });
    expect(byKey["booking-rate"]).toMatchObject({ value: 50, previous: 0 });
    expect(byKey.conversion).toMatchObject({ value: 25 });
    expect(byKey["no-show"]).toMatchObject({ value: 10, previous: null, lowerIsBetter: true });
    expect(byKey.response).toMatchObject({ value: 180, previous: null, format: "seconds" });
    expect(byKey.referrals).toMatchObject({ value: 2 });
    expect(byKey.contacted).toMatchObject({ value: 2, previous: 0 });
    expect(mocks.repo.leads).toHaveBeenCalledWith(CLINIC_A, expect.any(Date), expect.any(Date));
  });

  it("falls back to 30 days for an unknown window", async () => {
    expect((await getClinicKpis(owner, { days: "365" })).days).toBe(30);
  });

  it("uses a custom range and compares it with the same number of days before", async () => {
    const result = await getClinicKpis(owner, { from: "2026-10-01", to: "2026-10-10" });
    expect(result).toMatchObject({ custom: true, days: 10, from: "2026-10-01", to: "2026-10-10" });
    const [, nowFrom, nowTo] = mocks.repo.leads.mock.calls[0];
    const [, beforeFrom, beforeTo] = mocks.repo.leads.mock.calls[1];
    expect([nowFrom, nowTo, beforeFrom, beforeTo]).toEqual([clinicInstant("2026-10-01"), clinicInstant("2026-10-11"), clinicInstant("2026-09-21"), clinicInstant("2026-10-01")]);
  });

  it.each([
    ["reversed", { from: "2026-10-10", to: "2026-10-01" }],
    ["in the future", { from: "2026-10-01", to: "2999-01-01" }],
    ["longer than a year", { from: "2024-01-01", to: "2026-10-01" }],
    ["incomplete", { from: "2026-10-01" }],
  ])("ignores a %s custom range", async (_label, range) => {
    expect(await getClinicKpis(owner, range)).toMatchObject({ custom: false, days: 30 });
  });

  it("is shown on the owner and front desk dashboards only", async () => {
    await expect(getClinicKpis(frontDesk, {})).resolves.toMatchObject({ days: 30 });
    await expect(getClinicKpis(accounts, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getOwnerMonth", () => {
  it("returns a five-month net revenue trend and production per dentist, without reading expenses", async () => {
    mocks.billing.billedTotals.mockResolvedValue({ _sum: { grandTotal: d(1120), taxTotal: d(120) } });
    mocks.repo.completedVisits.mockResolvedValue([
      { patientId: "p1", dentist: { fullName: "Dr. Reyes" } },
      { patientId: "p1", dentist: { fullName: "Dr. Reyes" } },
      { patientId: "p2", dentist: { fullName: "Dr. Lim" } },
    ]);
    mocks.repo.invoicesByDentist.mockResolvedValue([
      { grandTotal: d(560), taxTotal: d(60), appointment: { dentist: { fullName: "Dr. Lim" } } },
      { grandTotal: d(1120), taxTotal: d(120), appointment: null },
    ]);
    const result = await getOwnerMonth(owner);
    expect(result.trend).toHaveLength(5);
    expect(result.trend[4]).toEqual({ month: expect.any(String), revenue: 1000 });
    expect(mocks.billing.billedTotals).toHaveBeenCalledTimes(5);
    expect(mocks.billing.expensesByCategory).not.toHaveBeenCalled();
    expect(result).toMatchObject({ visits: 3, patientsSeen: 2 });
    expect(result.team).toEqual([
      { name: "No dentist set", visits: 0, revenue: 1000 },
      { name: "Dr. Lim", visits: 1, revenue: 500 },
      { name: "Dr. Reyes", visits: 2, revenue: 0 },
    ]);
  });
});

describe("getBookingMix", () => {
  it("lists this month's booking sources, most common first", async () => {
    mocks.repo.bookingSources.mockResolvedValue([
      { bookingSource: "phone", _count: 2 },
      { bookingSource: "front_desk", _count: 5 },
      { bookingSource: null, _count: 1 },
    ]);
    expect(await getBookingMix(frontDesk)).toEqual([
      { source: "front_desk", count: 5 },
      { source: "phone", count: 2 },
      { source: null, count: 1 },
    ]);
  });
});

describe("getFrontDeskWeek", () => {
  it("counts this week's appointments from Monday, skipping cancellations, and compares leads with the same days last week", async () => {
    // Drop results queued by earlier tests that returned before using them.
    mocks.repo.statusCounts.mockReset();
    mocks.repo.statusCounts.mockResolvedValue([
      { status: "booked", _count: 4 },
      { status: "completed", _count: 3 },
      { status: "cancelled", _count: 2 },
    ]);
    mocks.repo.leadCount.mockResolvedValueOnce(9).mockResolvedValueOnce(6);
    expect(await getFrontDeskWeek(frontDesk)).toEqual({ appointments: 7, newLeads: 9, newLeadsLastWeek: 6 });
    const today = clinicToday();
    const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
    expect(mocks.repo.statusCounts).toHaveBeenCalledWith(CLINIC_A, undefined, clinicInstant(monday), clinicInstant(addDays(monday, 7)));
    expect(mocks.repo.leadCount.mock.calls[1].slice(1)).toEqual([clinicInstant(addDays(monday, -7)), clinicInstant(addDays(today, -6))]);
  });

  it("is limited to the front desk dashboard", async () => {
    await expect(getFrontDeskWeek(dentist)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getFrontDeskMoney", () => {
  it("gives the front desk the money trend and top treatments", async () => {
    mocks.billing.billedTotals.mockResolvedValue({ _sum: { grandTotal: d(1120), taxTotal: d(120) } });
    const item = (description: string, amount: number) => ({ description, qty: d(1), lineTotal: d(amount), discount: d(0) });
    mocks.billing.revenueInvoices.mockResolvedValue([{ appointment: null, invoiceItems: [item("Cleaning", 500), item("Braces", 4000)] }]);
    const money = await getFrontDeskMoney(frontDesk);
    expect(money.trend).toHaveLength(5);
    expect(money.topTreatments.map((t) => t.label)).toEqual(["Braces", "Cleaning"]);
  });

  it("is closed to roles without the front desk dashboard or the reports tab", async () => {
    await expect(getFrontDeskMoney(dentist)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getLeadTrend", () => {
  it("counts leads created and won per clinic month, oldest month first", async () => {
    const month = clinicToday().slice(0, 7);
    const midMonth = clinicInstant(`${month}-15`, 600);
    mocks.repo.leadDates.mockResolvedValue([[{ createdAt: midMonth }, { createdAt: midMonth }], [{ closedAt: midMonth }]]);
    const trend = await getLeadTrend(frontDesk);
    expect(trend).toHaveLength(5);
    expect(trend[4]).toEqual({ month, created: 2, won: 1 });
    expect(trend.slice(0, 4).every((m) => m.created === 0 && m.won === 0)).toBe(true);
    await expect(getLeadTrend(accounts)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getNavBadges", () => {
  it("counts pending Mia drafts, lead calls due and chats waiting for a reply", async () => {
    mocks.repo.pendingDrafts.mockResolvedValue(3);
    mocks.repo.dueLeads.mockResolvedValue(5);
    mocks.listConversations.mockResolvedValue([{ needsReply: true }, { needsReply: false }, { needsReply: true }]);
    expect(await getNavBadges(frontDesk)).toEqual({ crwdforce: 3, leads: 5, messaging: 2 });
  });

  it("leaves out modules the role cannot open", async () => {
    mocks.repo.pendingDrafts.mockResolvedValue(3);
    const badges = await getNavBadges(accounts);
    expect(badges.crwdforce).toBeUndefined();
    expect(mocks.repo.pendingDrafts).not.toHaveBeenCalled();
  });
});

describe("getFrontDeskFollowUps", () => {
  const now = new Date("2026-11-20T02:00:00Z");
  const appt = (id: string, iso: string, status: string) => ({ id, status, startsAt: new Date(iso), patient: { name: id }, service: null });

  it("lists unconfirmed visits ahead, overdue once the day-before reminder time has passed", async () => {
    mocks.listAppointments.mockResolvedValue([
      appt("later", "2026-11-21T06:00:00Z", "booked"),
      appt("soon", "2026-11-20T08:00:00Z", "booked"),
      appt("confirmed", "2026-11-21T01:00:00Z", "confirmed"),
      appt("past", "2026-11-20T01:00:00Z", "booked"),
    ]);
    const result = await getFrontDeskFollowUps(frontDesk, now);
    expect(result.items.map((i) => [i.patientName, i.overdue])).toEqual([["soon", true], ["later", false]]);
    expect(result).toMatchObject({ total: 2, overdue: 1 });
  });

  it("is limited to the front desk dashboard", async () => {
    await expect(getFrontDeskFollowUps(dentist, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("dentist dashboard", () => {
  // Friday 20 November 2026, 10:30 in Manila.
  const now = new Date("2026-11-20T02:30:00Z");
  const appt = (id: string, iso: string, status: string) => ({
    id,
    status,
    startsAt: new Date(iso),
    endsAt: new Date(new Date(iso).getTime() + 3_600_000),
    bookingSource: null,
    notes: null,
    patient: { id: "p-" + id, name: id, patientNo: "P-1", phone: null, payerName: "HMO B" },
    dentist: null,
    service: { id: "s1", name: "Check-up" },
    chair: { id: "c2", name: "Chair 2" },
  });

  beforeEach(() => {
    mocks.repo.statusCounts.mockReset();
    mocks.repo.statusCounts.mockResolvedValue([
      { status: "booked", _count: 2 },
      { status: "completed", _count: 3 },
      { status: "cancelled", _count: 4 },
    ]);
    mocks.listAppointments.mockResolvedValue([appt("done", "2026-11-20T01:00:00Z", "completed"), appt("chair", "2026-11-20T02:00:00Z", "in_progress")]);
    mocks.repo.recentBookings.mockResolvedValue([]);
    mocks.repo.dentistInvoices.mockResolvedValue([{ issuedAt: new Date("2026-11-03T03:00:00Z"), grandTotal: d(1120), taxTotal: d(120) }]);
    mocks.repo.completedStarts.mockResolvedValue([{ startsAt: new Date("2026-11-03T03:00:00Z") }]);
    mocks.repo.bookedStarts.mockResolvedValue([{ startsAt: new Date("2026-11-21T01:00:00Z") }, { startsAt: new Date("2026-11-21T05:00:00Z") }]);
    mocks.repo.lastVisit.mockResolvedValue({ startsAt: new Date("2026-10-29T02:00:00Z"), service: { name: "Consultation" } });
    mocks.clinicHours.mockResolvedValue([{ day: "Fri", closed: false, open: "09:00", close: "18:00" }]);
    mocks.getOpenSlots.mockResolvedValue([660, 690]);
  });

  it("gives the dentist today's list, this week's bookings and who is in the chair", async () => {
    const today = await getDentistToday(dentist, now);
    expect(today).toMatchObject({ ownOnly: true, date: "2026-11-20", week: { booked: 5, toConfirm: 2 }, nowMinutes: 630 });
    expect(today.inChair?.appointment.id).toBe("chair");
    expect(today.inChair?.lastVisit).toEqual({ at: new Date("2026-10-29T02:00:00Z"), service: "Consultation" });
    for (const call of mocks.repo.statusCounts.mock.calls) expect(call[1]).toBe(dentist.id);
  });

  it("finds the next booked visit after today, skipping cancelled-out statuses", async () => {
    mocks.listAppointments.mockReset();
    mocks.listAppointments.mockResolvedValueOnce([]).mockResolvedValueOnce([appt("gone", "2026-11-21T01:00:00Z", "no_show"), appt("next", "2026-11-23T01:00:00Z", "confirmed")]);
    const today = await getDentistToday(dentist, now);
    expect(today.nextLater?.id).toBe("next");
    expect(mocks.listAppointments.mock.calls[1][1]).toEqual({ from: "2026-11-21", to: "2026-12-04" });
  });

  it("totals the dentist's own production and visits per day", async () => {
    const months = await getDentistMonths(dentist, now);
    expect(months).toMatchObject({ showsRevenue: true, dayOfMonth: 20 });
    expect(months.thisMonth.revenue).toHaveLength(30);
    expect(months.thisMonth.revenue[2]).toBe(1000);
    expect(months.thisMonth.visits[2]).toBe(1);
    for (const call of mocks.repo.dentistInvoices.mock.calls) expect(call[1]).toBe(dentist.id);
  });

  it("hides clinic revenue from assistants, who see every dentist", async () => {
    const months = await getDentistMonths(assistant, now);
    expect(months).toMatchObject({ ownOnly: false, showsRevenue: false });
    expect(mocks.repo.dentistInvoices).not.toHaveBeenCalled();
    expect(months.thisMonth.revenue.every((v: number) => v === 0)).toBe(true);
  });

  it("marks each busy day once", async () => {
    expect(await getDentistBusyDays(dentist, now)).toEqual(["2026-11-21"]);
  });

  it("loads the schedule range with opening hours and the dentist's open slots", async () => {
    const schedule = await getDentistSchedule(dentist, { date: "2026-11-20", from: "2026-11-16", to: "2026-11-22" }, now);
    expect(schedule).toMatchObject({ isToday: true, hours: { open: 540, close: 1080 }, openSlots: [660, 690], nowMinutes: 630 });
    expect(mocks.listAppointments).toHaveBeenCalledWith(dentist, { from: "2026-11-16", to: "2026-11-22" });
  });

  it("refuses a schedule range that does not hold the date or is too long", async () => {
    await expect(getDentistSchedule(dentist, { date: "2026-11-30", from: "2026-11-16", to: "2026-11-22" }, now)).rejects.toThrow();
    await expect(getDentistSchedule(dentist, { date: "2026-11-20", from: "2026-01-01", to: "2026-12-31" }, now)).rejects.toThrow();
  });

  it("gives assistants no open slots, since they have no single dentist", async () => {
    expect((await getDentistSchedule(assistant, { date: "2026-11-20", from: "2026-11-20", to: "2026-11-20" }, now)).openSlots).toEqual([]);
    expect(mocks.getOpenSlots).not.toHaveBeenCalled();
  });

  it("lists new bookings for the dentist only", async () => {
    await getDentistBookings(dentist, now);
    expect(mocks.repo.recentBookings.mock.calls[0][1]).toBe(dentist.id);
  });

  it("is limited to the dentist dashboard", async () => {
    await expect(getDentistToday(accounts, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getDentistBookings(accounts, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("kpiWindow", () => {
  const today = "2026-12-08";
  it("ends today for the 7/30/90-day windows and defaults to 30 days", () => {
    expect(kpiWindow({ days: "7" }, today)).toEqual({ custom: false, first: "2026-12-02", last: today });
    expect(kpiWindow({ days: "90" }, today)).toEqual({ custom: false, first: "2026-09-10", last: today });
    expect(kpiWindow({}, today)).toEqual({ custom: false, first: "2026-11-09", last: today });
  });

  it("uses a valid custom range and ignores one that is reversed, in the future or too long", () => {
    expect(kpiWindow({ from: "2026-01-01", to: "2026-02-28" }, today)).toEqual({ custom: true, first: "2026-01-01", last: "2026-02-28" });
    const fallback = { custom: false, first: "2026-11-09", last: today };
    expect(kpiWindow({ from: "2026-03-01", to: "2026-02-01" }, today)).toEqual(fallback);
    expect(kpiWindow({ from: "2026-11-01", to: "2026-12-31" }, today)).toEqual(fallback);
    expect(kpiWindow({ from: "2024-01-01", to: "2026-01-01" }, today)).toEqual(fallback);
  });
});

describe("getLeadPerformance", () => {
  it("counts created, won and terminated leads on the clinic day each happened, without double counting", async () => {
    const from = "2026-01-31";
    const to = "2026-02-02";
    // 00:30 Manila on 1 Feb is still 31 Jan in UTC: it must count on 1 February.
    const earlyFeb = clinicInstant("2026-02-01", 30);
    const jan = clinicInstant("2026-01-31", 600);
    const beforeRange = clinicInstant("2025-12-20", 600);
    mocks.repo.leadOutcomes.mockResolvedValue([
      { createdAt: jan, closedAt: earlyFeb, status: "won" },
      { createdAt: beforeRange, closedAt: jan, status: "lost" },
      { createdAt: earlyFeb, closedAt: null, status: "open" },
      { createdAt: jan, closedAt: jan, status: "won" },
    ]);
    const result = await getLeadPerformance(owner, { from, to });
    expect(mocks.repo.leadOutcomes).toHaveBeenCalledWith(owner.clinicId, clinicInstant(from), clinicInstant("2026-02-03"));
    expect(result).toEqual({
      from,
      to,
      custom: true,
      days: [
        { date: "2026-01-31", total: 2, converted: 1, terminated: 1 },
        { date: "2026-02-01", total: 1, converted: 1, terminated: 0 },
        { date: "2026-02-02", total: 0, converted: 0, terminated: 0 },
      ],
    });
  });

  it("lists every day of the dashboard period in order, zero-filled, even with no leads", async () => {
    mocks.repo.leadOutcomes.mockResolvedValue([]);
    const result = await getLeadPerformance(owner, { days: "90" });
    const today = clinicToday();
    expect(result.custom).toBe(false);
    expect(result.days).toHaveLength(90);
    expect(result.days[0].date).toBe(addDays(today, -89));
    expect(result.days[result.days.length - 1].date).toBe(today);
    expect(result.days.every((d) => d.total === 0 && d.converted === 0 && d.terminated === 0)).toBe(true);
  });

  it("is only for owner dashboards with lead access", async () => {
    await expect(getLeadPerformance(frontDesk, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getLeadPerformance(accounts, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getPatientGeography", () => {
  const MAKATI = "1380300000";
  const PASIG = "1381200000";
  const TAGUIG = "1381500000";
  const CEBU = "0730600000";
  const DAVAO = "1130700000";
  const BAGUIO = "1430300000";
  const rows = (psgc: string | null, n: number, city: string | null = null) => Array.from({ length: n }, () => ({ contact: { city, cityPsgc: psgc } }));

  beforeEach(() => {
    mocks.repo.noVisitPatientCities.mockResolvedValue([]);
    mocks.repo.openLeadCities.mockResolvedValue([]);
  });

  it("counts unique visiting patients by place and keeps unspecified and unknown apart", async () => {
    mocks.repo.visitedPatientCities
      .mockResolvedValueOnce([...rows(MAKATI, 5), ...rows(null, 4, "Makati"), ...rows(CEBU, 3), ...rows(null, 2, "Outside Metro Manila"), ...rows(null, 1), ...rows(null, 1, " ")])
      .mockResolvedValueOnce([...rows(MAKATI, 4), ...rows(CEBU, 2)]);
    const geo = await getPatientGeography(owner, { days: "30" });
    expect(geo.totals).toEqual({ all: 16, allPrevious: 6, noVisit: 0, inside: 9, outside: 5, outsideUnspecified: 2, unknown: 2, leads: 0, leadsInside: 0, leadsUnplaced: 0 });
    expect(geo.locations.map((l) => [l.name, l.count, l.previous])).toEqual([["Makati", 9, 4], ["Cebu City", 3, null]]);
    expect(geo.combined).toEqual({ inside: 0, outside: 0, leads: 0 });
  });

  it("adds patients with no visit yet to their place and keeps them counted apart", async () => {
    mocks.repo.visitedPatientCities.mockResolvedValueOnce([...rows(MAKATI, 2), ...rows(CEBU, 3)]).mockResolvedValueOnce(rows(MAKATI, 2));
    mocks.repo.noVisitPatientCities.mockResolvedValueOnce([...rows(MAKATI, 2), ...rows(null, 1)]).mockResolvedValueOnce(rows(MAKATI, 1));
    const geo = await getPatientGeography(owner, {});
    expect(geo.totals).toMatchObject({ all: 8, allPrevious: 3, noVisit: 3, inside: 4, outside: 3, unknown: 1 });
    expect(geo.locations.map((l) => [l.name, l.count, l.noVisit, l.previous])).toEqual([["Makati", 4, 2, 3], ["Cebu City", 3, 0, null]]);
  });

  it("lists every Metro Manila place and withholds only small places outside it", async () => {
    mocks.repo.visitedPatientCities
      .mockResolvedValueOnce([...rows(MAKATI, 9), ...rows(PASIG, 4), ...rows(TAGUIG, 1), ...rows(CEBU, 5), ...rows(DAVAO, 1), ...rows(BAGUIO, 2)])
      .mockResolvedValueOnce([]);
    const geo = await getPatientGeography(owner, {});
    expect(geo.locations.map((l) => l.psgc)).toEqual([MAKATI, CEBU, PASIG, TAGUIG]);
    expect(geo.combined).toEqual({ inside: 0, outside: 3, leads: 0 });
    expect(geo.totals.inside).toBe(14);
    expect(geo.totals.outside).toBe(8);
    expect(JSON.stringify(geo)).not.toContain(DAVAO);
    expect(JSON.stringify(geo)).not.toContain(BAGUIO);
  });

  it("withholds the next smallest outside place when only one would be withheld", async () => {
    mocks.repo.visitedPatientCities.mockResolvedValueOnce([...rows(CEBU, 9), ...rows(DAVAO, 4), ...rows(BAGUIO, 2)]).mockResolvedValueOnce([]);
    const geo = await getPatientGeography(owner, {});
    expect(geo.locations.map((l) => l.psgc)).toEqual([CEBU]);
    expect(geo.combined).toEqual({ inside: 0, outside: 6, leads: 0 });
  });

  it("counts open leads apart from patients, listing places that only have leads", async () => {
    mocks.repo.visitedPatientCities.mockResolvedValueOnce(rows(MAKATI, 2)).mockResolvedValueOnce([]);
    mocks.repo.openLeadCities.mockResolvedValueOnce([...rows(MAKATI, 1), ...rows(PASIG, 2), ...rows(CEBU, 3), ...rows(DAVAO, 1), ...rows(BAGUIO, 1), ...rows(null, 1)]);
    const geo = await getPatientGeography(owner, {});
    expect(geo.totals).toMatchObject({ all: 2, inside: 2, leads: 9, leadsInside: 3, leadsUnplaced: 1 });
    expect(geo.locations.map((l) => [l.name, l.count, l.leads])).toEqual([["Makati", 2, 1], ["Cebu City", 0, 3], ["Pasig", 0, 2]]);
    expect(geo.combined).toEqual({ inside: 0, outside: 0, leads: 2 });
    const [[clinicId, from, to]] = mocks.repo.openLeadCities.mock.calls;
    expect(clinicId).toBe(owner.clinicId);
    expect(mocks.repo.visitedPatientCities.mock.calls[0].slice(1)).toEqual([from, to]);
  });

  it("leaves leads out for users who may not read them", async () => {
    mocks.repo.visitedPatientCities.mockResolvedValue(rows(MAKATI, 3));
    const geo = await getPatientGeography({ ...owner, permissions: owner.permissions.filter((p) => p !== "leads.read") }, {});
    expect(mocks.repo.openLeadCities).not.toHaveBeenCalled();
    expect(geo.totals.leads).toBe(0);
  });

  it("asks for the dashboard period and the window before it", async () => {
    mocks.repo.visitedPatientCities.mockResolvedValue([]);
    const today = clinicToday();
    await getPatientGeography(owner, { days: "7" });
    const [[, from, to], [, prevFrom, prevTo]] = mocks.repo.visitedPatientCities.mock.calls;
    expect(from).toEqual(clinicInstant(addDays(today, -6)));
    expect(to).toEqual(clinicInstant(addDays(today, 1)));
    expect(prevFrom).toEqual(clinicInstant(addDays(today, -13)));
    expect(prevTo).toEqual(from);
    expect(mocks.repo.noVisitPatientCities.mock.calls.map(([, end]) => end)).toEqual([to, from]);
  });

  it("is for owners with patient access only", async () => {
    await expect(getPatientGeography(frontDesk, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getPatientGeography(dentist, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.repo.visitedPatientCities).not.toHaveBeenCalled();
  });
});
