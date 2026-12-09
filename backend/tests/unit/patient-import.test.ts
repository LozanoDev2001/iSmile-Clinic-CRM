import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanDate, cleanName, cleanSex, phoneKey } from "@backend/features/patients/import/import.clean";
import { CLINIC_A, makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: { identityKeys: vi.fn(), maxPatientNumber: vi.fn(), create: vi.fn() },
  audit: vi.fn(),
}));

vi.mock("@backend/features/patients/patients.repository", () => ({
  patientsRepository: mocks.repo,
}));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));
vi.mock("@backend/lib/prisma", () => ({
  prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({}) },
}));

const { checkPatientImport, importPatients } = await import("@backend/features/patients/import/import.service");

const frontDesk = makeUser("FRONT_DESK");
const accounts = makeUser("ACCOUNTS");

const row = (overrides: Record<string, string> = {}) => ({
  fullName: "Maria Santos",
  phone: "0917 555 0101",
  email: "",
  dob: "1975-08-03",
  sex: "F",
  address: "",
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.identityKeys.mockResolvedValue([
    {
      fullName: "Juan Dela Cruz",
      phone: "+63 918 222 3333",
      dob: "1980-01-02",
    },
  ]);
  mocks.repo.maxPatientNumber.mockResolvedValue(41);
  mocks.repo.create.mockImplementation(async (_clinic: string, patientNo: string) => ({ id: `id-${patientNo}` }));
});

describe("clean-up rules", () => {
  it("title-cases shouted or lowercase names and collapses spaces", () => {
    expect(cleanName("  MARIA   DELA CRUZ ")).toBe("Maria Dela Cruz");
    expect(cleanName("jose o'neil-reyes")).toBe("Jose O'Neil-Reyes");
    expect(cleanName("McArthur Santos")).toBe("McArthur Santos");
  });

  it.each([
    ["1975-08-03", "1975-08-03"],
    ["1975/8/3", "1975-08-03"],
    ["08/03/1975", "1975-08-03"],
    ["25/12/1990", "1990-12-25"],
    ["", ""],
    ["31/02/1990", null],
    ["sometime in 1990", null],
  ])("reads the birthday %s as %s", (raw, expected) => {
    expect(cleanDate(raw)).toBe(expected);
  });

  it("maps sex spellings, including Filipino", () => {
    expect([cleanSex("F"), cleanSex("Lalaki"), cleanSex("other")]).toEqual(["female", "male", ""]);
  });

  it("matches local and international forms of one mobile", () => {
    expect(phoneKey("0918 222 3333")).toBe(phoneKey("+63 918 222 3333"));
    expect(phoneKey("12345")).toBeNull();
  });
});

describe("checkPatientImport", () => {
  it("marks clean rows ready and skips duplicates and unreadable rows", async () => {
    const result = await checkPatientImport(frontDesk, {
      rows: [
        row({ fullName: "MARIA SANTOS" }),
        row({ fullName: "Someone Else", phone: "09182223333" }),
        row({ fullName: "Juan dela Cruz", phone: "", dob: "01/02/1980" }),
        row({ fullName: "Maria Santos", dob: "" }),
        row({ fullName: "Ana Reyes", phone: "", dob: "someday" }),
        row({ fullName: "", phone: "" }),
        row({ fullName: "Ben Cruz", phone: "", email: "not-an-email" }),
      ],
    });
    expect(result.counts).toEqual({ ready: 1, duplicate: 3, invalid: 3 });
    expect(result.rows[0]).toMatchObject({
      status: "ready",
      fullName: "Maria Santos",
      originalName: "MARIA SANTOS",
    });
    expect(result.rows[1]).toMatchObject({
      status: "duplicate",
      reason: expect.stringContaining("mobile"),
    });
    expect(result.rows[2]).toMatchObject({
      status: "duplicate",
      reason: expect.stringContaining("birthday"),
    });
    expect(result.rows[3]).toMatchObject({
      status: "duplicate",
      reason: "Same patient as row 1",
    });
    expect(result.rows[4]).toMatchObject({
      status: "invalid",
      reason: expect.stringContaining("someday"),
    });
    expect(result.rows[5]).toMatchObject({
      status: "invalid",
      reason: "No name",
    });
    expect(result.rows[6]).toMatchObject({ status: "invalid" });
    expect(mocks.repo.identityKeys).toHaveBeenCalledWith(CLINIC_A, expect.anything());
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });

  it("rejects an oversized file", async () => {
    await expect(
      checkPatientImport(frontDesk, {
        rows: Array.from({ length: 501 }, () => row()),
      }),
    ).rejects.toThrow();
  });

  it("requires permission to add patients", async () => {
    await expect(checkPatientImport(accounts, { rows: [row()] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("importPatients", () => {
  it("creates only ready rows, numbered in sequence, without marketing consent, and audits each", async () => {
    const outcome = await importPatients(frontDesk, {
      rows: [row(), row({ fullName: "Pedro Penduko", phone: "0917 000 1111", dob: "" }), row({ phone: "09182223333" })],
    });
    expect(outcome).toEqual({ imported: 2, skipped: 1 });
    expect(mocks.repo.create.mock.calls.map((c) => c[1])).toEqual(["P-0042", "P-0043"]);
    expect(mocks.repo.create).toHaveBeenCalledWith(
      CLINIC_A,
      "P-0042",
      expect.objectContaining({
        fullName: "Maria Santos",
        sex: "female",
        marketingOptIn: false,
      }),
      null,
      {},
    );
    expect(mocks.audit).toHaveBeenCalledTimes(2);
    expect(mocks.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "patient.created",
        metadata: { patientNo: "P-0042", imported: true },
      }),
      {},
    );
  });

  it("refuses when nothing new is left to import", async () => {
    await expect(importPatients(frontDesk, { rows: [row({ phone: "09182223333" })] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.repo.create).not.toHaveBeenCalled();
  });
});
