import "server-only";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import type { Prisma } from "@backend/generated/prisma/client";
import type { AssessmentStatus } from "./assessment.schema";

const name = { select: { fullName: true } } as const;

interface SaveData {
  status: AssessmentStatus;
  answers: Prisma.InputJsonObject;
  userId: string;
  completedAt: Date | null;
}

export const assessmentRepository = {
  /** The assessment with the profile fields it shares. Call only after a scoped lookup of the patient. */
  findForPatient(patientId: string) {
    return prisma.patient.findUnique({
      where: { id: patientId },
      select: {
        medicalAlerts: true,
        medications: true,
        patientGuardians: {
          where: { isPrimary: true },
          take: 1,
          select: { relationship: true, landline: true, landlineNa: true, guardianContact: { select: { fullName: true, phone: true } } },
        },
        assessment: {
          select: {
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
    return tx.patientAssessment.findUnique({ where: { patientId }, select: { id: true, version: true, completedAt: true } });
  },

  create(clinicId: string, patientId: string, data: SaveData, tx: TransactionClient) {
    const { userId, ...rest } = data;
    return tx.patientAssessment.create({ data: { clinicId, patientId, ...rest, version: 1, createdById: userId, updatedById: userId }, select: { id: true, version: true } });
  },

  /** Saves over the given version only; returns 0 when someone else saved first. */
  async update(id: string, expectedVersion: number, data: SaveData, tx: TransactionClient) {
    const { userId, ...rest } = data;
    const { count } = await tx.patientAssessment.updateMany({ where: { id, version: expectedVersion }, data: { ...rest, version: expectedVersion + 1, updatedById: userId } });
    return count;
  },

  addVersion(assessmentId: string, version: number, status: AssessmentStatus, snapshot: Prisma.InputJsonObject, savedById: string, tx: TransactionClient) {
    return tx.patientAssessmentVersion.create({ data: { assessmentId, version, status, snapshot, savedById } });
  },

  /** Allergies and maintenance medicines live on the patient, shared with the profile. */
  setReportedMedical(patientId: string, data: { medicalAlerts: string | null; medications: string | null }, tx: TransactionClient) {
    return tx.patient.update({ where: { id: patientId }, data, select: { id: true } });
  },
};
