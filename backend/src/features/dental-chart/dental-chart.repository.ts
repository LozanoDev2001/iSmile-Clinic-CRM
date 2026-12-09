import "server-only";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import type { Condition, FindingStatus } from "./dental-chart.schema";

const treatmentSelect = {
  id: true,
  toothCode: true,
  encounter: {
    select: { occurredAt: true, dentist: { select: { fullName: true } } },
  },
  service: { select: { name: true } },
} as const;

export const dentalChartRepository = {
  /** Open findings and charted plan items for every tooth of a patient. */
  chartSources(patientId: string) {
    return prisma.$transaction([
      prisma.toothFinding.findMany({
        where: { patientId, endedAt: null },
        select: { tooth: true, condition: true, status: true, surfaces: true },
      }),
      prisma.treatmentItem.findMany({
        where: { plan: { patientId }, toothCode: { not: null } },
        select: {
          toothCode: true,
          encounterId: true,
          service: { select: { name: true } },
        },
      }),
    ]);
  },

  toothRecords(clinicId: string, patientId: string, tooth: string) {
    return prisma.$transaction([
      prisma.toothFinding.findMany({
        where: { clinicId, patientId, tooth },
        orderBy: { recordedAt: "desc" },
        select: {
          id: true,
          condition: true,
          status: true,
          surfaces: true,
          diagnosis: true,
          notes: true,
          recordedAt: true,
          endedAt: true,
          endReason: true,
          recordedBy: { select: { fullName: true } },
          endedBy: { select: { fullName: true } },
        },
      }),
      prisma.treatmentItem.findMany({
        where: { plan: { patientId }, toothCode: tooth },
        select: treatmentSelect,
      }),
      prisma.clinicalFile.findMany({
        where: { clinicId, patientId, tooth },
        orderBy: { uploadedAt: "desc" },
        select: {
          id: true,
          filename: true,
          mimeType: true,
          uploadedAt: true,
          uploadedBy: { select: { fullName: true } },
        },
      }),
    ]);
  },

  create(
    data: {
      clinicId: string;
      patientId: string;
      tooth: string;
      condition: Condition;
      status: FindingStatus;
      surfaces: string | null;
      diagnosis: string | null;
      notes: string | null;
      recordedById: string;
    },
    tx: TransactionClient,
  ) {
    return tx.toothFinding.create({ data, select: { id: true } });
  },

  findOpen(clinicId: string, patientId: string, id: string, tx: TransactionClient) {
    return tx.toothFinding.findFirst({
      where: { id, clinicId, patientId, endedAt: null },
    });
  },

  /** Closes a finding once; returns 0 when someone else closed it first. */
  async end(id: string, endedById: string, endReason: string, tx: TransactionClient) {
    const { count } = await tx.toothFinding.updateMany({
      where: { id, endedAt: null },
      data: { endedAt: new Date(), endedById, endReason },
    });
    return count;
  },
};
