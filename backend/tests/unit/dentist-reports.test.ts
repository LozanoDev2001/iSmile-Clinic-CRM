import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@backend/generated/prisma/client";
import { makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: { dentistInvoiceLines: vi.fn(), completedVisitsWithPatient: vi.fn(), patientsBookedFrom: vi.fn() },
  settings: { findClinicSettings: vi.fn() },
  listAppointments: vi.fn(),
}));

vi.mock("@backend/features/dashboard/dashboard.repository", () => ({ dashboardRepository: mocks.repo }));
vi.mock("@backend/features/settings/settings.repository", () => ({ settingsRepository: mocks.settings }));
vi.mock("@backend/features/appointments/appointments.service", () => ({ listAppointments: mocks.listAppointments }));
vi.mock("@backend/lib/prisma", () => ({ prisma: {} }));

const { getDentistReport } = await import("@backend/features/dashboard/dentist-reports.service");

const dentist = makeUser("DENTIST");
const assistant = makeUser("DENTAL_ASSISTANT");
const accounts = makeUser("ACCOUNTS");
const d = (n: number) => new Prisma.Decimal(n);
// Friday 20 November 2026, 10:30 in Manila.
const now = new Date("2026-11-20T02:30:00Z");
const item = (description: string, qty: number, lineTotal: number, discount = 0) => ({ description, qty: d(qty), lineTotal: d(lineTotal), discount: d(discount), taxType: "non_vat" });
const invoice = (number: string, items: ReturnType<typeof item>[]) => ({ number, issuedAt: new Date("2026-11-03T03:00:00Z"), patient: { contact: { fullName: "Kyle Ong" } }, invoiceItems: items });
const appt = (id: string, status: string) => ({ id, status, startsAt: now, endsAt: now, patient: { id: "p", name: "P" } });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.settings.findClinicSettings.mockResolvedValue({ name: "iSmile Dental Home", settings: {} });
  mocks.listAppointments.mockResolvedValue([]);
});

describe("getDentistReport", () => {
  it("totals production by treatment, net of discounts, largest first", async () => {
    mocks.repo.dentistInvoiceLines.mockResolvedValue([invoice("SI-1", [item("Cleaning", 1, 1000, 200), item("Braces adjustment", 1, 3500)]), invoice("SI-2", [item("Cleaning", 2, 2000)])]);
    const report = await getDentistReport(dentist, { report: "production", month: "2026-11" }, now);
    expect(report).toMatchObject({ kind: "production", month: "2026-11", total: 6300, invoiceCount: 2, dentistName: dentist.name, clinicName: "iSmile Dental Home" });
    if (report.kind !== "production") throw new Error("wrong kind");
    expect(report.rows).toEqual([
      { label: "Braces adjustment", qty: 1, amount: 3500 },
      { label: "Cleaning", qty: 3, amount: 2800 },
    ]);
    expect(mocks.repo.dentistInvoiceLines.mock.calls[0][1]).toBe(dentist.id);
  });

  it("lists every billed line in the procedures log", async () => {
    mocks.repo.dentistInvoiceLines.mockResolvedValue([invoice("SI-1", [item("Cleaning", 1, 1000)])]);
    const report = await getDentistReport(dentist, { report: "procedures" }, now);
    expect(report).toMatchObject({ kind: "procedures", month: "2026-11", total: 1000 });
  });

  it("keeps money reports from assistants without billing access", async () => {
    await expect(getDentistReport(assistant, { report: "production" }, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getDentistReport(assistant, { report: "day-sheet" }, now)).resolves.toMatchObject({ kind: "day-sheet", dentistName: null });
  });

  it("prints Monday to Saturday for the week holding the date", async () => {
    const report = await getDentistReport(dentist, { report: "weekly-schedule", date: "2026-11-20" }, now);
    if (report.kind !== "weekly-schedule") throw new Error("wrong kind");
    expect(report.days).toEqual(["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21"]);
    expect(mocks.listAppointments).toHaveBeenCalledWith(dentist, { from: "2026-11-16", to: "2026-11-21" });
  });

  it("lists upcoming visits and patients seen recently with nothing booked", async () => {
    mocks.listAppointments.mockResolvedValue([appt("a", "booked"), appt("b", "confirmed"), appt("c", "no_show")]);
    const visit = (patientId: string, iso: string) => ({ startsAt: new Date(iso), patientId, patient: { contact: { fullName: patientId, phone: null } }, service: { name: "Check-up" } });
    mocks.repo.completedVisitsWithPatient.mockResolvedValue([visit("ana", "2026-11-10T01:00:00Z"), visit("ben", "2026-11-05T01:00:00Z"), visit("ana", "2026-10-01T01:00:00Z")]);
    mocks.repo.patientsBookedFrom.mockResolvedValue([{ patientId: "ben" }]);
    const report = await getDentistReport(dentist, { report: "follow-up" }, now);
    if (report.kind !== "follow-up") throw new Error("wrong kind");
    expect(report.upcoming.map((a) => a.id)).toEqual(["a", "b"]);
    expect(report.dueBack).toEqual([{ patientId: "ana", patientName: "ana", phone: null, lastVisit: new Date("2026-11-10T01:00:00Z"), lastService: "Check-up" }]);
    expect(report).toMatchObject({ from: "2026-11-20", to: "2026-12-20" });
  });

  it("falls back to today and this month for bad dates, and refuses unknown reports", async () => {
    await expect(getDentistReport(dentist, { report: "day-sheet", date: "nope" }, now)).resolves.toMatchObject({ date: "2026-11-20" });
    await expect(getDentistReport(dentist, { report: "salaries" }, now)).rejects.toThrow();
  });

  it("is limited to the dentist dashboard", async () => {
    await expect(getDentistReport(accounts, { report: "day-sheet" }, now)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
