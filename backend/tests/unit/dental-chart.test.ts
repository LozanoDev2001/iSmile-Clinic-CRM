import { beforeEach, describe, expect, it, vi } from "vitest";
import { CLINIC_A, makeUser } from "../helpers/fixtures";
import { findingInputSchema } from "@backend/features/dental-chart/dental-chart.schema";
import type { FindingInput } from "@backend/features/dental-chart/dental-chart.types";
import { ALL_TEETH, PERMANENT_LOWER, PERMANENT_UPPER, PRIMARY_LOWER, PRIMARY_UPPER, dentitionForAge, surfacesFor, toothKind, toothName } from "@backend/features/dental-chart/teeth";

const mocks = vi.hoisted(() => ({
  chart: {
    toothRecords: vi.fn(),
    create: vi.fn(),
    findOpen: vi.fn(),
    end: vi.fn(),
    chartSources: vi.fn(),
  },
  patients: { findById: vi.fn() },
  audit: vi.fn(),
}));

vi.mock("@backend/features/dental-chart/dental-chart.repository", () => ({
  dentalChartRepository: mocks.chart,
}));
vi.mock("@backend/features/patients/patients.repository", () => ({
  patientsRepository: mocks.patients,
}));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));
vi.mock("@backend/lib/prisma", () => ({
  prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({}) },
}));

const { endFinding, getToothDetail, recordFinding, toothState } = await import("@backend/features/dental-chart/dental-chart.service");

const PATIENT_ID = "00000000-0000-4000-8000-800000000001";
const FINDING_ID = "00000000-0000-4000-8000-900000000001";
const owner = makeUser("OWNER");
const dentist = makeUser("DENTIST");
const assistant = makeUser("DENTAL_ASSISTANT");
const frontDesk = makeUser("FRONT_DESK");

const filling: FindingInput = {
  tooth: "16",
  condition: "filling",
  status: "planned",
  surfaces: ["mesial", "occlusal"],
  diagnosis: "Occlusal caries",
  notes: "Patient anxious",
};
const openFinding = {
  id: FINDING_ID,
  tooth: "16",
  condition: "filling",
  status: "planned",
  surfaces: "mesial,occlusal",
  diagnosis: null,
  notes: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.patients.findById.mockResolvedValue({ id: PATIENT_ID });
  mocks.chart.create.mockResolvedValue({ id: FINDING_ID });
  mocks.chart.findOpen.mockResolvedValue(openFinding);
  mocks.chart.end.mockResolvedValue(1);
  mocks.chart.toothRecords.mockResolvedValue([[], [], []]);
});

describe("FDI teeth", () => {
  it("has 32 permanent and 20 primary teeth, each once", () => {
    expect(PERMANENT_UPPER.length + PERMANENT_LOWER.length).toBe(32);
    expect(PRIMARY_UPPER.length + PRIMARY_LOWER.length).toBe(20);
    expect(new Set(ALL_TEETH).size).toBe(52);
  });

  it("draws rows from the patient's right to left", () => {
    expect(PERMANENT_UPPER.slice(6, 10)).toEqual(["12", "11", "21", "22"]);
    expect(PERMANENT_LOWER.slice(0, 2)).toEqual(["48", "47"]);
    expect(PRIMARY_UPPER).toEqual(["55", "54", "53", "52", "51", "61", "62", "63", "64", "65"]);
    expect(PRIMARY_LOWER).toEqual(["85", "84", "83", "82", "81", "71", "72", "73", "74", "75"]);
  });

  it("names teeth and their surfaces by position", () => {
    expect([toothKind("14"), toothKind("54"), toothKind("13"), toothKind("31")]).toEqual(["premolar", "molar", "canine", "incisor"]);
    expect(toothName("16")).toBe("First molar");
    expect(toothName("84")).toBe("First molar");
    expect(surfacesFor("11")).toEqual(["mesial", "distal", "incisal", "labial", "palatal"]);
    expect(surfacesFor("36")).toEqual(["mesial", "distal", "occlusal", "buccal", "lingual"]);
  });

  it("picks the dentition by age", () => {
    expect([dentitionForAge(4), dentitionForAge(6), dentitionForAge(12), dentitionForAge(13), dentitionForAge(null)]).toEqual(["primary", "mixed", "mixed", "permanent", "permanent"]);
  });
});

