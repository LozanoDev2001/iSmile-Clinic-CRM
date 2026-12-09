import "server-only";
import { providerWhere, UPCOMING_STATUSES } from "@backend/features/providers/providers.repository";
import { AUDIT_ACTIONS } from "@backend/lib/logging/audit";
import { prisma, type TransactionClient } from "@backend/lib/prisma";

const PLANNED = "planned";
const HISTORY_LIMIT = 10;
/** Plans holding services requested for a patient, as opposed to the "completed" plans checkout records. */
const REQUESTED_PLAN = "active";

const dentistSelect = { id: true, fullName: true, dentistProfile: { select: { designation: true, primarySpecialty: true } } } as const;

export interface NewTreatment {
  serviceId: string;
  dentistId: string | null;
  price: number;
}

export const careTeamRepository = {
  /** Active providers with the services they are assigned to. */
  eligibleDentists(clinicId: string) {
    return prisma.user.findMany({
      where: providerWhere(clinicId),
      select: { ...dentistSelect, dentistProfile: { select: { designation: true, primarySpecialty: true, services: { select: { serviceId: true } } } } },
      orderBy: { fullName: "asc" },
    });
  },

  /** Which of the given dentist–service pairs exist: an active provider assigned to that service. */
  assignedPairs(clinicId: string, dentistIds: string[], serviceIds: string[], tx: TransactionClient) {
    return tx.dentistService.findMany({
      where: { userId: { in: dentistIds }, serviceId: { in: serviceIds }, profile: { user: providerWhere(clinicId) } },
      select: { userId: true, serviceId: true },
    });
  },

  /** One requested-care plan per request; its items stay "planned" until done or cancelled. */
  async addTreatments(clinicId: string, patientId: string, items: NewTreatment[], assignedById: string, tx: TransactionClient) {
    const now = new Date();
    await tx.treatmentPlan.create({
      data: {
        clinicId,
        patientId,
        status: REQUESTED_PLAN,
        treatmentItems: {
          create: items.map((i) => ({
            serviceId: i.serviceId,
            quotedUnitPrice: i.price,
            status: PLANNED,
            dentistId: i.dentistId,
            assignedAt: i.dentistId ? now : null,
            assignedById: i.dentistId ? assignedById : null,
          })),
        },
      },
    });
  },

  /** Services already planned for the patient, so the same one is not requested twice. */
  plannedServiceIds(patientId: string, serviceIds: string[], tx: TransactionClient) {
    return tx.treatmentItem.findMany({ where: { plan: { patientId }, serviceId: { in: serviceIds }, status: PLANNED }, select: { serviceId: true } });
  },

  async careTeam(clinicId: string, patientId: string, from: Date) {
    const [patient, items, encounters, appointments, history] = await Promise.all([
      prisma.patient.findFirst({ where: { id: patientId, clinicId }, select: { primaryDentist: { select: dentistSelect } } }),
      prisma.treatmentItem.findMany({
        where: { plan: { patientId, clinicId }, OR: [{ status: PLANNED }, { dentistId: { not: null } }] },
        select: { id: true, status: true, assignedAt: true, dentist: { select: dentistSelect }, service: { select: { id: true, name: true } }, plan: { select: { createdAt: true } } },
        orderBy: { plan: { createdAt: "asc" } },
      }),
      prisma.encounter.findMany({
        where: { patientId, clinicId, dentistId: { not: null } },
        select: { occurredAt: true, dentist: { select: { id: true, fullName: true } }, treatmentItems: { select: { service: { select: { name: true } } } } },
        orderBy: { occurredAt: "desc" },
      }),
      prisma.appointment.groupBy({
        by: ["dentistId"],
        where: { clinicId, patientId, status: { in: UPCOMING_STATUSES }, startsAt: { gte: from } },
        _count: { _all: true },
      }),
      prisma.auditLog.findMany({
        where: { clinicId, entityType: "patient", entityId: patientId, action: AUDIT_ACTIONS.PATIENT_PRIMARY_DENTIST_CHANGED },
        select: { occurredAt: true, afterData: true },
        orderBy: { occurredAt: "desc" },
        take: HISTORY_LIMIT,
      }),
    ]);
    return patient && { primary: patient.primaryDentist, items, encounters, appointments, history };
  },

  findItem(clinicId: string, itemId: string, tx: TransactionClient) {
    return tx.treatmentItem.findFirst({
      where: { id: itemId, plan: { clinicId } },
      select: { id: true, status: true, dentistId: true, serviceId: true, service: { select: { name: true } }, plan: { select: { patientId: true } } },
    });
  },

  /** Changes the dentist only if it is still the one the screen showed; returns how many rows changed. */
  async assignItem(itemId: string, expectedDentistId: string | null, dentistId: string | null, assignedById: string, tx: TransactionClient) {
    const { count } = await tx.treatmentItem.updateMany({
      where: { id: itemId, status: PLANNED, dentistId: expectedDentistId },
      data: { dentistId, assignedAt: dentistId ? new Date() : null, assignedById: dentistId ? assignedById : null },
    });
    return count;
  },

  async cancelItem(itemId: string, tx: TransactionClient) {
    const { count } = await tx.treatmentItem.updateMany({ where: { id: itemId, status: PLANNED }, data: { status: "cancelled" } });
    return count;
  },

  /** Moves the primary dentist only if it is still the one the screen showed. */
  async setPrimary(clinicId: string, patientId: string, expectedId: string | null, dentistId: string | null, tx: TransactionClient) {
    const { count } = await tx.patient.updateMany({ where: { id: patientId, clinicId, primaryDentistId: expectedId }, data: { primaryDentistId: dentistId } });
    return count;
  },

  /** Upcoming visits with the old dentist that include the service; reported, never moved automatically. */
  upcomingWithService(clinicId: string, patientId: string, dentistId: string, serviceId: string, from: Date, tx: TransactionClient) {
    return tx.appointment.count({
      where: { clinicId, patientId, dentistId, status: { in: UPCOMING_STATUSES }, startsAt: { gte: from }, services: { some: { serviceId } } },
    });
  },

  /** Marks one planned item per performed service as done, preferring the one assigned to the visit's dentist. */
  async completePlanned(patientId: string, serviceIds: string[], dentistId: string | null, tx: TransactionClient) {
    if (!serviceIds.length) return;
    const planned = await tx.treatmentItem.findMany({
      where: { plan: { patientId }, serviceId: { in: serviceIds }, status: PLANNED },
      select: { id: true, serviceId: true, dentistId: true },
      orderBy: { plan: { createdAt: "asc" } },
    });
    const ids = [...new Set(serviceIds)].flatMap((serviceId) => {
      const matches = planned.filter((p) => p.serviceId === serviceId);
      const pick = matches.find((p) => p.dentistId === dentistId) ?? matches.find((p) => !p.dentistId) ?? matches[0];
      return pick ? [pick.id] : [];
    });
    if (ids.length) await tx.treatmentItem.updateMany({ where: { id: { in: ids } }, data: { status: "done" } });
  },
};
