import { beforeEach, describe, expect, it, vi } from "vitest";
import { CLINIC_A, makeUser } from "../helpers/fixtures";
import { assessmentInputSchema, missingForCompletion, toInternationalPhone, type AssessmentInput } from "@backend/features/assessments/assessment.schema";

const mocks = vi.hoisted(() => ({
  repo: { findForPatient: vi.fn(), current: vi.fn(), create: vi.fn(), update: vi.fn(), addVersion: vi.fn(), setReportedMedical: vi.fn() },
  patients: { findById: vi.fn() },
  replaceEmergencyContact: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@backend/features/assessments/assessment.repository", () => ({ assessmentRepository: mocks.repo }));
vi.mock("@backend/features/patients/patients.repository", () => ({ patientsRepository: mocks.patients, replaceEmergencyContact: mocks.replaceEmergencyContact }));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));
vi.mock("@backend/lib/prisma", () => ({ prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({}) } }));

const { getAssessment, saveAssessment } = await import("@backend/features/assessments/assessment.service");

const PATIENT_ID = "00000000-0000-4000-8000-800000000001";
const ASSESSMENT_ID = "00000000-0000-4000-8000-a00000000001";
const dentist = makeUser("DENTIST");
const assistant = makeUser("DENTAL_ASSISTANT");
const frontDesk = makeUser("FRONT_DESK");

/** Every required question answered, with made-up test data. */
const complete: AssessmentInput = {
  emergencyName: "Test Contact",
  emergencyMobile: "+63 917 000 0000",
  landlineNotApplicable: true,
  healthChanged: false,
  lastPhysicalExam: "unknown",
  physicianCare: false,
  takingMedication: true,
  medicationDetails: "Test medicine 5 mg",
  hasAllergies: false,
  diagnosedDisease: false,
  pacemaker: false,
  rheumaticFever: false,
  cardiovascular: false,
  seriousIllness: false,
  conditions: ["asthma", "other"],
  conditionsOther: "Test condition",
  excessiveBleeding: false,
  infectious: ["none"],
  cancer: false,
  smokeOrDrink: false,
  reasonForVisit: "Check-up",
  lastDentalVisit: "2025-01-15",
  lastXray: "never",
  previousTreatments: ["prophylaxis"],
  symptoms: ["none"],
  jawClicking: false,
  headaches: false,
  lostTeeth: false,
  orthodontic: false,
  unpleasantExperience: false,
  brushing: "Twice a day, 2 minutes",
  flossTongue: true,
  fluoride: true,
  habits: ["none"],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.patients.findById.mockResolvedValue({ id: PATIENT_ID });
  mocks.repo.current.mockResolvedValue(null);
  mocks.repo.create.mockResolvedValue({ id: ASSESSMENT_ID, version: 1 });
  mocks.repo.update.mockResolvedValue(1);
});

describe("assessment answers", () => {
  const parse = (input: AssessmentInput) => assessmentInputSchema.safeParse(input);

  it("leaves unanswered questions unanswered instead of No", () => {
    const v = assessmentInputSchema.parse({});
    expect([v.hasAllergies, v.conditions, v.lastXray, v.comments]).toEqual([null, null, null, null]);
  });

  it("keeps None on its own", () => {
    expect(parse({ symptoms: ["none", "bad_breath"] }).success).toBe(false);
    expect(parse({ symptoms: ["none"] }).success).toBe(true);
  });

  it("drops details once their answer is no longer Yes or Other", () => {
    const v = assessmentInputSchema.parse({ cancer: false, cancerDetails: "old", conditions: ["asthma"], conditionsOther: "old", smokeOrDrink: false, smokeDrinkKind: "both" });
    expect([v.cancerDetails, v.conditionsOther, v.smokeDrinkKind]).toEqual([null, null, null]);
  });

  it("clears shared allergy text only on an explicit No", () => {
    expect(assessmentInputSchema.parse({ hasAllergies: null, allergyDetails: "Penicillin" }).allergyDetails).toBe("Penicillin");
    expect(assessmentInputSchema.parse({ hasAllergies: false, allergyDetails: "Penicillin" }).allergyDetails).toBeNull();
  });

  it("stores phones with their country code and rejects local-only numbers", () => {
    expect(assessmentInputSchema.parse({ emergencyName: "A", emergencyMobile: "+63 917 123 4567" }).emergencyMobile).toBe("+639171234567");
    expect(parse({ emergencyName: "A", emergencyMobile: "0917 123 4567" }).success).toBe(false);
    expect(toInternationalPhone("0917 123 4567")).toBe("+639171234567");
  });

  it("accepts unknown or never for dates but not future dates", () => {
    expect(parse({ lastXray: "never", lastDentalVisit: "unknown" }).success).toBe(true);
    expect(parse({ lastDentalVisit: "2999-01-01" }).success).toBe(false);
  });

  it("lists what's missing before an assessment can be completed", () => {
    expect(missingForCompletion(assessmentInputSchema.parse(complete))).toEqual({});
    const missing = missingForCompletion(assessmentInputSchema.parse({ ...complete, landlineNotApplicable: false, hasAllergies: true, habits: null }));
    expect(Object.keys(missing).sort()).toEqual(["allergyDetails", "emergencyLandline", "habits"]);
  });
});

