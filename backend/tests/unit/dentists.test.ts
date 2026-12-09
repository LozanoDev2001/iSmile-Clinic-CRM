import { beforeEach, describe, expect, it, vi } from "vitest";
import { CLINIC_A, makeUser, userIdFor } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  dentists: { list: vi.fn(), attendedCounts: vi.fn(), attendedPatients: vi.fn(), primaryCount: vi.fn(), clinicalSummaries: vi.fn() },
  listInRange: vi.fn(),
}));

vi.mock("@backend/features/dentists/dentists.repository", () => ({ dentistsRepository: mocks.dentists }));
vi.mock("@backend/features/providers/providers.repository", () => ({
  providersRepository: { findProfile: async () => null, schedule: async () => ({ weekly: null, overrides: new Map() }) },
}));
vi.mock("@backend/features/settings/settings.repository", () => ({ settingsRepository: { findClinicSettings: async () => ({ settings: {} }) } }));
vi.mock("@backend/features/catalog/catalog.repository", () => ({ catalogRepository: { assignableByIds: async () => [] } }));
vi.mock("@backend/features/appointments/appointments.repository", () => ({ appointmentsRepository: { listInRange: mocks.listInRange } }));

const { getDentistsBoard } = await import("@backend/features/dentists/dentists.service");

const DENTIST_ID = userIdFor("DENTIST");
const OTHER_ID = "00000000-0000-4000-8000-d00000000002";
const appt = (id: string, dentistId: string, status = "booked") => ({ id, status, dentist: { id: dentistId, name: "x" } });

beforeEach(() => {
  mocks.dentists.clinicalSummaries.mockResolvedValue([]);
  vi.clearAllMocks();
  mocks.dentists.list.mockResolvedValue([
    { id: DENTIST_ID, fullName: "Dr. Ana Reyes" },
    { id: OTHER_ID, fullName: "Dr. Ben Cruz" },
  ]);
  mocks.listInRange.mockResolvedValue([appt("a1", DENTIST_ID), appt("a2", OTHER_ID), appt("a3", DENTIST_ID, "no_show")]);
  mocks.dentists.attendedCounts.mockResolvedValue([{ dentistId: DENTIST_ID, count: 7 }]);
  mocks.dentists.primaryCount.mockResolvedValue(5);
  mocks.dentists.attendedPatients.mockResolvedValue([
    {
      id: "p1",
      patientNo: "P-0001",
      dob: new Date("2015-04-02T00:00:00Z"),
      sex: "female",
      primaryDentistId: OTHER_ID,
      contact: { fullName: "Maria Lopez", phone: "+63 917 555 0101" },
      treatmentPlans: [{ treatmentItems: [{ service: { name: "Braces" } }] }],
      leads: [{ services: [{ service: { name: "Braces" } }, { service: { name: "Whitening" } }] }],
      appointments: [],
      encounters: [{ occurredAt: new Date("2026-11-20T02:00:00Z") }],
    },
  ]);
});

describe("getDentistsBoard", () => {
  it("summarises every dentist's day and details the first by default", async () => {
    const board = await getDentistsBoard(makeUser("OWNER"), { date: "2026-11-18" });
    expect(board.date).toBe("2026-11-18");
    expect(board.dentists).toEqual([
      { id: DENTIST_ID, name: "Dr. Ana Reyes", designation: null, treatmentAreas: [], serviceCount: 0, appointmentCount: 1, patientCount: 7 },
      { id: OTHER_ID, name: "Dr. Ben Cruz", designation: null, treatmentAreas: [], serviceCount: 0, appointmentCount: 1, patientCount: 0 },
    ]);
    expect(board.selected?.appointments.map((a) => a.id)).toEqual(["a1", "a3"]);
    // A patient they treat but don't oversee is listed, with what they need and what they asked about.
    expect(board.selected?.patients).toEqual([
      {
        id: "p1",
        name: "Maria Lopez",
        patientNo: "P-0001",
        dob: "2015-04-02",
        sex: "female",
        phone: "+63 917 555 0101",
        primary: false,
        treating: ["Braces"],
        interestedIn: ["Braces", "Whitening"],
        nextVisit: null,
        lastVisit: new Date("2026-11-20T02:00:00Z"),
      },
    ]);
    expect(board.selected?.primaryPatientCount).toBe(5);
    expect(mocks.dentists.attendedPatients).toHaveBeenCalledTimes(1);
  });

  it("details the dentist picked in the query", async () => {
    const board = await getDentistsBoard(makeUser("OWNER"), { dentist: OTHER_ID, date: "2026-11-18" });
    expect(board.selected?.id).toBe(OTHER_ID);
    expect(board.selected?.appointments.map((a) => a.id)).toEqual(["a2"]);
  });

  it("is closed to dentists unless an owner grants the Dentists window", async () => {
    await expect(getDentistsBoard(makeUser("DENTIST"), {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("limits a dentist given the Dentists window to their own schedule", async () => {
    const dentist = makeUser("DENTIST");
    await getDentistsBoard({ ...dentist, permissions: [...dentist.permissions, "dentists.read"] }, { dentist: OTHER_ID });
    expect(mocks.dentists.list).toHaveBeenCalledWith({ clinicId: CLINIC_A, assigneeId: DENTIST_ID });
    expect(mocks.listInRange).toHaveBeenCalledWith({ clinicId: CLINIC_A, assigneeId: DENTIST_ID }, expect.any(Date), expect.any(Date));
  });

  it("falls back to today for an invalid date", async () => {
    const board = await getDentistsBoard(makeUser("OWNER"), { date: "not-a-date" });
    expect(board.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("dentist clinical summary", () => {
  it("shows the designation and derives treatment areas from assigned services only", async () => {
    mocks.dentists.list.mockResolvedValue([{ id: DENTIST_ID, fullName: "Dr. Reyes" }]);
    mocks.dentists.clinicalSummaries.mockResolvedValue([
      {
        userId: DENTIST_ID,
        designation: "general",
        primarySpecialty: "orthodontics",
        services: [{ service: { categoryKey: "preventive_dentistry" } }, { service: { categoryKey: "preventive_dentistry" } }, { service: { categoryKey: "endodontics" } }],
      },
    ]);
    const board = await getDentistsBoard(makeUser("OWNER"), {});
    expect(board.dentists[0]).toMatchObject({ designation: "General Dentist", treatmentAreas: ["Preventive Dentistry", "Endodontics"], serviceCount: 3 });
  });
});
