import "server-only";
import { attendedBy } from "@backend/features/patients/patients.repository";
import { providerWhere, UPCOMING_STATUSES } from "@backend/features/providers/providers.repository";
import type { RecordScope } from "@backend/lib/authorization";
import { prisma } from "@backend/lib/prisma";

export const dentistsRepository = {
  /** Active dentists of the clinic; a scoped dentist only gets themselves. */
  list(scope: RecordScope) {
    return prisma.user.findMany({
      where: { ...providerWhere(scope.clinicId), ...(scope.assigneeId ? { id: scope.assigneeId } : {}) },
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
    });
  },

  /** Designation, specialty and the category of each assigned active dental service, for every listed dentist in one query. */
  clinicalSummaries(dentistIds: string[]) {
    if (!dentistIds.length) return Promise.resolve([]);
    return prisma.dentistProfile.findMany({
      where: { userId: { in: dentistIds } },
      select: {
        userId: true,
        designation: true,
        primarySpecialty: true,
        services: { where: { service: { active: true, kind: "service" } }, select: { service: { select: { categoryKey: true } } } },
      },
    });
  },

  /** Patients each dentist attends, as primary or treating dentist; one count per dentist, so keep the list short. */
  attendedCounts(clinicId: string, dentistIds: string[]) {
    return Promise.all(dentistIds.map(async (id) => ({ dentistId: id, count: await prisma.patient.count({ where: { AND: [{ clinicId }, attendedBy(id)] } }) })));
  },

  primaryCount(clinicId: string, dentistId: string) {
    return prisma.patient.count({ where: { clinicId, primaryDentistId: dentistId } });
  },

  /** The dentist's patients by name, with what they need from this dentist and when they see them. */
  attendedPatients(clinicId: string, dentistId: string, from: Date, take: number) {
    return prisma.patient.findMany({
      where: { AND: [{ clinicId }, attendedBy(dentistId)] },
      select: {
        id: true,
        patientNo: true,
        dob: true,
        sex: true,
        primaryDentistId: true,
        contact: { select: { fullName: true, phone: true } },
        treatmentPlans: {
          where: { treatmentItems: { some: { dentistId, status: "planned" } } },
          select: { treatmentItems: { where: { dentistId, status: "planned" }, select: { service: { select: { name: true } } } } },
        },
        leads: { orderBy: { convertedAt: "desc" }, take: 1, select: { services: { orderBy: { position: "asc" }, select: { service: { select: { name: true } } } } } },
        appointments: { where: { dentistId, startsAt: { gte: from }, status: { in: UPCOMING_STATUSES } }, orderBy: { startsAt: "asc" }, take: 1, select: { startsAt: true } },
        encounters: { where: { dentistId }, orderBy: { occurredAt: "desc" }, take: 1, select: { occurredAt: true } },
      },
      orderBy: { contact: { fullName: "asc" } },
      take,
    });
  },
};
