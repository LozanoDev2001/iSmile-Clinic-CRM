import { beforeEach, describe, expect, it, vi } from "vitest";
import { CLINIC_A, makeUser } from "../helpers/fixtures";
import { assessmentInputSchema, missingForCompletion, toInternationalPhone, type AssessmentInput } from "@backend/features/assessments/assessment.schema";

const mocks = vi.hoisted(() => ({
  repo: { findForPatient: vi.fn(), current: vi.fn(), create: vi.fn(), update: vi.fn(), addVersion: vi.fn(), setProfileFields: vi.fn() },
  patients: { findById: vi.fn() },
  replaceEmergencyContact: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@backend/features/assessments/assessment.repository", () => ({ assessmentRepository: mocks.repo }));
vi.mock("@backend/features/patients/patients.repository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/features/patients/patients.repository")>()),
  patientsRepository: mocks.patients,
  replaceEmergencyContact: mocks.replaceEmergencyContact,
}));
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
  dob: "1990-05-01",
  sex: "female",
  civilStatus: "single",
  occupation: "Test occupation",
  address: "Test address",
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
    expect(missingForCompletion(assessmentInputSchema.parse(complete), "adult")).toEqual({});
    const missing = missingForCompletion(assessmentInputSchema.parse({ ...complete, landlineNotApplicable: false, hasAllergies: true, habits: null }), "adult");
    expect(Object.keys(missing).sort()).toEqual(["allergyDetails", "emergencyLandline", "habits"]);
    // Excess bleeding is optional on the clinic's form.
    expect(missingForCompletion(assessmentInputSchema.parse({ ...complete, excessiveBleeding: null }), "adult")).toEqual({});
  });
});

