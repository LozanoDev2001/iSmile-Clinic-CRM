import "server-only";
import type { Prisma } from "@backend/generated/prisma/client";
import { prisma } from "@backend/lib/prisma";

const NAME_MATCH_LIMIT = 200;

const rowSelect = {
  id: true,
  action: true,
  actorId: true,
  actorRole: true,
  entityType: true,
  entityId: true,
  afterData: true,
  occurredAt: true,
} as const satisfies Prisma.AuditLogSelect;

export type ActivityRow = Prisma.AuditLogGetPayload<{ select: typeof rowSelect }>;

export const activityRepository = {
  /** One page and the total; the clinic and time indexes serve both. */
  async page(where: Prisma.AuditLogWhereInput, order: Prisma.SortOrder, skip: number, take: number) {
    const [rows, total] = await Promise.all([
      prisma.auditLog.findMany({ where, select: rowSelect, orderBy: [{ occurredAt: order }, { id: order }], skip, take }),
      prisma.auditLog.count({ where }),
    ]);
    return { rows, total };
  },

  byId(clinicId: string, id: bigint) {
    return prisma.auditLog.findFirst({ where: { id, clinicId }, select: { ...rowSelect, beforeData: true, ip: true } });
  },

  count(where: Prisma.AuditLogWhereInput) {
    return prisma.auditLog.count({ where });
  },

  people(clinicId: string, ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return prisma.user.findMany({
      where: { clinicId, id: { in: ids } },
      select: { id: true, fullName: true, photo: true, status: true, userRoles: { select: { role: { select: { code: true } } }, take: 1 } },
    });
  },

  /** Everyone who has an account in the clinic, active or not, for the User filter. */
  clinicUsers(clinicId: string) {
    return prisma.user.findMany({ where: { clinicId }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } });
  },

  async userIdsByName(clinicId: string, q: string) {
    const rows = await prisma.user.findMany({ where: { clinicId, fullName: { contains: q } }, select: { id: true }, take: NAME_MATCH_LIMIT });
    return rows.map((r) => r.id);
  },

  /** Contacts named like `q`, with their leads and patient record, so a search finds activity on any of them. */
  async recordIdsByName(clinicId: string, q: string) {
    const rows = await prisma.contact.findMany({
      where: { clinicId, fullName: { contains: q } },
      select: { id: true, patient: { select: { id: true } }, leads: { select: { id: true } } },
      take: NAME_MATCH_LIMIT,
    });
    return rows.flatMap((c) => [c.id, ...(c.patient ? [c.patient.id] : []), ...c.leads.map((l) => l.id)]);
  },

  leads(clinicId: string, ids: string[]) {
    return ids.length ? prisma.lead.findMany({ where: { clinicId, id: { in: ids } }, select: { id: true, contact: { select: { fullName: true } } } }) : Promise.resolve([]);
  },

  contacts(clinicId: string, ids: string[]) {
    return ids.length ? prisma.contact.findMany({ where: { clinicId, id: { in: ids } }, select: { id: true, fullName: true } }) : Promise.resolve([]);
  },

  patients(clinicId: string, ids: string[]) {
    return ids.length
      ? prisma.patient.findMany({ where: { clinicId, id: { in: ids } }, select: { id: true, patientNo: true, contact: { select: { fullName: true } } } })
      : Promise.resolve([]);
  },

  appointments(clinicId: string, ids: string[]) {
    return ids.length
      ? prisma.appointment.findMany({ where: { clinicId, id: { in: ids } }, select: { id: true, patient: { select: { contact: { select: { fullName: true } } } } } })
      : Promise.resolve([]);
  },

  invoices(clinicId: string, ids: string[]) {
    return ids.length ? prisma.invoice.findMany({ where: { clinicId, id: { in: ids } }, select: { id: true, number: true } }) : Promise.resolve([]);
  },
};
