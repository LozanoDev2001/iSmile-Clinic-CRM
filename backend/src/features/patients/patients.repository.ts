import "server-only";
import { providerWhere } from "@backend/features/providers/providers.repository";
import { BILLING_ENABLED } from "@backend/config/features";
import { Prisma } from "@backend/generated/prisma/client";
import type { RecordScope } from "@backend/lib/authorization";
import { consentTimestamp } from "@backend/lib/consent";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { contactCityData } from "@backend/features/locations/localities";
import type { ListPatientsQuery, PatientClinicalData, PatientFields, PatientFilter, PatientMedicalDetail, PatientSummary } from "./patients.types";

const KID_MAX_AGE = 12;
const SENIOR_MIN_AGE = 60;
const UPCOMING_LIMIT = 5;
const VISIT_LIMIT = 50;

/** Translates the user's RecordScope into a Prisma filter. Applied to EVERY query. */
/** Shared with notifications so a notice about a record is visible exactly when the record is. */
export function scopeWhere(scope: RecordScope): Prisma.PatientWhereInput {
  return { clinicId: scope.clinicId, ...(scope.assigneeId ? attendedBy(scope.assigneeId) : {}) };
}

/** The one rule for a dentist's patients: their primary patients, and anyone with a planned treatment assigned to them. */
export function attendedBy(dentistId: string): Prisma.PatientWhereInput {
  return { OR: [{ primaryDentistId: dentistId }, { treatmentPlans: { some: { treatmentItems: { some: { dentistId, status: "planned" } } } } }] };
}

const summarySelect = {
  id: true,
  clinicId: true,
  patientNo: true,
  dob: true,
  sex: true,
  primaryDentistId: true,
  status: true,
  createdAt: true,
  contact: { select: { fullName: true, phone: true, email: true, city: true } },
} satisfies Prisma.PatientSelect;

type SummaryRow = Prisma.PatientGetPayload<{ select: typeof summarySelect }>;

/** DATE columns come back as UTC midnight; keep them as plain calendar dates. */
export const toDateString = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
export const fromDateString = (s: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);

function toSummary({ contact, dob, ...patient }: SummaryRow): PatientSummary {
  return { ...patient, dob: toDateString(dob), fullName: contact.fullName, phone: contact.phone, email: contact.email, city: contact.city };
}

/** The date `years` before `today` (YYYY-MM-DD). */
function yearsBefore(today: string, years: number) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d;
}

