import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, addMonths, clinicInstant, clinicToday } from "@backend/config/clinic";
import { BOOKING_AHEAD_MONTHS } from "@backend/features/appointments/appointment.schema";
import { WEEKDAYS } from "@backend/features/settings/settings.schema";
import { CLINIC_A, makeUser, userIdFor } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: { busy: vi.fn(), lockDentist: vi.fn(), create: vi.fn(), findById: vi.fn(), reschedule: vi.fn(), setStatus: vi.fn(), addNote: vi.fn(), createEncounter: vi.fn(), listInRange: vi.fn() },
  patients: { exists: vi.fn() },
  providers: { isBookable: vi.fn(), bookable: vi.fn(), schedule: vi.fn(), findProfile: vi.fn() },
  catalog: { findActiveByIds: vi.fn(), listBookable: vi.fn() },
  settings: { findClinicSettings: vi.fn() },
  audit: vi.fn(),
}));

vi.mock("@backend/features/appointments/appointments.repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/features/appointments/appointments.repository")>()),
  appointmentsRepository: mocks.repo,
}));
vi.mock("@backend/features/patients/patients.repository", () => ({ patientsRepository: mocks.patients }));
vi.mock("@backend/features/providers/providers.repository", () => ({ providersRepository: mocks.providers }));
vi.mock("@backend/features/catalog/catalog.repository", () => ({ catalogRepository: mocks.catalog }));
vi.mock("@backend/features/settings/settings.repository", () => ({ settingsRepository: mocks.settings }));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));
vi.mock("@backend/lib/prisma", () => ({ prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({}) } }));

const { bookAppointment, cancelAppointment, changeAppointmentStatus, computeOpenSlots, getBookingOptions, getOpenDays, rescheduleAppointment } = await import("@backend/features/appointments/appointments.service");

const APPT_ID = "00000000-0000-4000-8000-900000000001";
const PATIENT_ID = "00000000-0000-4000-8000-800000000001";
const DENTIST_ID = userIdFor("DENTIST");
const OTHER_DENTIST = "00000000-0000-4000-8000-100000000099";
const SERVICE_A = "00000000-0000-4000-8000-a00000000001";
const SERVICE_B = "00000000-0000-4000-8000-a00000000002";
const frontDesk = makeUser("FRONT_DESK");
const dentist = makeUser("DENTIST");
const accounts = makeUser("ACCOUNTS");

const ALL_DAYS_OPEN = WEEKDAYS.map((day) => ({ day, closed: false, open: "09:00", close: "18:00" }));
const tomorrow = addDays(clinicToday(), 1);
const NINE = 9 * 60;

const booking = (patch: Record<string, unknown> = {}) => ({
  dentistId: DENTIST_ID,
  date: tomorrow,
  startMinutes: NINE,
  durationMinutes: 60,
  patientId: PATIENT_ID,
  serviceIds: [] as string[],
  bookingSource: "front_desk" as const,
  notes: "",
  ...patch,
});

const row = (patch: Record<string, unknown> = {}) => ({
  id: APPT_ID,
  startsAt: clinicInstant(clinicToday(), NINE),
  endsAt: clinicInstant(clinicToday(), NINE + 30),
  status: "booked",
  bookingSource: "front_desk",
  notes: null,
  patientId: PATIENT_ID,
  dentistId: DENTIST_ID,
  patient: { id: PATIENT_ID, patientNo: "P-0001", contact: { fullName: "Maria Lopez", phone: null }, payer: null },
  dentist: { id: DENTIST_ID, fullName: "Dr. Ana Reyes" },
  service: null,
  services: [],
  ...patch,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.settings.findClinicSettings.mockResolvedValue({ name: "iSmile", settings: { profile: { tagline: "", phone: "", address: "", hours: ALL_DAYS_OPEN } } });
  mocks.repo.busy.mockResolvedValue([]);
  mocks.repo.create.mockResolvedValue({ id: APPT_ID });
  mocks.repo.findById.mockResolvedValue(row());
  mocks.patients.exists.mockResolvedValue({ id: PATIENT_ID, contactId: "c1" });
  mocks.providers.isBookable.mockResolvedValue(1);
  mocks.providers.findProfile.mockResolvedValue(null);
  mocks.providers.schedule.mockResolvedValue({ weekly: null, overrides: new Map() });
});

describe("addMonths", () => {
  it.each([
    ["2026-11-20", 2, "2027-01-20"],
    ["2026-12-31", 2, "2027-02-28"],
    ["2027-12-31", 2, "2028-02-29"],
    ["2026-01-31", 1, "2026-02-28"],
  ])("%s + %i months is %s", (date, months, expected) => {
    expect(addMonths(date, months)).toBe(expected);
  });
});

