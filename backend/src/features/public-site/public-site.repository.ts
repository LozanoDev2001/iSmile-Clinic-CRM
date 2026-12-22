import "server-only";
import { providerWhere } from "@backend/features/providers/providers.repository";
import { prisma } from "@backend/lib/prisma";

export const publicSiteRepository = {
  /** Active dental services; price and tax columns are deliberately not selected. */
  services(clinicId: string) {
    return prisma.service.findMany({
      where: { clinicId, active: true, kind: "service" },
      select: { id: true, code: true, name: true, kind: true, description: true, durationMinutes: true, categoryKey: true },
      orderBy: { name: "asc" },
    });
  },

  /** Active dentists with a clinical profile, and the active services each performs. */
  dentists(clinicId: string) {
    return prisma.user.findMany({
      where: providerWhere(clinicId),
      select: {
        id: true,
        fullName: true,
        photo: true,
        dentistProfile: {
          select: {
            designation: true,
            primarySpecialty: true,
            qualifications: true,
            position: true,
            credentials: true,
            affiliations: true,
            services: { where: { service: { active: true, kind: "service" } }, select: { service: { select: { id: true, categoryKey: true } } } },
          },
        },
      },
      orderBy: { fullName: "asc" },
    });
  },
};
