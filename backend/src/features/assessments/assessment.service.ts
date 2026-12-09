import "server-only";
import { assertPermission, recordScope, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { prisma } from "@backend/lib/prisma";
import { patientIdSchema } from "@backend/features/patients/patient.schema";
import { patientsRepository, replaceEmergencyContact } from "@backend/features/patients/patients.repository";
import { assessmentRepository } from "./assessment.repository";
import {
  ASSESSMENT_STATUSES,
  SAVE_MODES,
  assessmentInputSchema,
  emptyAssessment,
  missingForCompletion,
  parseStoredAnswers,
  toInternationalPhone,
  type AssessmentStatus,
  type AssessmentValues,
  type SaveMode,
} from "./assessment.schema";
import type { AssessmentDetail, ReportedHealth } from "./assessment.types";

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
    emergencyName: guardian?.guardianContact.fullName ?? null,
    emergencyRelationship: guardian?.relationship ?? null,
    emergencyMobile: toInternationalPhone(guardian?.guardianContact.phone ?? null),
    emergencyLandline: guardian?.landline ?? null,
    landlineNotApplicable: guardian?.landlineNa ?? false,
    allergyDetails: row.medicalAlerts,
    medicationDetails: row.medications,
  };
  return {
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
export async function saveAssessment(user: AuthUser, rawPatientId: unknown, input: unknown, rawMode: unknown, expectedVersion: number | null): Promise<{ version: number }> {
  assertPermission(user, "patients.medical.update");
  const patient = await scopedPatient(user, rawPatientId);
  const mode: SaveMode = SAVE_MODES.find((m) => m === rawMode) ?? "draft";
  const values = assessmentInputSchema.parse(input);
  if (mode === "complete") {
    const missing = missingForCompletion(values);
    if (Object.keys(missing).length) throw Errors.validation(missing, "Answer the required questions to complete the assessment, or save it as a draft.");
  }
  const status: AssessmentStatus = mode === "complete" ? "completed" : "in_progress";
  const { emergencyName, emergencyRelationship, emergencyMobile, emergencyLandline, landlineNotApplicable, allergyDetails, medicationDetails, ...answers } = values;

  return prisma.$transaction(async (tx) => {
    const current = await assessmentRepository.current(patient.id, tx);
    if ((current?.version ?? null) !== expectedVersion) throw Errors.conflict(STALE);
    // The first completion date stays, even if the assessment is later reopened as a draft.
    const data = { status, answers, userId: user.id, completedAt: current?.completedAt ?? (status === "completed" ? new Date() : null) };
    let saved: { id: string; version: number };
    if (current) {
      if (!(await assessmentRepository.update(current.id, current.version, data, tx))) throw Errors.conflict(STALE);
      saved = { id: current.id, version: current.version + 1 };
    } else {
      saved = await assessmentRepository.create(user.clinicId, patient.id, data, tx);
    }
    const { id, version } = saved;
    await assessmentRepository.addVersion(id, version, status, values, user.id, tx);
    await assessmentRepository.setReportedMedical(patient.id, { medicalAlerts: allergyDetails, medications: medicationDetails }, tx);
    await replaceEmergencyContact(
      user.clinicId,
      patient.id,
      emergencyName ? { fullName: emergencyName, phone: emergencyMobile, relationship: emergencyRelationship, landline: emergencyLandline, landlineNa: landlineNotApplicable } : null,
      tx,
    );
    // Identifiers and status only: answers stay out of the audit log.
    await audit({ action: AUDIT_ACTIONS.ASSESSMENT_SAVED, resourceType: "patient_assessment", resourceId: id, actorId: user.id, clinicId: user.clinicId, metadata: { patientId: patient.id, status, version } }, tx);
    return { version };
  });
}
