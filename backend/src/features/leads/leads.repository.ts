import "server-only";
import type { Prisma } from "@backend/generated/prisma/client";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { contactCityData } from "@backend/features/locations/localities";
import type { LeadCard, LeadStage, LeadStatus } from "./leads.types";
import { BILLING_ENABLED } from "@backend/config/features";

type ClosedStatus = Exclude<LeadStatus, "open">;
type DateRange = { from: Date; to: Date };

const ACTIVITY_LIMIT = 50;
const CLOSED_LIMIT = 1000;

const closedWhere = (clinicId: string, status: ClosedStatus, range?: DateRange) => ({ clinicId, status, closedAt: range && { gte: range.from, lt: range.to } });

const cardSelect = {
  id: true,
  stage: true,
  status: true,
  hot: true,
  message: true,
  nextActionAt: true,
  attempts: true,
  createdAt: true,
  closedAt: true,
  closedReason: true,
  wonValue: true,
  contact: { select: { fullName: true, phone: true } },
  source: { select: { id: true, name: true } },
  interestedService: { select: { id: true, name: true } },
  services: { select: { service: { select: { id: true, name: true, active: true, price: true } } }, orderBy: { position: "asc" } },
  assignedTo: { select: { id: true, fullName: true } },
} satisfies Prisma.LeadSelect;

type CardRow = Prisma.LeadGetPayload<{ select: typeof cardSelect }>;

export function toCard(row: CardRow): LeadCard {
  return {
    id: row.id,
    name: row.contact.fullName,
    phone: row.contact.phone,
    stage: row.stage as LeadStage,
    status: row.status as LeadStatus,
    hot: row.hot,
    message: row.message,
    source: row.source,
    interest: row.interestedService,
    // Mapped field by field: prices stay on the server (Decimal is not sent to the browser).
    interests: row.services.map((s) => ({ id: s.service.id, name: s.service.name, active: s.service.active })),
    assignee: row.assignedTo && { id: row.assignedTo.id, name: row.assignedTo.fullName },
    nextActionAt: row.nextActionAt,
    attempts: row.attempts,
    createdAt: row.createdAt,
    closedAt: row.closedAt,
    closedReason: row.closedReason,
    // Deal value comes from prices, so it is not sent while billing is off.
    wonValue: BILLING_ENABLED ? (row.wonValue?.toNumber() ?? null) : null,
  };
}

const detailSelect = {
  ...cardSelect,
  contactId: true,
  contact: { select: { fullName: true, phone: true, email: true, preferredChannel: true } },
  convertedPatient: { select: { id: true, patientNo: true } },
  appointment: { select: { id: true, startsAt: true, status: true } },
  assessment: { select: { submittedAt: true } },
  leadActivities: {
    orderBy: { occurredAt: "desc" },
    take: ACTIVITY_LIMIT,
    select: { id: true, activityType: true, content: true, occurredAt: true, actor: { select: { fullName: true } } },
  },
} satisfies Prisma.LeadSelect;

export type LeadDetailRow = NonNullable<Awaited<ReturnType<typeof leadsRepository.findDetail>>>;

function searchWhere(search: string | undefined): Prisma.LeadWhereInput {
  if (!search) return {};
  return { OR: [{ contact: { fullName: { contains: search } } }, { contact: { phone: { contains: search } } }, { services: { some: { service: { name: { contains: search } } } } }] };
}