describe("child form", () => {
  const child: AssessmentInput = {
    dob: "2015-03-02",
    sex: "male",
    address: "Test address",
    gradeLevel: "Grade 5",
    school: "Test school",
    parentName: "Test Parent",
    parentProfession: "Engineer",
    financiallyResponsible: "Test Parent",
    emergencyName: "Test Parent (mother)",
    emergencyMobile: "+63 917 000 0000",
    landlineNotApplicable: true,
    physician: "Dr. Test, 0917 000 0000",
    takingMedication: false,
    hasAllergies: false,
    earlyIllness: false,
    childConditions: ["none"],
    headaches: false,
    immunized: true,
    childHistory: ["asthma"],
    pregnancyProblems: false,
    unpleasantExperience: false,
    learningProblems: false,
    reasonForVisit: "Check-up",
    firstDentalVisit: true,
    oralTrauma: false,
    toothache: false,
    breastFed: true,
    bottleAtSleep: false,
    sweets: true,
    brushingTimes: ["rising", "bedtime"],
    fluorideSources: ["toothpaste"],
    flossTongue: false,
    childHabits: ["none"],
    cavities: false,
    localAnesthesia: false,
    teethConcern: "No",
  };

  it("completes on the child questions, without the adult ones", () => {
    expect(missingForCompletion(assessmentInputSchema.parse(child), "child")).toEqual({});
    expect(Object.keys(missingForCompletion(assessmentInputSchema.parse(child), "adult"))).toContain("civilStatus");
    const missing = missingForCompletion(assessmentInputSchema.parse({ ...child, school: null, brushingTimes: ["other"] }), "child");
    expect(Object.keys(missing).sort()).toEqual(["brushingOther", "school"]);
  });

  it("leaves marital status and occupation on the profile untouched", async () => {
    await saveAssessment(dentist, PATIENT_ID, child, "complete", null, "child");
    expect(mocks.repo.create).toHaveBeenCalledWith(CLINIC_A, PATIENT_ID, "child", expect.objectContaining({ status: "completed" }), expect.anything());
    expect(mocks.repo.setProfileFields.mock.calls[0][1]).not.toHaveProperty("civilStatus");
    expect(mocks.repo.setProfileFields.mock.calls[0][1]).not.toHaveProperty("occupation");
  });

  it("keeps a saved assessment on its form and needs a choice for a new one", async () => {
    mocks.repo.current.mockResolvedValue({ id: ASSESSMENT_ID, form: "child", version: 1, completedAt: null });
    await expect(saveAssessment(dentist, PATIENT_ID, child, "complete", 1, "adult")).resolves.toEqual({ version: 2 });
    mocks.repo.current.mockResolvedValue(null);
    await expect(saveAssessment(dentist, PATIENT_ID, child, "draft", null, null)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("assessment access", () => {
  it("keeps the front desk out", async () => {
    await expect(getAssessment(frontDesk, PATIENT_ID)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("lets the dental assistant read but not save", async () => {
    mocks.repo.findForPatient.mockResolvedValue({ dob: null, sex: null, civilStatus: null, occupation: null, contact: { address: null }, medicalAlerts: null, medications: null, patientGuardians: [], assessment: null });
    await expect(getAssessment(assistant, PATIENT_ID)).resolves.toMatchObject({ status: "not_started", version: null });
    await expect(saveAssessment(assistant, PATIENT_ID, complete, "complete", null, "adult")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("hides patients outside a dentist's own list", async () => {
    mocks.patients.findById.mockResolvedValue(null);
    await expect(saveAssessment(dentist, PATIENT_ID, complete, "draft", null, "adult")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mocks.patients.findById).toHaveBeenCalledWith({ clinicId: CLINIC_A, assigneeId: dentist.id }, PATIENT_ID, { includeMedical: false });
  });
});

describe("getAssessment", () => {
  it("merges saved answers with the profile's shared fields", async () => {
    mocks.repo.findForPatient.mockResolvedValue({
      dob: new Date("1990-05-01T00:00:00Z"),
      sex: "female",
      civilStatus: "married",
      occupation: "Teacher",
      contact: { address: "Taguig" },
      medicalAlerts: "Penicillin",
      medications: null,
      patientGuardians: [{ landline: null, landlineNa: true, guardianContact: { fullName: "Test Contact", phone: "0917 000 0000" } }],
      assessment: { status: "in_progress", answers: { hasAllergies: true, symptoms: ["bad_breath"] }, version: 2, createdAt: new Date(), updatedAt: new Date(), completedAt: null, createdBy: null, updatedBy: { fullName: "Dr. Test" }, versions: [] },
    });
    const a = await getAssessment(dentist, PATIENT_ID);
    expect(a.values).toMatchObject({ hasAllergies: true, allergyDetails: "Penicillin", symptoms: ["bad_breath"], emergencyMobile: "+639170000000", landlineNotApplicable: true, cancer: null, dob: "1990-05-01", sex: "female", civilStatus: "married", occupation: "Teacher", address: "Taguig" });
    expect(a).toMatchObject({ status: "in_progress", version: 2, updatedBy: "Dr. Test" });
  });
});

describe("saveAssessment", () => {
  it("refuses to complete an unfinished assessment but saves it as a draft", async () => {
    await expect(saveAssessment(dentist, PATIENT_ID, { reasonForVisit: "Toothache" }, "complete", null, "adult")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(saveAssessment(dentist, PATIENT_ID, { reasonForVisit: "Toothache" }, "draft", null, "adult")).resolves.toEqual({ version: 1 });
    expect(mocks.repo.create).toHaveBeenCalledWith(CLINIC_A, PATIENT_ID, "adult", expect.objectContaining({ status: "in_progress", completedAt: null }), expect.anything());
  });

  it("completes, keeps a version, and writes the shared fields once", async () => {
    await saveAssessment(dentist, PATIENT_ID, complete, "complete", null, "adult");
    const data = mocks.repo.create.mock.calls[0][3];
    expect(data.status).toBe("completed");
    expect(data.answers).not.toHaveProperty("allergyDetails");
    expect(data.answers).not.toHaveProperty("emergencyName");
    expect(data.answers).not.toHaveProperty("dob");
    expect(mocks.repo.addVersion).toHaveBeenCalledWith(ASSESSMENT_ID, 1, "completed", expect.objectContaining({ reasonForVisit: "Check-up" }), dentist.id, expect.anything());
    expect(mocks.repo.setProfileFields).toHaveBeenCalledWith(
      PATIENT_ID,
      { dob: new Date("1990-05-01T00:00:00Z"), sex: "female", civilStatus: "single", occupation: "Test occupation", address: "Test address", medicalAlerts: null, medications: "Test medicine 5 mg" },
      expect.anything(),
    );
    expect(mocks.replaceEmergencyContact).toHaveBeenCalledWith(
      CLINIC_A,
      PATIENT_ID,
      { fullName: "Test Contact", phone: "+639170000000", landline: null, landlineNa: true },
      expect.anything(),
    );
    const entry = mocks.audit.mock.calls[0][0];
    expect(entry).toMatchObject({ action: "patient.assessment.saved", metadata: { patientId: PATIENT_ID, status: "completed", version: 1 } });
    expect(JSON.stringify(entry)).not.toContain("Test medicine");
  });

  it("updates the next version and keeps the first completion date", async () => {
    const firstCompleted = new Date("2026-11-01T00:00:00Z");
    mocks.repo.current.mockResolvedValue({ id: ASSESSMENT_ID, version: 3, completedAt: firstCompleted });
    await expect(saveAssessment(dentist, PATIENT_ID, complete, "draft", 3, "adult")).resolves.toEqual({ version: 4 });
    expect(mocks.repo.update).toHaveBeenCalledWith(ASSESSMENT_ID, 3, expect.objectContaining({ status: "in_progress", completedAt: firstCompleted }), expect.anything());
  });

  it("refuses a save based on an older version", async () => {
    mocks.repo.current.mockResolvedValue({ id: ASSESSMENT_ID, version: 4, completedAt: null });
    await expect(saveAssessment(dentist, PATIENT_ID, complete, "draft", 3, "adult")).rejects.toMatchObject({ code: "CONFLICT" });
    mocks.repo.update.mockResolvedValue(0);
    await expect(saveAssessment(dentist, PATIENT_ID, complete, "draft", 4, "adult")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(mocks.repo.addVersion).not.toHaveBeenCalled();
  });
});
