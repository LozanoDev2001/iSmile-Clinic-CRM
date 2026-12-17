import "server-only";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import type { Prisma } from "@backend/generated/prisma/client";
import type { AssessmentStatus } from "./assessment.schema";

const name = { select: { fullName: true } } as const;

interface ProfileData {
  dob: Date | null;
  sex: string | null;
  civilStatus?: string | null;
  occupation?: string | null;
  address: string | null;
  medicalAlerts: string | null;
  medications: string | null;
}

interface SaveData {
  status: AssessmentStatus;
  answers: Prisma.InputJsonObject;
  userId: string | null;
  completedAt: Date | null;
}

export const assessmentRepository = {
  /** The assessment with the profile fields it shares. Call only after a scoped lookup of the patient. */
  findForPatient(patientId: string) {
    return prisma.patient.findUnique({
      where: { id: patientId },
      select: {
        dob: true,
        sex: true,
        civilStatus: true,
        occupation: true,
        contact: { select: { address: true } },
        medicalAlerts: true,
        medications: true,
        patientGuardians: {
          where: { isPrimary: true },
          take: 1,
          select: { landline: true, landlineNa: true, guardianContact: { select: { fullName: true, phone: true } } },
        },
        assessment: {
          select: {
            form: true,
            status: true,
            answers: true,
            version: true,
            createdAt: true,
            updatedAt: true,
            completedAt: true,
            createdBy: name,
            updatedBy: name,
            versions: { orderBy: { version: "desc" }, select: { version: true, status: true, savedAt: true, savedBy: name } },
          },
        },
      },
    });
  },

  current(patientId: string, tx: TransactionClient) {
    return tx.patientAssessment.findUnique({ where: { patientId }, select: { id: true, form: true, version: true, completedAt: true } });
  },

  create(clinicId: string, patientId: string, form: string, data: SaveData, tx: TransactionClient) {
    const { userId, ...rest } = data;
    return tx.patientAssessment.create({ data: { clinicId, patientId, form, ...rest, version: 1, createdById: userId, updatedById: userId }, select: { id: true, version: true } });
  },

  /** Saves over the given version only; returns 0 when someone else saved first. */
  async update(id: string, expectedVersion: number, data: SaveData, tx: TransactionClient) {
    const { userId, ...rest } = data;
    const { count } = await tx.patientAssessment.updateMany({ where: { id, version: expectedVersion }, data: { ...rest, version: expectedVersion + 1, updatedById: userId } });
    return count;
  },

  addVersion(assessmentId: string, version: number, status: AssessmentStatus, snapshot: Prisma.InputJsonObject, savedById: string | null, tx: TransactionClient) {
    return tx.patientAssessmentVersion.create({ data: { assessmentId, version, status, snapshot, savedById } });
  },

  findForLead(clinicId: string, leadId: string, tx: TransactionClient = prisma) {
    return tx.leadAssessment.findFirst({ where: { leadId, clinicId }, select: { form: true, answers: true, submittedAt: true } });
  },

  /** A newer website submission replaces the one the lead already holds. */
  saveForLead(clinicId: string, leadId: string, form: string, answers: Prisma.InputJsonObject, tx: TransactionClient) {
    return tx.leadAssessment.upsert({ where: { leadId }, create: { clinicId, leadId, form, answers }, update: { form, answers, submittedAt: new Date() }, select: { id: true } });
  },

  /** Personal details, allergies and maintenance medicines live on the patient and contact, shared with the profile. */
  setProfileFields(patientId: string, data: ProfileData, tx: TransactionClient) {
    const { address, ...patient } = data;
    return tx.patient.update({ where: { id: patientId }, data: { ...patient, contact: { update: { address } } }, select: { id: true } });
  },
};