async function filterWhere(scope: RecordScope, filter: PatientFilter, today: string): Promise<Prisma.PatientWhereInput> {
  switch (filter) {
    case "kids":
      return { dob: { gt: yearsBefore(today, KID_MAX_AGE + 1) } };
    case "seniors":
      if (!BILLING_ENABLED) return { dob: { lte: yearsBefore(today, SENIOR_MIN_AGE) } };
      return { OR: [{ scPwdId: { not: null } }, { dob: { lte: yearsBefore(today, SENIOR_MIN_AGE) } }] };
    case "birthdays": {
      // Prisma has no MONTH() filter, so match birth months with a parameterised query.
      const month = Number(today.slice(5, 7));
      const rows = await prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT id FROM patients WHERE clinic_id = ${scope.clinicId} AND MONTH(dob) = ${month}${
          scope.assigneeId ? Prisma.sql` AND primary_dentist_id = ${scope.assigneeId}` : Prisma.empty
        }`,
      );
      return { id: { in: rows.map((r) => r.id) } };
    }
    default:
      return {};
  }
}

function searchWhere(search: string | undefined): Prisma.PatientWhereInput {
  if (!search) return {};
  return {
    OR: [
      { patientNo: { startsWith: search } },
      { contact: { fullName: { contains: search } } },
      { contact: { phone: { contains: search } } },
    ],
  };
}

const fileSelect = (includeMedical: boolean, now: Date) =>
  ({
    ...summarySelect,
    civilStatus: true,
    occupation: true,
    hmoMemberNo: true,
    scPwdId: true,
    medicalAlerts: includeMedical,
    medicalConditions: includeMedical,
    medications: includeMedical,
    // Patient-reported answers the profile reflects; the full assessment loads only on its own tab.
    assessment: includeMedical ? { select: { answers: true } } : false,
    contact: { select: { fullName: true, phone: true, email: true, address: true, city: true, preferredChannel: true, marketingOptIn: true } },
    primaryDentist: { select: { id: true, fullName: true } },
    payer: { select: { id: true, name: true } },
    patientGuardians: {
      where: { isPrimary: true },
      take: 1,
      select: { relationship: true, landline: true, landlineNa: true, guardianContact: { select: { fullName: true, phone: true } } },
    },
    // The treatments chosen on the lead that became this patient (latest one if there were several).
    leads: {
      orderBy: { convertedAt: "desc" },
      take: 1,
      select: { status: true, closedAt: true, services: { orderBy: { position: "asc" }, select: { service: { select: { id: true, name: true } } } } },
    },
    appointments: {
      where: { startsAt: { gte: now }, status: { notIn: ["cancelled", "no_show"] } },
      orderBy: { startsAt: "asc" },
      take: UPCOMING_LIMIT,
      select: { id: true, startsAt: true, status: true, service: { select: { name: true } }, dentist: { select: { fullName: true } } },
    },
  }) satisfies Prisma.PatientSelect;

/** Contact, patient and emergency-contact fields, split for the three tables they live in. */
function splitData(data: PatientFields) {
  const { fullName, phone, email, address, city, preferredChannel, marketingOptIn, emergencyName, emergencyRelationship, emergencyPhone, dob, ...patient } = data;
  return {
    city,
    contact: { fullName, phone, email, address, preferredChannel, marketingOptIn },
    patient: { ...patient, dob: fromDateString(dob) },
    emergency: emergencyName ? { fullName: emergencyName, phone: emergencyPhone, relationship: emergencyRelationship } : null,
  };
}

const clinicalColumns = (c: PatientClinicalData) => ({ medicalAlerts: c.allergies, medicalConditions: c.medicalConditions, medications: c.medications });

/** The landline and relationship are only touched when given, so neither form clears what the other recorded. */
export type EmergencyContactData = { fullName: string; phone: string | null; relationship?: string | null; landline?: string | null; landlineNa?: boolean } | null;

export async function replaceEmergencyContact(clinicId: string, patientId: string, emergency: EmergencyContactData, tx: TransactionClient) {
  const current = await tx.patientGuardian.findFirst({ where: { patientId, isPrimary: true }, select: { guardianContactId: true } });
  if (current && emergency) {
    await tx.contact.update({ where: { id: current.guardianContactId }, data: { fullName: emergency.fullName, phone: emergency.phone } });
    await tx.patientGuardian.update({
      where: { patientId_guardianContactId: { patientId, guardianContactId: current.guardianContactId } },
      data: { relationship: emergency.relationship, landline: emergency.landline, landlineNa: emergency.landlineNa },
    });
    return;
  }
  if (current) {
    // The contact row stays: it may be linked to other patients or conversations.
    await tx.patientGuardian.delete({ where: { patientId_guardianContactId: { patientId, guardianContactId: current.guardianContactId } } });
    return;
  }
  if (emergency) {
    const contact = await tx.contact.create({
      data: { clinicId, contactType: "guardian", fullName: emergency.fullName, phone: emergency.phone },
      select: { id: true },
    });
    await tx.patientGuardian.create({
      data: { patientId, guardianContactId: contact.id, relationship: emergency.relationship, landline: emergency.landline, landlineNa: emergency.landlineNa, isPrimary: true },
    });
  }
}

export const patientsRepository = {
  async list(scope: RecordScope, query: ListPatientsQuery, today: string) {
    const where: Prisma.PatientWhereInput = {
      AND: [scopeWhere(scope), searchWhere(query.search), await filterWhere(scope, query.filter, today)],
    };
    const [rows, total] = await prisma.$transaction([
      prisma.patient.findMany({
        where,
        select: summarySelect,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.patient.count({ where }),
    ]);
    return { items: rows.map(toSummary), total };
  },

  /** How many patients each list filter would show, within the user's scope. */
  async filterCounts(scope: RecordScope, filters: readonly PatientFilter[], today: string) {
    const counts = await Promise.all(
      filters.map(async (f) => prisma.patient.count({ where: { AND: [scopeWhere(scope), await filterWhere(scope, f, today)] } })),
    );
    return Object.fromEntries(filters.map((f, i) => [f, counts[i]])) as Record<PatientFilter, number>;
  },

  /** Scoped totals: all patients, and those created on or after `since`. */
  counts(scope: RecordScope, since: Date) {
    const where = scopeWhere(scope);
    return prisma.$transaction([
      prisma.patient.count({ where }),
      prisma.patient.count({ where: { AND: [where, { createdAt: { gte: since } }] } }),
    ]);
  },

  /** Scoped lookup: a patient outside the scope is indistinguishable from a missing one. */
  async findById(scope: RecordScope, id: string, { includeMedical }: { includeMedical: boolean }): Promise<PatientSummary | PatientMedicalDetail | null> {
    const where = { AND: [scopeWhere(scope), { id }] };
    if (!includeMedical) {
      const row = await prisma.patient.findFirst({ where, select: summarySelect });
      return row && toSummary(row);
    }
    const row = await prisma.patient.findFirst({ where, select: { ...summarySelect, medicalAlerts: true } });
    if (!row) return null;
    const { medicalAlerts, ...summary } = row;
    return { ...toSummary(summary), medicalAlerts };
  },

  findFile(scope: RecordScope, id: string, includeMedical: boolean, now: Date) {
    return prisma.patient.findFirst({ where: { AND: [scopeWhere(scope), { id }] }, select: fileSelect(includeMedical, now) });
  },

  /** Recent visits with their procedures. Call only after a scoped lookup of the patient. */
  treatmentHistory(patientId: string) {
    return prisma.encounter.findMany({
      where: { patientId },
      orderBy: { occurredAt: "desc" },
      take: VISIT_LIMIT,
      select: {
        id: true,
        occurredAt: true,
        dentist: { select: { fullName: true } },
        treatmentItems: { select: { toothCode: true, service: { select: { name: true } } } },
        appointment: { select: { visitNotes: { orderBy: { createdAt: "asc" }, select: { body: true } } } },
      },
    });
  },

  exists(scope: RecordScope, id: string, tx: TransactionClient) {
    return tx.patient.findFirst({ where: { AND: [scopeWhere(scope), { id }] }, select: { id: true, contactId: true, payerId: true } });
  },

  async create(clinicId: string, patientNo: string, data: PatientFields, clinical: PatientClinicalData | null, tx: TransactionClient) {
    const { contact, city, patient, emergency } = splitData(data);
    const { id: contactId } = await tx.contact.create({ data: { clinicId, contactType: "patient", ...contact, ...contactCityData(city), marketingOptInAt: consentTimestamp(false, contact.marketingOptIn) }, select: { id: true } });
    const created = await tx.patient.create({
      data: { clinicId, contactId, patientNo, ...patient, ...(clinical ? clinicalColumns(clinical) : {}) },
      select: { id: true },
    });
    await replaceEmergencyContact(clinicId, created.id, emergency, tx);
    return created;
  },

  async update(clinicId: string, ids: { id: string; contactId: string }, data: PatientFields, clinical: PatientClinicalData | null, tx: TransactionClient) {
    const { contact, city, patient, emergency } = splitData(data);
    const before = await tx.contact.findUniqueOrThrow({ where: { id: ids.contactId }, select: { marketingOptIn: true } });
    await tx.contact.update({ where: { id: ids.contactId }, data: { ...contact, ...contactCityData(city), marketingOptInAt: consentTimestamp(before.marketingOptIn, contact.marketingOptIn) } });
    // The primary dentist only changes through a transfer, which records who, when and why.
    // While billing is off the HMO and Senior/PWD fields are hidden; keep what is stored.
    const coverage = BILLING_ENABLED ? {} : { payerId: undefined, hmoMemberNo: undefined, scPwdId: undefined };
    await tx.patient.update({ where: { id: ids.id }, data: { ...patient, primaryDentistId: undefined, ...coverage, ...(clinical ? clinicalColumns(clinical) : {}) } });
    await replaceEmergencyContact(clinicId, ids.id, emergency, tx);
  },

  /** Highest number used in the clinic's P-0001, P-0002, … patient numbers (0 if none). */
  async maxPatientNumber(clinicId: string, tx: TransactionClient) {
    const [row] = await tx.$queryRaw<{ n: bigint | number | null }[]>(
      Prisma.sql`SELECT MAX(CAST(SUBSTRING(patient_no, 3) AS UNSIGNED)) AS n FROM patients WHERE clinic_id = ${clinicId} AND patient_no LIKE 'P-%'`,
    );
    return Number(row?.n ?? 0);
  },

  /** Names, birthdays and mobiles of every patient in the clinic, for spotting duplicates on import. */
  async identityKeys(clinicId: string, tx: TransactionClient = prisma) {
    const rows = await tx.patient.findMany({ where: { clinicId }, select: { dob: true, contact: { select: { fullName: true, phone: true } } } });
    return rows.map((r) => ({ fullName: r.contact.fullName, phone: r.contact.phone, dob: toDateString(r.dob) }));
  },

  isClinicDentist(clinicId: string, userId: string, tx: TransactionClient) {
    return tx.user.count({ where: { id: userId, ...providerWhere(clinicId) } });
  },

  isClinicHmo(clinicId: string, payerId: string, tx: TransactionClient) {
    return tx.payer.count({ where: { id: payerId, clinicId, payerType: "hmo" } });
  },

  hmos(clinicId: string) {
    return prisma.payer.findMany({ where: { clinicId, payerType: "hmo" }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  },
};
