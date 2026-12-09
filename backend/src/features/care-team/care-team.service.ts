import "server-only";
import { catalogRepository } from "@backend/features/catalog/catalog.repository";
import { patientIdSchema } from "@backend/features/patients/patient.schema";
import { patientsRepository } from "@backend/features/patients/patients.repository";
import { specialtiesFrom } from "@backend/features/providers/providers.service";
import { DESIGNATION_LABELS, toDesignation } from "@backend/features/providers/providers.types";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import { assertPermission, can, recordScope, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { addTreatmentsSchema, cancelTreatmentSchema, reassignTreatmentSchema, transferPrimarySchema } from "./care-team.schema";
import { careTeamRepository } from "./care-team.repository";
import type {
  AddTreatmentsInput,
  CancelTreatmentInput,
  CareTeam,
  CareTeamDentist,
  EligibleDentist,
  PlannedTreatment,
  ReassignTreatmentInput,
  TransferPrimaryInput,
  TreatingDentist,
} from "./care-team.types";

type DentistRow = { id: string; fullName: string; dentistProfile: { designation: string | null; primarySpecialty: string | null } | null };
type RequestedTreatment = { serviceId: string; dentistId: string | null };

const CHANGED_ELSEWHERE = "Someone else changed this just now. Reload to see their change, then try again.";

/** Front desk and admins manage the care team; dentists restricted to their own patients only view it. */
const canManage = (user: AuthUser) => can(user, "patients.update") && !recordScope(user).assigneeId;

function assertCanManage(user: AuthUser) {
  assertPermission(user, "patients.update");
  if (recordScope(user).assigneeId) throw Errors.forbidden("Only the front desk or an administrator can change who treats a patient.");
}

async function specialtyLabels(clinicId: string) {
  const clinic = await settingsRepository.findClinicSettings(clinicId);
  return new Map(specialtiesFrom(clinic?.settings).map((s) => [s.key, s.label]));
}

function toDentist(row: DentistRow, specialties: Map<string, string>): CareTeamDentist {
  const designation = toDesignation(row.dentistProfile?.designation ?? null);
  const specialty = designation === "specialist" && row.dentistProfile?.primarySpecialty ? (specialties.get(row.dentistProfile.primarySpecialty) ?? null) : null;
  return { id: row.id, name: row.fullName, designation: designation ? DESIGNATION_LABELS[designation] : null, specialty };
}

/** Dentists who can be offered for a service: active providers with the services assigned to them. */
export async function listEligibleDentists(user: AuthUser): Promise<EligibleDentist[]> {
  assertPermission(user, "patients.read");
  const [rows, specialties] = await Promise.all([careTeamRepository.eligibleDentists(user.clinicId), specialtyLabels(user.clinicId)]);
  return rows.map((r) => ({ ...toDentist(r, specialties), serviceIds: r.dentistProfile?.services.map((s) => s.serviceId) ?? [] }));
}

/**
 * Adds requested services to a patient as planned treatment items. Each service must be an active dental service
 * not already planned, and each treating dentist an active provider assigned to that service.
 */
export async function addRequestedTreatments(user: AuthUser, patientId: string, treatments: RequestedTreatment[], tx: TransactionClient) {
  if (!treatments.length) return;
  const serviceIds = treatments.map((t) => t.serviceId);
  const services = await catalogRepository.findActiveByIds(user.clinicId, serviceIds, tx);
  if (services.length !== serviceIds.length || services.some((s) => s.kind !== "service")) {
    throw Errors.validation({ treatments: ["A service is no longer on the service list. Remove it and add it again."] });
  }
  if ((await careTeamRepository.plannedServiceIds(patientId, serviceIds, tx)).length) {
    throw Errors.validation({ treatments: ["One of these services is already planned for this patient."] });
  }
  const assigned = treatments.filter((t) => t.dentistId);
  if (assigned.length) {
    const pairs = await careTeamRepository.assignedPairs(user.clinicId, assigned.map((t) => t.dentistId as string), serviceIds, tx);
    const valid = new Set(pairs.map((p) => `${p.userId}:${p.serviceId}`));
    if (assigned.some((t) => !valid.has(`${t.dentistId}:${t.serviceId}`))) {
      throw Errors.validation({ treatments: ["A chosen dentist isn't assigned to that service. Pick one from the list."] });
    }
  }
  const price = new Map(services.map((s) => [s.id, s.price?.toNumber() ?? 0]));
  await careTeamRepository.addTreatments(user.clinicId, patientId, treatments.map((t) => ({ ...t, price: price.get(t.serviceId) ?? 0 })), user.id, tx);
  await audit(
    {
      action: AUDIT_ACTIONS.TREATMENT_REQUESTED,
      resourceType: "patient",
      resourceId: patientId,
      actorId: user.id,
      clinicId: user.clinicId,
      metadata: { treatments: treatments.map((t) => ({ serviceId: t.serviceId, dentistId: t.dentistId })) },
    },
    tx,
  );
}

const toDentistIdOf = (data: unknown): string | null => {
  const id = ((data ?? {}) as Record<string, unknown>).toDentistId;
  return typeof id === "string" ? id : null;
};

export async function getCareTeam(user: AuthUser, rawPatientId: unknown): Promise<CareTeam> {
  assertPermission(user, "patients.read");
  const patientId = patientIdSchema.parse(rawPatientId);
  if (!(await patientsRepository.exists(recordScope(user), patientId, prisma))) throw Errors.notFound("patient");

  const now = new Date();
  const [rows, specialties] = await Promise.all([careTeamRepository.careTeam(user.clinicId, patientId, now), specialtyLabels(user.clinicId)]);
  if (!rows) throw Errors.notFound("patient");

  const upcoming = new Map(rows.appointments.map((a) => [a.dentistId, a._count._all]));
  const planned = rows.items.filter((i) => i.status === "planned");
  const toPlanned = (i: (typeof planned)[number]): PlannedTreatment => ({ id: i.id, service: { id: i.service.id, name: i.service.name }, dentistId: i.dentist?.id ?? null, assignedAt: i.assignedAt });

  const treating = new Map<string, TreatingDentist>();
  for (const item of planned) {
    if (!item.dentist) continue;
    const entry = treating.get(item.dentist.id) ?? { ...toDentist(item.dentist, specialties), treatments: [], upcomingAppointments: upcoming.get(item.dentist.id) ?? 0 };
    entry.treatments.push(toPlanned(item));
    treating.set(item.dentist.id, entry);
  }

  // Dentists who saw the patient or held a treatment that has since closed, minus anyone still on the team.
  const previous = new Map<string, { id: string; name: string; services: Set<string>; lastAt: Date | null }>();
  const remember = (id: string, name: string, services: string[], at: Date | null) => {
    if (treating.has(id) || id === rows.primary?.id) return;
    const entry = previous.get(id) ?? { id, name, services: new Set<string>(), lastAt: null };
    services.forEach((s) => entry.services.add(s));
    if (at && (!entry.lastAt || at > entry.lastAt)) entry.lastAt = at;
    previous.set(id, entry);
  };
  for (const e of rows.encounters) if (e.dentist) remember(e.dentist.id, e.dentist.fullName, e.treatmentItems.map((t) => t.service.name), e.occurredAt);
  for (const i of rows.items) if (i.status !== "planned" && i.dentist) remember(i.dentist.id, i.dentist.fullName, [i.service.name], null);

  const since = rows.history.find((h) => toDentistIdOf(h.afterData) === rows.primary?.id)?.occurredAt ?? null;

  return {
    primary: rows.primary && { ...toDentist(rows.primary, specialties), since },
    treating: [...treating.values()].sort((a, b) => a.name.localeCompare(b.name)),
    unassigned: planned.filter((i) => !i.dentist).map(toPlanned),
    previous: [...previous.values()].map((p) => ({ id: p.id, name: p.name, services: [...p.services], lastAt: p.lastAt })),
    canManage: canManage(user),
  };
}

/** Moves the patient's primary attending dentist. Appointments, treatments and invoices stay with whoever they belong to. */
export async function transferPrimaryDentist(user: AuthUser, input: TransferPrimaryInput): Promise<void> {
  assertCanManage(user);
  const data = transferPrimarySchema.parse(input);
  if (data.dentistId === data.expectedCurrentId) throw Errors.validation({ dentistId: ["Choose a different dentist"] });

  await prisma.$transaction(async (tx) => {
    if (!(await patientsRepository.exists(recordScope(user), data.patientId, tx))) throw Errors.notFound("patient");
    if (data.dentistId && !(await patientsRepository.isClinicDentist(user.clinicId, data.dentistId, tx))) {
      throw Errors.validation({ dentistId: ["Choose a dentist from the list"] });
    }
    if (!(await careTeamRepository.setPrimary(user.clinicId, data.patientId, data.expectedCurrentId, data.dentistId, tx))) throw Errors.conflict(CHANGED_ELSEWHERE);
    await audit(
      {
        action: AUDIT_ACTIONS.PATIENT_PRIMARY_DENTIST_CHANGED,
        resourceType: "patient",
        resourceId: data.patientId,
        actorId: user.id,
        clinicId: user.clinicId,
        metadata: { fromDentistId: data.expectedCurrentId, toDentistId: data.dentistId, reason: data.reason },
      },
      tx,
    );
  });
}

export async function addTreatments(user: AuthUser, input: AddTreatmentsInput): Promise<void> {
  assertCanManage(user);
  const data = addTreatmentsSchema.parse(input);
  await prisma.$transaction(async (tx) => {
    if (!(await patientsRepository.exists(recordScope(user), data.patientId, tx))) throw Errors.notFound("patient");
    await addRequestedTreatments(user, data.patientId, data.treatments, tx);
  });
}

/** Assigns or changes a planned treatment's dentist; returns how many upcoming visits with the old dentist include the service. */
export async function reassignTreatment(user: AuthUser, input: ReassignTreatmentInput): Promise<{ upcomingWithPrevious: number }> {
  assertCanManage(user);
  const data = reassignTreatmentSchema.parse(input);
  if (data.dentistId === data.expectedDentistId) throw Errors.validation({ dentistId: ["Choose a different dentist"] });
  if (data.expectedDentistId && !data.reason) throw Errors.validation({ reason: ["Give a short reason for the change"] });

  return prisma.$transaction(async (tx) => {
    const item = await careTeamRepository.findItem(user.clinicId, data.itemId, tx);
    if (!item || !(await patientsRepository.exists(recordScope(user), item.plan.patientId, tx))) throw Errors.notFound("treatment");
    if (item.status !== "planned") throw Errors.conflict("This treatment is already done or cancelled.");
    if (data.dentistId && !(await careTeamRepository.assignedPairs(user.clinicId, [data.dentistId], [item.serviceId], tx)).length) {
      throw Errors.validation({ dentistId: [`This dentist isn't assigned to ${item.service.name}. Pick one from the list.`] });
    }
    if (!(await careTeamRepository.assignItem(item.id, data.expectedDentistId, data.dentistId, user.id, tx))) throw Errors.conflict(CHANGED_ELSEWHERE);
    await audit(
      {
        action: AUDIT_ACTIONS.TREATMENT_DENTIST_ASSIGNED,
        resourceType: "patient",
        resourceId: item.plan.patientId,
        actorId: user.id,
        clinicId: user.clinicId,
        metadata: { itemId: item.id, serviceId: item.serviceId, fromDentistId: data.expectedDentistId, toDentistId: data.dentistId, reason: data.reason },
      },
      tx,
    );
    const upcomingWithPrevious = data.expectedDentistId
      ? await careTeamRepository.upcomingWithService(user.clinicId, item.plan.patientId, data.expectedDentistId, item.serviceId, new Date(), tx)
      : 0;
    return { upcomingWithPrevious };
  });
}

export async function cancelTreatment(user: AuthUser, input: CancelTreatmentInput): Promise<void> {
  assertCanManage(user);
  const data = cancelTreatmentSchema.parse(input);
  await prisma.$transaction(async (tx) => {
    const item = await careTeamRepository.findItem(user.clinicId, data.itemId, tx);
    if (!item || !(await patientsRepository.exists(recordScope(user), item.plan.patientId, tx))) throw Errors.notFound("treatment");
    if (!(await careTeamRepository.cancelItem(item.id, tx))) throw Errors.conflict("This treatment is already done or cancelled.");
    await audit(
      {
        action: AUDIT_ACTIONS.TREATMENT_CANCELLED,
        resourceType: "patient",
        resourceId: item.plan.patientId,
        actorId: user.id,
        clinicId: user.clinicId,
        metadata: { itemId: item.id, serviceId: item.serviceId, dentistId: item.dentistId, reason: data.reason },
      },
      tx,
    );
  });
}