describe("finding validation", () => {
  const issues = (input: Record<string, unknown>) => findingInputSchema.safeParse({ ...filling, ...input }).error?.issues.map((i) => i.message) ?? [];

  it("accepts a valid surface finding", () => expect(issues({})).toEqual([]));
  it("rejects teeth outside FDI numbering", () => expect(issues({ tooth: "19" })).toHaveLength(1));
  it("records caries only as found on exam", () => expect(issues({ condition: "caries", status: "planned" })).toEqual(["This is recorded as found on examination."]));
  it("refuses implants on primary teeth", () => expect(issues({ tooth: "54", condition: "implant", surfaces: [] })).toEqual(["Implants aren't placed on primary teeth."]));
  it("requires surfaces for a filling", () => expect(issues({ surfaces: [] })).toEqual(["Choose at least one surface."]));
  it("keeps surfaces off whole-tooth work", () => expect(issues({ condition: "crown" })).toEqual(["This applies to the whole tooth; clear the surfaces."]));
  it("rejects surfaces the tooth doesn't have", () => expect(issues({ surfaces: ["incisal"] })).toEqual(["That surface doesn't apply to this tooth."]));
});

describe("toothState", () => {
  const mark = (condition: string, status = "existing") => ({ condition, status, surfaces: [], label: null }) as Parameters<typeof toothState>[0][number];
  it("ranks extraction, then planned work, then problems, then restorations", () => {
    expect(toothState([])).toBe("healthy");
    expect(toothState([mark("filling", "completed")])).toBe("treated");
    expect(toothState([mark("crown"), mark("root_canal")])).toBe("crown");
    expect(toothState([mark("crown"), mark("caries")])).toBe("attention");
    expect(toothState([mark("caries"), mark("filling", "planned")])).toBe("planned");
    expect(toothState([mark("extracted", "planned")])).toBe("planned");
    expect(toothState([mark("missing"), mark("filling", "planned")])).toBe("extracted");
  });
});

describe("tooth records access", () => {
  it("lets the dental assistant read but not write", async () => {
    await expect(getToothDetail(assistant, PATIENT_ID, "16")).resolves.toMatchObject({ tooth: "16", summary: { state: "healthy" } });
    await expect(recordFinding(assistant, PATIENT_ID, filling)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("keeps the front desk out of clinical records", async () => {
    await expect(getToothDetail(frontDesk, PATIENT_ID, "16")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("hides patients outside a dentist's own list", async () => {
    mocks.patients.findById.mockResolvedValue(null);
    await expect(recordFinding(dentist, PATIENT_ID, filling)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mocks.patients.findById).toHaveBeenCalledWith({ clinicId: CLINIC_A, assigneeId: dentist.id }, PATIENT_ID, { includeMedical: false });
    expect(mocks.chart.create).not.toHaveBeenCalled();
  });
});

describe("recordFinding", () => {
  it("saves the finding against the patient and audits it without clinical text", async () => {
    await recordFinding(owner, PATIENT_ID, filling);
    expect(mocks.chart.create).toHaveBeenCalledWith(
      expect.objectContaining({
        clinicId: CLINIC_A,
        patientId: PATIENT_ID,
        tooth: "16",
        surfaces: "mesial,occlusal",
        notes: "Patient anxious",
        recordedById: owner.id,
      }),
      expect.anything(),
    );
    const entry = mocks.audit.mock.calls[0][0];
    expect(entry).toMatchObject({
      action: "tooth_finding.recorded",
      metadata: {
        patientId: PATIENT_ID,
        tooth: "16",
        condition: "filling",
        status: "planned",
      },
    });
    expect(JSON.stringify(entry)).not.toContain("anxious");
  });
});

describe("endFinding", () => {
  it("marks planned work done by closing it and recording the completed treatment", async () => {
    await endFinding(dentist, PATIENT_ID, {
      findingId: FINDING_ID,
      reason: "completed",
    });
    expect(mocks.chart.end).toHaveBeenCalledWith(FINDING_ID, dentist.id, "completed", expect.anything());
    expect(mocks.chart.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tooth: "16",
        status: "completed",
        surfaces: "mesial,occlusal",
      }),
      expect.anything(),
    );
    expect(mocks.audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "tooth_finding.ended",
        metadata: { patientId: PATIENT_ID, tooth: "16", reason: "completed" },
      }),
      expect.anything(),
    );
  });

  it("only marks planned work done", async () => {
    mocks.chart.findOpen.mockResolvedValue({
      ...openFinding,
      status: "existing",
    });
    await expect(
      endFinding(dentist, PATIENT_ID, {
        findingId: FINDING_ID,
        reason: "completed",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(mocks.chart.end).not.toHaveBeenCalled();
  });

  it("refuses a finding that is already closed", async () => {
    mocks.chart.findOpen.mockResolvedValue(null);
    await expect(
      endFinding(dentist, PATIENT_ID, {
        findingId: FINDING_ID,
        reason: "error",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("stops a double submit from closing twice", async () => {
    mocks.chart.end.mockResolvedValue(0);
    await expect(
      endFinding(dentist, PATIENT_ID, {
        findingId: FINDING_ID,
        reason: "completed",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.chart.create).not.toHaveBeenCalled();
  });
});