describe("assessment access", () => {
  it("keeps the front desk out", async () => {
    await expect(getAssessment(frontDesk, PATIENT_ID)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("lets the dental assistant read but not save", async () => {
    mocks.repo.findForPatient.mockResolvedValue({ medicalAlerts: null, medications: null, patientGuardians: [], assessment: null });
    await expect(getAssessment(assistant, PATIENT_ID)).resolves.toMatchObject({ status: "not_started", version: null });
    await expect(saveAssessment(assistant, PATIENT_ID, complete, "complete", null)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("hides patients outside a dentist's own list", async () => {
    mocks.patients.findById.mockResolvedValue(null);
    await expect(saveAssessment(dentist, PATIENT_ID, complete, "draft", null)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mocks.patients.findById).toHaveBeenCalledWith({ clinicId: CLINIC_A, assigneeId: dentist.id }, PATIENT_ID, { includeMedical: false });
  });
});

describe("getAssessment", () => {
  it("merges saved answers with the profile's shared fields", async () => {
    mocks.repo.findForPatient.mockResolvedValue({
      medicalAlerts: "Penicillin",
      medications: null,
      patientGuardians: [{ relationship: "Sister", landline: null, landlineNa: true, guardianContact: { fullName: "Test Contact", phone: "0917 000 0000" } }],
      assessment: { status: "in_progress", answers: { hasAllergies: true, symptoms: ["bad_breath"] }, version: 2, createdAt: new Date(), updatedAt: new Date(), completedAt: null, createdBy: null, updatedBy: { fullName: "Dr. Test" }, versions: [] },
    });
    const a = await getAssessment(dentist, PATIENT_ID);
    expect(a.values).toMatchObject({ hasAllergies: true, allergyDetails: "Penicillin", symptoms: ["bad_breath"], emergencyMobile: "+639170000000", landlineNotApplicable: true, cancer: null });
    expect(a).toMatchObject({ status: "in_progress", version: 2, updatedBy: "Dr. Test" });
  });
});

describe("saveAssessment", () => {
  it("refuses to complete an unfinished assessment but saves it as a draft", async () => {
    await expect(saveAssessment(dentist, PATIENT_ID, { reasonForVisit: "Toothache" }, "complete", null)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(saveAssessment(dentist, PATIENT_ID, { reasonForVisit: "Toothache" }, "draft", null)).resolves.toEqual({ version: 1 });
    expect(mocks.repo.create).toHaveBeenCalledWith(CLINIC_A, PATIENT_ID, expect.objectContaining({ status: "in_progress", completedAt: null }), expect.anything());
  });

  it("completes, keeps a version, and writes the shared fields once", async () => {
    await saveAssessment(dentist, PATIENT_ID, complete, "complete", null);
    const data = mocks.repo.create.mock.calls[0][2];
    expect(data.status).toBe("completed");
    expect(data.answers).not.toHaveProperty("allergyDetails");
    expect(data.answers).not.toHaveProperty("emergencyName");
    expect(mocks.repo.addVersion).toHaveBeenCalledWith(ASSESSMENT_ID, 1, "completed", expect.objectContaining({ reasonForVisit: "Check-up" }), dentist.id, expect.anything());
    expect(mocks.repo.setReportedMedical).toHaveBeenCalledWith(PATIENT_ID, { medicalAlerts: null, medications: "Test medicine 5 mg" }, expect.anything());
    expect(mocks.replaceEmergencyContact).toHaveBeenCalledWith(
      CLINIC_A,
      PATIENT_ID,
      { fullName: "Test Contact", phone: "+639170000000", relationship: null, landline: null, landlineNa: true },
      expect.anything(),
    );
    const entry = mocks.audit.mock.calls[0][0];
    expect(entry).toMatchObject({ action: "patient.assessment.saved", metadata: { patientId: PATIENT_ID, status: "completed", version: 1 } });
    expect(JSON.stringify(entry)).not.toContain("Test medicine");
  });

  it("updates the next version and keeps the first completion date", async () => {
    const firstCompleted = new Date("2026-11-01T00:00:00Z");
    mocks.repo.current.mockResolvedValue({ id: ASSESSMENT_ID, version: 3, completedAt: firstCompleted });
    await expect(saveAssessment(dentist, PATIENT_ID, complete, "draft", 3)).resolves.toEqual({ version: 4 });
    expect(mocks.repo.update).toHaveBeenCalledWith(ASSESSMENT_ID, 3, expect.objectContaining({ status: "in_progress", completedAt: firstCompleted }), expect.anything());
  });

  it("refuses a save based on an older version", async () => {
    mocks.repo.current.mockResolvedValue({ id: ASSESSMENT_ID, version: 4, completedAt: null });
    await expect(saveAssessment(dentist, PATIENT_ID, complete, "draft", 3)).rejects.toMatchObject({ code: "CONFLICT" });
    mocks.repo.update.mockResolvedValue(0);
    await expect(saveAssessment(dentist, PATIENT_ID, complete, "draft", 4)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.repo.addVersion).not.toHaveBeenCalled();
  });
});
