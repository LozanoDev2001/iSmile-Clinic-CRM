import "server-only";
import type { Prisma } from "@backend/generated/prisma/client";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { UPCOMING_STATUSES, providerWhere } from "@backend/features/providers/providers.repository";
import type { ServiceKind, TaxClass } from "./catalog.types";

const SERVICE_SELECT = {
  id: true,
  code: true,
  name: true,
  description: true,
  price: true,
  kind: true,
  taxClass: true,
  hmoCoverable: true,
  durationMinutes: true,
  categoryKey: true,
  bookable: true,
  active: true,
} as const satisfies Prisma.ServiceSelect;

export type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof SERVICE_SELECT }>;

interface ServiceData {
  name: string;
  price: number;
  kind: ServiceKind;
  hmoCoverable: boolean;
  durationMinutes: number | null;
  // The rest are left out by the default price-list restore, so a restore never changes them.
  categoryKey?: string | null;
  description?: string | null;
  taxClass?: TaxClass;
  bookable?: boolean;
  active?: boolean;
}


/** One category, or "uncategorized": no key, or a key no longer in the clinic's active list. */
export type TreatmentCategoryFilter = { key: string } | { uncategorizedBesides: string[] } | null;

function treatmentWhere(clinicId: string, category: TreatmentCategoryFilter): Prisma.ServiceWhereInput {
  const base = { clinicId, kind: "service", active: true };
  if (!category) return base;
  if ("key" in category) return { ...base, categoryKey: category.key };
  return { ...base, OR: [{ categoryKey: null }, { categoryKey: { notIn: category.uncategorizedBesides } }] };
}