describe("computeOpenSlots", () => {
  const morning = [{ start: 540, end: 720 }];

  it("steps every 30 minutes and keeps the visit inside the working period", () => {
    expect(computeOpenSlots(morning, 60, [], null)).toEqual([540, 570, 600, 630, 660]);
  });

  it("skips times that overlap a booking, but allows back-to-back visits", () => {
    expect(computeOpenSlots(morning, 60, [{ start: 600, end: 660 }], null)).toEqual([540, 660]);
  });

  it("leaves out times already past, and days with no working period", () => {
    expect(computeOpenSlots(morning, 30, [], 640)).toEqual([660, 690]);
    expect(computeOpenSlots([], 30, [], null)).toEqual([]);
  });

  it("never lets a visit run into a break: 11:30–12:30 is refused when the break starts at 12:00", () => {
    const withBreak = [{ start: 540, end: 720 }, { start: 780, end: 1020 }];
    const slots = computeOpenSlots(withBreak, 60, [], null);
    expect(slots).not.toContain(690);
    expect(slots).toContain(660);
    expect(slots).toContain(780);
  });
});

describe("getOpenDays", () => {
  const nextMonth = addMonths(clinicToday(), 1).slice(0, 7);

  it("counts open start times for each open day of the month", async () => {
    const days = await getOpenDays(frontDesk, { dentistId: DENTIST_ID, month: nextMonth, durationMinutes: 60 });
    // Open 09:00-18:00 every day: starts every 30 minutes from 09:00 to 17:00.
    expect(days[0]).toEqual({ date: `${nextMonth}-01`, slots: 17 });
    expect(days.every((d) => d.date.startsWith(nextMonth))).toBe(true);
  });

  it("leaves out times the dentist is already booked", async () => {
    const first = `${nextMonth}-01`;
    mocks.repo.busy.mockResolvedValue([{ startsAt: clinicInstant(first, NINE), endsAt: clinicInstant(first, NINE + 60) }]);
    const days = await getOpenDays(frontDesk, { dentistId: DENTIST_ID, month: nextMonth, durationMinutes: 60 });
    // 09:00 and 09:30 overlap the booking.
    expect(days[0]).toEqual({ date: first, slots: 15 });
    expect(days[1].slots).toBe(17);
  });

  it("leaves out days the clinic is closed", async () => {
    mocks.settings.findClinicSettings.mockResolvedValue({ name: "iSmile", settings: { profile: { tagline: "", phone: "", address: "", hours: ALL_DAYS_OPEN.map((h) => ({ ...h, closed: true })) } } });
    await expect(getOpenDays(frontDesk, { dentistId: DENTIST_ID, month: nextMonth, durationMinutes: 60 })).resolves.toEqual([]);
  });

  it("returns nothing for months outside the booking window", async () => {
    await expect(getOpenDays(frontDesk, { dentistId: DENTIST_ID, month: "2000-01", durationMinutes: 60 })).resolves.toEqual([]);
  });
});

