import "server-only";
import { assertPermission, recordScope, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { CIVIL_STATUSES, SEXES, patientIdSchema } from "@backend/features/patients/patient.schema";
import { leadIdSchema } from "@backend/features/leads/lead.schema";
import { fromDateString, patientsRepository, replaceEmergencyContact, toDateString } from "@backend/features/patients/patients.repository";
import { assessmentRepository } from "./assessment.repository";
import {
  ASSESSMENT_STATUSES,
  SAVE_MODES,
  asAssessmentForm,
  formForBirthDate,
  assessmentInputSchema,
  emptyAssessment,
  missingForCompletion,
  parseStoredAnswers,
  toInternationalPhone,
  type AssessmentForm,
  type AssessmentStatus,
  type AssessmentValues,
  type SaveMode,
} from "./assessment.schema";
import type { AssessmentDetail, LeadAssessmentDetail, ReportedHealth } from "./assessment.types";

const STALE = "Someone else saved this assessment while you were editing. Close it and open it again to see their changes.";

const asStatus = (value: string): AssessmentStatus => ASSESSMENT_STATUSES.find((s) => s === value) ?? "in_progress";

async function scopedPatient(user: AuthUser, rawPatientId: unknown) {
  const patientId = patientIdSchema.parse(rawPatientId);
  const patient = await patientsRepository.findById(recordScope(user), patientId, { includeMedical: false });
  if (!patient) throw Errors.notFound("patient");
  return patient;
}

/** The answers the profile's clinical card reflects. Callers check medical access first. */
export function reportedHealthFrom(json: unknown): ReportedHealth {
  const a = parseStoredAnswers(json);
  return { hasAllergies: a.hasAllergies ?? null, takingMedication: a.takingMedication ?? null, conditions: a.conditions ?? null, conditionsOther: a.conditionsOther ?? null };
}

export async function getAssessment(user: AuthUser, rawPatientId: unknown): Promise<AssessmentDetail> {
  assertPermission(user, "patients.medical.read");
  const patient = await scopedPatient(user, rawPatientId);
  const row = await assessmentRepository.findForPatient(patient.id);
  if (!row) throw Errors.notFound("patient");
  const guardian = row.patientGuardians[0];
  const a = row.assessment;
  const values: AssessmentValues = {
    ...emptyAssessment(),
    ...parseStoredAnswers(a?.answers),
    dob: toDateString(row.dob),
    sex: SEXES.find((s) => s === row.sex) ?? null,
    civilStatus: CIVIL_STATUSES.find((s) => s === row.civilStatus) ?? null,
    occupation: row.occupation,
    address: row.contact.address,
    emergencyName: guardian?.guardianContact.fullName ?? null,
    emergencyMobile: toInternationalPhone(guardian?.guardianContact.phone ?? null),
    emergencyLandline: guardian?.landline ?? null,
    landlineNotApplicable: guardian?.landlineNa ?? false,
    allergyDetails: row.medicalAlerts,
    medicationDetails: row.medications,
  };
  return {
    // A saved assessment keeps its form; a new one follows the patient's age.
    form: asAssessmentForm(a?.form) ?? (a ? "adult" : formForBirthDate(values.dob)),
    status: a ? asStatus(a.status) : "not_started",
    values,
    version: a?.version ?? null,
    createdAt: a?.createdAt ?? null,
    createdBy: a?.createdBy?.fullName ?? null,
    updatedAt: a?.updatedAt ?? null,
    updatedBy: a?.updatedBy?.fullName ?? null,
    completedAt: a?.completedAt ?? null,
    history: a?.versions.map((v) => ({ version: v.version, status: asStatus(v.status), savedAt: v.savedAt, savedBy: v.savedBy?.fullName ?? null })) ?? [],
  };
}

/** Saves the assessment as a draft, or as completed once every required question is answered. Each save is kept as a version. */
export async function saveAssessment(
  user: AuthUser,
  rawPatientId: unknown,
  input: unknown,
  rawMode: unknown,
  expectedVersion: number | null,
  rawForm: unknown,
): Promise<{ version: number }> {
  assertPermission(user, "patients.medical.update");
  const patient = await scopedPatient(user, rawPatientId);
  const mode: SaveMode = SAVE_MODES.find((m) => m === rawMode) ?? "draft";
  const values = assessmentInputSchema.parse(input);
  const status: AssessmentStatus = mode === "complete" ? "completed" : "in_progress";

  return prisma.$transaction(async (tx) => {
    const current = await assessmentRepository.current(patient.id, tx);
    if ((current?.version ?? null) !== expectedVersion) throw Errors.conflict(STALE);
    // Once saved, an assessment keeps the form it was started on.
    const form = current ? (asAssessmentForm(current.form) ?? "adult") : asAssessmentForm(rawForm);
    if (!form) throw Errors.validation({ form: ["Choose the adult or child form."] }, "Choose the adult or child form first.");
    if (mode === "complete") {
      const missing = missingForCompletion(values, form);
      if (Object.keys(missing).length) throw Errors.validation(missing, "Answer the required questions to complete the assessment, or save it as a draft.");
    }
    const { id, version } = await storeAssessment(user.clinicId, patient.id, form, values, status, user.id, current, tx);
    // Identifiers and status only: answers stay out of the audit log.
    await audit({ action: AUDIT_ACTIONS.ASSESSMENT_SAVED, resourceType: "patient_assessment", resourceId: id, actorId: user.id, clinicId: user.clinicId, metadata: { patientId: patient.id, status, version } }, tx);
    return { version };
  });
}

type CurrentAssessment = Awaited<ReturnType<typeof assessmentRepository.current>>;

/** Writes the answers as a new version and updates the profile fields they share. Callers check the version first. */
async function storeAssessment(
  clinicId: string,
  patientId: string,
  form: AssessmentForm,
  values: AssessmentValues,
  status: AssessmentStatus,
  userId: string | null,
  current: CurrentAssessment,
  tx: TransactionClient,
) {
  const { dob, sex, civilStatus, occupation, address, emergencyName, emergencyMobile, emergencyLandline, landlineNotApplicable, allergyDetails, medicationDetails, ...answers } = values;
  // The first completion date stays, even if the assessment is later reopened as a draft.
  const data = { status, answers, userId, completedAt: current?.completedAt ?? (status === "completed" ? new Date() : null) };
  let saved: { id: string; version: number };
  if (current) {
    if (!(await assessmentRepository.update(current.id, current.version, data, tx))) throw Errors.conflict(STALE);
    saved = { id: current.id, version: current.version + 1 };
  } else {
    saved = await assessmentRepository.create(clinicId, patientId, form, data, tx);
  }
  await assessmentRepository.addVersion(saved.id, saved.version, status, values, userId, tx);
  // The child form doesn't ask for marital status or occupation, so it leaves the profile's alone.
  const adultOnly = form === "adult" ? { civilStatus, occupation } : {};
  await assessmentRepository.setProfileFields(patientId, { dob: fromDateString(dob), sex, address, ...adultOnly, medicalAlerts: allergyDetails, medications: medicationDetails }, tx);
  await replaceEmergencyContact(
    clinicId,
    patientId,
    emergencyName ? { fullName: emergencyName, phone: emergencyMobile, landline: emergencyLandline, landlineNa: landlineNotApplicable } : null,
    tx,
  );
  return saved;
}

/** Makes the assessment sent with a website booking the patient's Initial Assessment, unless the patient already has one. */
export async function adoptLeadAssessment(user: AuthUser, leadId: string, patientId: string, tx: TransactionClient): Promise<void> {
  const submitted = await assessmentRepository.findForLead(user.clinicId, leadId, tx);
  if (!submitted || (await assessmentRepository.current(patientId, tx))) return;
  const values = assessmentInputSchema.parse(submitted.answers);
  const form = asAssessmentForm(submitted.form) ?? "adult";
  const status: AssessmentStatus = Object.keys(missingForCompletion(values, form)).length ? "in_progress" : "completed";
  // Saved without a staff author: the patient filled it in.
  const { id, version } = await storeAssessment(user.clinicId, patientId, form, values, status, null, null, tx);
  await audit({ action: AUDIT_ACTIONS.ASSESSMENT_SAVED, resourceType: "patient_assessment", resourceId: id, actorId: user.id, clinicId: user.clinicId, metadata: { patientId, status, version, fromLead: leadId } }, tx);
}

/** The assessment a lead sent from the website, for staff who may read medical details; null when none was sent. */
export async function getLeadAssessment(user: AuthUser, rawLeadId: unknown): Promise<LeadAssessmentDetail | null> {
  assertPermission(user, "leads.read");
  assertPermission(user, "patients.medical.read");
  const row = await assessmentRepository.findForLead(user.clinicId, leadIdSchema.parse(rawLeadId));
  if (!row) return null;
  return { form: asAssessmentForm(row.form) ?? "adult", values: assessmentInputSchema.parse(row.answers), submittedAt: row.submittedAt };
}