export const leadsRepository = {
  async openLeads(clinicId: string, search?: string) {
    const rows = await prisma.lead.findMany({
      where: { clinicId, status: "open", ...searchWhere(search) },
      select: cardSelect,
      orderBy: [{ hot: "desc" }, { createdAt: "desc" }],
    });
    return rows.map(toCard);
  },

  closedCount(clinicId: string, status: ClosedStatus, range?: DateRange) {
    return prisma.lead.count({ where: closedWhere(clinicId, status, range) });
  },

  async closedLeads(clinicId: string, status: ClosedStatus, range?: DateRange) {
    const rows = await prisma.lead.findMany({
      where: closedWhere(clinicId, status, range),
      select: cardSelect,
      orderBy: { closedAt: "desc" },
      take: CLOSED_LIMIT,
    });
    return rows.map(toCard);
  },

  statusCounts(clinicId: string) {
    return prisma.lead.groupBy({ by: ["status"], where: { clinicId }, _count: true });
  },

  wonSince(clinicId: string, from: Date) {
    return prisma.lead.aggregate({ where: { clinicId, status: "won", closedAt: { gte: from } }, _count: true, _sum: { wonValue: true } });
  },

  findDetail(clinicId: string, id: string, tx: TransactionClient = prisma) {
    return tx.lead.findFirst({ where: { id, clinicId }, select: detailSelect });
  },

  sources(clinicId: string) {
    return prisma.leadSource.findMany({ where: { clinicId }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  },

  /** A lead source by name, created the first time it is needed. */
  ensureSource(clinicId: string, name: string, tx: TransactionClient) {
    return tx.leadSource.upsert({ where: { clinicId_name: { clinicId, name } }, create: { clinicId, name }, update: {}, select: { id: true } });
  },

  sourceExists(clinicId: string, id: string, tx: TransactionClient) {
    return tx.leadSource.count({ where: { id, clinicId } });
  },

  /** A contact in the clinic with this phone number (digits compared), for duplicate detection. */
  async contactByPhone(clinicId: string, digits: string, tx: TransactionClient) {
    const candidates = await tx.contact.findMany({
      where: { clinicId, phone: { contains: digits.slice(-7) } },
      select: { id: true, fullName: true, phone: true, patient: { select: { id: true, patientNo: true } }, leads: { where: { status: "open" }, select: { id: true }, take: 1 } },
    });
    return candidates.find((c) => (c.phone ?? "").replace(/\D/g, "").endsWith(digits.slice(-10))) ?? null;
  },

  /** A patient's contact whose name matches and whose email or phone (last 10 digits) matches the lookup. */
  async patientContactByLookup(clinicId: string, fullName: string, lookup: { email: string } | { digits: string }, tx: TransactionClient = prisma) {
    const byEmail = "email" in lookup;
    const candidates = await tx.contact.findMany({
      where: { clinicId, patient: { isNot: null }, ...(byEmail ? { email: lookup.email } : { phone: { contains: lookup.digits.slice(-7) } }) },
      select: { id: true, fullName: true, phone: true, patient: { select: { id: true, patientNo: true } }, leads: { where: { status: "open" }, select: { id: true }, take: 1 } },
    });
    const sameName = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase() === fullName.trim().replace(/\s+/g, " ").toLowerCase();
    return candidates.find((c) => sameName(c.fullName) && (byEmail || (c.phone ?? "").replace(/\D/g, "").endsWith(lookup.digits.slice(-10)))) ?? null;
  },

  createContact(clinicId: string, data: { fullName: string; phone: string | null; email: string | null; preferredChannel: string | null; city?: string | null }, tx: TransactionClient) {
    const { city, ...contact } = data;
    return tx.contact.create({ data: { clinicId, contactType: "lead", ...contact, ...contactCityData(city) }, select: { id: true } });
  },

  setContactCity(contactId: string, city: string, tx: TransactionClient) {
    return tx.contact.update({ where: { id: contactId }, data: contactCityData(city), select: { id: true } });
  },

  create(
    data: { clinicId: string; contactId: string; sourceId: string | null; interestedServiceIds: string[]; message: string | null; hot: boolean; assignedToId: string | null; stage: LeadStage; nextActionAt: Date | null },
    tx: TransactionClient,
  ) {
    const { interestedServiceIds, ...rest } = data;
    return tx.lead.create({
      data: { ...rest, interestedServiceId: interestedServiceIds[0] ?? null, services: { create: interestedServiceIds.map((serviceId, position) => ({ serviceId, position })) } },
      select: { id: true },
    });
  },

  /** Replaces the lead's treatments in order; interested_service_id follows the first. */
  async setServices(leadId: string, serviceIds: string[], tx: TransactionClient) {
    await tx.leadService.deleteMany({ where: { leadId } });
    if (serviceIds.length) await tx.leadService.createMany({ data: serviceIds.map((serviceId, position) => ({ leadId, serviceId, position })) });
    await tx.lead.update({ where: { id: leadId }, data: { interestedServiceId: serviceIds[0] ?? null }, select: { id: true } });
  },

  update(id: string, data: Prisma.LeadUncheckedUpdateInput, tx: TransactionClient) {
    return tx.lead.update({ where: { id }, data, select: { id: true } });
  },

  addActivity(data: { leadId: string; actorId: string | null; activityType: string; content: string | null }, tx: TransactionClient) {
    return tx.leadActivity.create({ data });
  },

  /** Turns the lead's contact into a patient (keeping the same contact), numbered like other patients. */
  createPatientFromContact(data: { clinicId: string; contactId: string; patientNo: string; primaryDentistId: string | null }, tx: TransactionClient) {
    return tx.patient.create({ data, select: { id: true } });
  },

  markContactAsPatient(contactId: string, tx: TransactionClient) {
    return tx.contact.update({ where: { id: contactId }, data: { contactType: "patient" } });
  },
};