export const catalogRepository = {
  listActive(clinicId: string) {
    return prisma.service.findMany({
      where: { clinicId, active: true },
      select: SERVICE_SELECT,
      orderBy: [{ kind: "desc" }, { name: "asc" }],
    });
  },

  /** Every item, inactive ones included, for the Services & Prices table. */
  listAll(clinicId: string) {
    return prisma.service.findMany({ where: { clinicId }, select: SERVICE_SELECT, orderBy: [{ active: "desc" }, { name: "asc" }] });
  },

  findById(clinicId: string, id: string, tx: TransactionClient = prisma) {
    return tx.service.findFirst({ where: { id, clinicId }, select: SERVICE_SELECT });
  },

  /** A dentist's own prices for some services, where set. */
  async priceOverrides(userId: string, serviceIds: string[], tx: TransactionClient = prisma): Promise<Map<string, number>> {
    if (!serviceIds.length) return new Map();
    const rows = await tx.dentistService.findMany({ where: { userId, serviceId: { in: serviceIds }, priceOverride: { not: null } }, select: { serviceId: true, priceOverride: true } });
    return new Map(rows.flatMap((r) => (r.priceOverride ? [[r.serviceId, r.priceOverride.toNumber()] as const] : [])));
  },

  /** Active, bookable dental services with their usual length, for booking appointments. */
  listBookable(clinicId: string) {
    return prisma.service.findMany({
      where: { clinicId, active: true, kind: "service", bookable: true },
      select: { id: true, name: true, durationMinutes: true, price: true, categoryKey: true },
      orderBy: { name: "asc" },
    });
  },

  findActive(clinicId: string, id: string, tx: TransactionClient = prisma) {
    return tx.service.findFirst({ where: { id, clinicId, active: true }, select: SERVICE_SELECT });
  },

  findActiveByIds(clinicId: string, ids: string[], tx: TransactionClient = prisma) {
    return tx.service.findMany({ where: { clinicId, active: true, id: { in: ids } }, select: SERVICE_SELECT });
  },

  /** Active dental services, by name, for assigning to dentists; medicines and products never are. */
  listAssignable(clinicId: string) {
    return prisma.service.findMany({ where: { clinicId, active: true, kind: "service" }, select: { id: true, name: true, categoryKey: true, active: true }, orderBy: { name: "asc" } });
  },

  /** A dentist's assigned services with their category, archived ones included so they can still be seen and removed. */
  assignableByIds(clinicId: string, ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return prisma.service.findMany({ where: { clinicId, id: { in: ids } }, select: { id: true, name: true, categoryKey: true, active: true }, orderBy: { name: "asc" } });
  },

  /** Names for the given ids, archived ones included, so a saved selection can show what it points at. */
  namesByIds(clinicId: string, ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return prisma.service.findMany({ where: { clinicId, id: { in: ids } }, select: { id: true, name: true, active: true }, orderBy: { name: "asc" } });
  },

  /** Case-insensitive under the default MySQL collation. */
  nameTaken(clinicId: string, name: string, excludeId: string | undefined, tx: TransactionClient) {
    return tx.service.count({ where: { clinicId, active: true, name, ...(excludeId ? { id: { not: excludeId } } : {}) } });
  },

  /** One page of bookable treatments whose name contains `q` (case-insensitive under the table collation), by name; uses service_catalog_picker_idx. */
  searchTreatments(clinicId: string, filter: { q: string; category: TreatmentCategoryFilter; skip: number; take: number }) {
    return prisma.service.findMany({
      where: { ...treatmentWhere(clinicId, filter.category), ...(filter.q ? { name: { contains: filter.q } } : {}) },
      select: { id: true, name: true, categoryKey: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: filter.skip,
      take: filter.take,
    });
  },

  /** Bookable treatments per category key, counted in the database. */
  categoryCounts(clinicId: string) {
    return prisma.service.groupBy({ by: ["categoryKey"], where: treatmentWhere(clinicId, null), _count: true });
  },

  create(clinicId: string, code: string, data: ServiceData, tx: TransactionClient) {
    return tx.service.create({ data: { clinicId, code, ...data }, select: SERVICE_SELECT });
  },

  update(id: string, data: ServiceData, tx: TransactionClient) {
    return tx.service.update({ where: { id }, data, select: SERVICE_SELECT });
  },

  /** Any row with this code, archived or not, so a restore can bring it back. */
  findByCode(clinicId: string, code: string, tx: TransactionClient) {
    return tx.service.findFirst({ where: { clinicId, code }, select: { id: true } });
  },

  /** Case-insensitive under the default MySQL collation. */
  findActiveByName(clinicId: string, name: string, tx: TransactionClient) {
    return tx.service.findFirst({ where: { clinicId, active: true, name }, select: { id: true } });
  },

  restore(id: string, data: ServiceData, tx: TransactionClient) {
    return tx.service.update({ where: { id }, data: { ...data, active: true }, select: { id: true } });
  },

  setActive(id: string, active: boolean, tx: TransactionClient) {
    return tx.service.update({ where: { id }, data: { active }, select: { id: true } });
  },

  /** Every item filed under a category, switched-off ones included. */
  idsInCategory(clinicId: string, categoryKey: string, tx: TransactionClient = prisma) {
    return tx.service.findMany({ where: { clinicId, categoryKey }, select: { id: true } });
  },

  /** Upcoming, not-cancelled visits using any of the services, through the visit's service list or its older single service. */
  upcomingBookings(clinicId: string, serviceIds: string[], now: Date) {
    if (!serviceIds.length) return Promise.resolve(0);
    return prisma.appointment.count({
      where: {
        clinicId,
        status: { in: UPCOMING_STATUSES },
        startsAt: { gte: now },
        OR: [{ serviceId: { in: serviceIds } }, { services: { some: { serviceId: { in: serviceIds } } } }],
      },
    });
  },

  /** Explicit dentist assignments, active providers only, for the dentist count beside each service. */
  assignedDentists(clinicId: string) {
    return prisma.dentistService.findMany({
      where: { service: { clinicId }, profile: { user: providerWhere(clinicId) } },
      select: { serviceId: true, profile: { select: { user: { select: { fullName: true } } } } },
      orderBy: { profile: { user: { fullName: "asc" } } },
    });
  },

  archive(id: string, tx: TransactionClient) {
    return tx.service.update({ where: { id }, data: { active: false }, select: { id: true } });
  },
};