describe("bookAppointment", () => {
  it("books an open slot under a dentist lock and audits it", async () => {
    await expect(bookAppointment(frontDesk, booking())).resolves.toEqual({ id: APPT_ID });
    expect(mocks.repo.lockDentist).toHaveBeenCalledWith(DENTIST_ID, {});
    const [, data] = mocks.repo.create.mock.calls[0];
    expect(data).toMatchObject({ dentistId: DENTIST_ID, startsAt: clinicInstant(tomorrow, NINE), endsAt: clinicInstant(tomorrow, NINE + 60), serviceIds: [], notes: null });
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "appointment.booked", clinicId: CLINIC_A }), {});
  });

  it("refuses a provider who doesn't take appointments, checking only after taking the dentist lock", async () => {
    mocks.providers.isBookable.mockResolvedValue(0);
    await expect(bookAppointment(frontDesk, booking())).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.repo.lockDentist.mock.invocationCallOrder[0]).toBeLessThan(mocks.providers.isBookable.mock.invocationCallOrder[0]);
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it("books several services in the order picked", async () => {
    const ids = [SERVICE_A, SERVICE_B];
    mocks.catalog.findActiveByIds.mockResolvedValue(ids.map((id) => ({ id, kind: "service", bookable: true })));
    await bookAppointment(frontDesk, booking({ serviceIds: ids }));
    expect(mocks.catalog.findActiveByIds).toHaveBeenCalledWith(CLINIC_A, ids, {});
    expect(mocks.repo.create.mock.calls[0][1]).toMatchObject({ serviceIds: ids });
  });

  it("only books a dentist for services assigned to them, once they have any set up", async () => {
    const ids = [SERVICE_A, SERVICE_B];
    mocks.catalog.findActiveByIds.mockResolvedValue(ids.map((id) => ({ id, kind: "service", bookable: true })));
    mocks.providers.findProfile.mockResolvedValue({ serviceIds: [SERVICE_A] });
    await expect(bookAppointment(frontDesk, booking({ serviceIds: ids }))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.repo.create).not.toHaveBeenCalled();

    mocks.providers.findProfile.mockResolvedValue({ serviceIds: ids });
    await bookAppointment(frontDesk, booking({ serviceIds: ids }));
    expect(mocks.repo.create).toHaveBeenCalled();
  });

  it("refuses a service switched off for booking", async () => {
    mocks.catalog.findActiveByIds.mockResolvedValue([{ id: SERVICE_A, kind: "service", bookable: false }]);
    await expect(bookAppointment(frontDesk, booking({ serviceIds: [SERVICE_A] }))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("refuses a service whose category is switched off", async () => {
    mocks.settings.findClinicSettings.mockResolvedValue({ name: "iSmile", settings: { profile: { tagline: "", phone: "", address: "", hours: ALL_DAYS_OPEN }, catalog: { categories: [{ key: "orthodontics", label: "Orthodontics", active: false }] } } });
    mocks.catalog.findActiveByIds.mockResolvedValue([{ id: SERVICE_A, kind: "service", bookable: true, categoryKey: "orthodontics" }]);
    await expect(bookAppointment(frontDesk, booking({ serviceIds: [SERVICE_A] }))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it("refuses a service that isn't active in the clinic's price list", async () => {
    mocks.catalog.findActiveByIds.mockResolvedValue([{ id: SERVICE_A }]);
    await expect(bookAppointment(frontDesk, booking({ serviceIds: [SERVICE_A, SERVICE_B] }))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it("refuses the same service twice", async () => {
    await expect(bookAppointment(frontDesk, booking({ serviceIds: [SERVICE_A, SERVICE_A] }))).rejects.toThrow();
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it("refuses a slot the dentist already has", async () => {
    mocks.repo.busy.mockResolvedValueOnce([{ startsAt: clinicInstant(tomorrow, NINE + 30), endsAt: clinicInstant(tomorrow, NINE + 60) }]);
    await expect(bookAppointment(frontDesk, booking())).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it("refuses when the patient is booked elsewhere at that time", async () => {
    mocks.repo.busy.mockResolvedValueOnce([]).mockResolvedValueOnce([{ startsAt: clinicInstant(tomorrow, NINE), endsAt: clinicInstant(tomorrow, NINE + 30) }]);
    await expect(bookAppointment(frontDesk, booking())).rejects.toMatchObject({ code: "CONFLICT", message: expect.stringContaining("patient") });
  });

  it("refuses times outside opening hours or in the past", async () => {
    await expect(bookAppointment(frontDesk, booking({ startMinutes: 17 * 60 + 30 }))).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(bookAppointment(frontDesk, booking({ date: addDays(clinicToday(), -1) }))).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("refuses days beyond the advance-booking window", async () => {
    const tooFar = addDays(addMonths(clinicToday(), BOOKING_AHEAD_MONTHS), 1);
    await expect(bookAppointment(frontDesk, booking({ date: tooFar }))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it("never lets a dentist book, even for themselves", async () => {
    await expect(bookAppointment(dentist, booking({ dentistId: OTHER_DENTIST }))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(bookAppointment(dentist, booking())).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it("refuses a patient outside the user's scope", async () => {
    mocks.patients.exists.mockResolvedValue(null);
    await expect(bookAppointment(frontDesk, booking())).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("needs booking permission", async () => {
    await expect(bookAppointment(accounts, booking())).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getBookingOptions", () => {
  it("leaves out services under a switched-off category instead of listing them as uncategorized", async () => {
    mocks.settings.findClinicSettings.mockResolvedValue({
      name: "iSmile",
      settings: { profile: { tagline: "", phone: "", address: "", hours: ALL_DAYS_OPEN }, catalog: { categories: [{ key: "orthodontics", label: "Orthodontics", active: false }, { key: "diagnostics", label: "Diagnostics", active: true }] } },
    });
    mocks.providers.bookable.mockResolvedValue([]);
    mocks.catalog.listBookable.mockResolvedValue([
      { id: SERVICE_A, name: "Braces adjustment", durationMinutes: 30, price: { toNumber: () => 0 }, categoryKey: "orthodontics" },
      { id: SERVICE_B, name: "Panoramic X-ray", durationMinutes: 15, price: { toNumber: () => 0 }, categoryKey: "diagnostics" },
    ]);
    const options = await getBookingOptions(frontDesk);
    expect(options.services.map((s) => s.id)).toEqual([SERVICE_B]);
    expect(options.categories.map((c) => c.key)).toEqual(["diagnostics"]);
  });
});

describe("rescheduleAppointment", () => {
  it("excludes the appointment itself when checking the new slot, and rebooks a no-show", async () => {
    mocks.repo.findById.mockResolvedValue(row({ status: "no_show" }));
    await rescheduleAppointment(frontDesk, APPT_ID, { dentistId: DENTIST_ID, date: tomorrow, startMinutes: NINE, durationMinutes: 30 });
    expect(mocks.repo.busy).toHaveBeenCalledWith(CLINIC_A, { dentistId: DENTIST_ID }, expect.any(Date), expect.any(Date), APPT_ID, {});
    expect(mocks.repo.reschedule).toHaveBeenCalledWith(APPT_ID, expect.objectContaining({ dentistId: DENTIST_ID }), {});
  });

  it("refuses to move a finished visit", async () => {
    mocks.repo.findById.mockResolvedValue(row({ status: "completed" }));
    await expect(rescheduleAppointment(frontDesk, APPT_ID, { dentistId: DENTIST_ID, date: tomorrow, startMinutes: NINE, durationMinutes: 30 })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("changeAppointmentStatus", () => {
  it("records a visit when it is finished", async () => {
    mocks.repo.findById.mockResolvedValue(row({ status: "in_progress" }));
    const updated = await changeAppointmentStatus(frontDesk, APPT_ID, { status: "completed" });
    expect(updated.status).toBe("completed");
    expect(mocks.repo.createEncounter).toHaveBeenCalledWith({ clinicId: CLINIC_A, patientId: PATIENT_ID, appointmentId: APPT_ID, dentistId: DENTIST_ID }, {});
  });

  it("saves the procedure note with the step", async () => {
    mocks.repo.findById.mockResolvedValue(row({ status: "in_progress" }));
    await changeAppointmentStatus(frontDesk, APPT_ID, { status: "completed", note: "  Composite filling, tooth 36  " });
    expect(mocks.repo.addNote).toHaveBeenCalledWith({ appointmentId: APPT_ID, authorId: frontDesk.id, status: "completed", body: "Composite filling, tooth 36" }, {});
  });

  it("skips a blank note and refuses an over-long one", async () => {
    mocks.repo.findById.mockResolvedValue(row({ status: "in_progress" }));
    await changeAppointmentStatus(frontDesk, APPT_ID, { status: "completed", note: "   " });
    expect(mocks.repo.addNote).not.toHaveBeenCalled();
    await expect(changeAppointmentStatus(frontDesk, APPT_ID, { status: "completed", note: "x".repeat(2001) })).rejects.toThrow();
    expect(mocks.repo.setStatus).toHaveBeenCalledTimes(1);
  });

  it("only allows the next steps of the visit", async () => {
    await expect(changeAppointmentStatus(frontDesk, APPT_ID, { status: "completed" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(changeAppointmentStatus(frontDesk, APPT_ID, { status: "booked" })).rejects.toThrow();
    expect(mocks.repo.setStatus).not.toHaveBeenCalled();
  });

  it("allows confirming ahead of time but not checking in", async () => {
    mocks.repo.findById.mockResolvedValue(row({ startsAt: clinicInstant(tomorrow, NINE) }));
    await expect(changeAppointmentStatus(frontDesk, APPT_ID, { status: "checked_in" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(changeAppointmentStatus(frontDesk, APPT_ID, { status: "no_show" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(changeAppointmentStatus(frontDesk, APPT_ID, { status: "confirmed" })).resolves.toMatchObject({ status: "confirmed" });
  });
});

describe("cancelAppointment", () => {
  it("cancels upcoming appointments only", async () => {
    await cancelAppointment(frontDesk, APPT_ID);
    expect(mocks.repo.setStatus).toHaveBeenCalledWith(APPT_ID, "cancelled", {});
    mocks.repo.findById.mockResolvedValue(row({ status: "checked_in" }));
    await expect(cancelAppointment(frontDesk, APPT_ID)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
