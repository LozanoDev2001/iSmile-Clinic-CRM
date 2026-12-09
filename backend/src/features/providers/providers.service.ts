import "server-only";
import { ASSIGNABLE_ROLES, CLINICAL_PROVIDER_ROLES, isRole, type Role } from "@backend/config/permissions";
import { appointmentsRepository } from "@backend/features/appointments/appointments.repository";
import { catalogRepository } from "@backend/features/catalog/catalog.repository";
import { loadTreatmentCategories } from "@backend/features/catalog/catalog.service";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import { usersRepository } from "@backend/features/users/users.repository";
import { assertClinicAccess, assertPermission, can, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { mergeKeyedList, readKeyedList } from "@backend/lib/keyed-list";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import type { Prisma } from "@backend/generated/prisma/client";
import { saveClinicalProfileSchema, specialtiesSchema } from "./providers.schema";
import { providersRepository } from "./providers.repository";
import {
  DEFAULT_SPECIALTIES,
  type AffectedAppointment,
  type AssignableService,
  type ClinicalProfile,
  type ClinicalProfileInput,
  type ClinicalProfileView,
  type Designation,
  type Specialty,
} from "./providers.types";


type Upcoming = Awaited<ReturnType<typeof providersRepository.upcomingAppointments>>[number];

// ─── Specialty list ─────────────────────────────────────────────────────────

/** The clinic's specialty list from clinics.settings, or the starting list until one is saved. */
export const specialtiesFrom = (settings: unknown): Specialty[] =>
  readKeyedList((settings as { clinical?: { specialties?: unknown } } | null)?.clinical?.specialties, DEFAULT_SPECIALTIES);

async function loadSpecialties(clinicId: string, tx: TransactionClient = prisma): Promise<Specialty[]> {
  const clinic = await settingsRepository.findClinicSettings(clinicId, tx);
  if (!clinic) throw Errors.notFound("clinic");
  return specialtiesFrom(clinic.settings);
}

export async function getSpecialties(actor: AuthUser): Promise<Specialty[]> {
  assertPermission(actor, "settings.read");
  return loadSpecialties(actor.clinicId);
}

/** Saves the list; existing entries keep their key and can be renamed or switched off, never removed, because profiles refer to them. */
export async function updateSpecialties(actor: AuthUser, input: unknown): Promise<Specialty[]> {
  assertPermission(actor, "settings.update");
  const entries = specialtiesSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const clinic = await settingsRepository.findClinicSettings(actor.clinicId, tx);
    if (!clinic) throw Errors.notFound("clinic");
    const before = specialtiesFrom(clinic.settings);
    const next = mergeKeyedList(before, entries, "specialties");
    await settingsRepository.setSettingsField(actor.clinicId, clinic.settings, "clinical", "specialties", next as unknown as Prisma.InputJsonValue, tx);
    await audit(
      {
        action: AUDIT_ACTIONS.CLINICAL_SPECIALTIES_UPDATED,
        resourceType: "clinic",
        resourceId: actor.clinicId,
        actorId: actor.id,
        clinicId: actor.clinicId,
        before: { specialties: before },
        metadata: { specialties: next },
      },
      tx,
    );
    return next;
  });
}

// ─── Clinical profiles ──────────────────────────────────────────────────────

export async function loadMember(actor: AuthUser, userId: string) {
  const user = await usersRepository.findMember(userId);
  if (!user) throw Errors.notFound("user");
  assertClinicAccess(actor, user.clinicId);
  const code = user.userRoles[0]?.role.code;
  if (!code || !isRole(code)) throw new Error("User has no valid role");
  return { id: user.id, name: user.fullName, role: code };
}

export const isProviderRole = (role: Role) => CLINICAL_PROVIDER_ROLES.includes(role);

/** Owners and managers set up the people they manage, and their own profile, so a practising owner can configure themself. */
export const canEditProfile = (actor: AuthUser, member: { id: string; role: Role }) =>
  can(actor, "users.update") && (member.id === actor.id || ASSIGNABLE_ROLES[actor.role].includes(member.role));

/** Older practice-area keys that are not on today's lists, so the review notice can still name them. */
const LEGACY_AREA_LABELS: Record<string, string> = { general_dentistry: "General dentistry" };

export async function getClinicalProfile(actor: AuthUser, userId: string): Promise<ClinicalProfileView> {
  // Everyone may see their own clinical setup; other people's needs users.read.
  if (userId !== actor.id) assertPermission(actor, "users.read");
  const member = await loadMember(actor, userId);
  const [profile, specialties, categories] = await Promise.all([
    providersRepository.findProfile(member.id),
    loadSpecialties(actor.clinicId),
    loadTreatmentCategories(actor.clinicId),
  ]);
  const eligible = isProviderRole(member.role);
  const labels = new Map([...Object.entries(LEGACY_AREA_LABELS), ...specialties.map((x) => [x.key, x.label] as const), ...categories.map((c) => [c.key, c.label] as const)]);
  return {
    member,
    eligible,
    editable: eligible && canEditProfile(actor, member),
    profile,
    specialties,
    categories,
    selectedServices: await catalogRepository.assignableByIds(actor.clinicId, profile?.serviceIds ?? []),
    legacyAreas: (profile?.practiceAreas ?? []).map((key) => ({ key, label: labels.get(key) ?? key.replace(/_/g, " ") })),
  };
}

/** Every active dental service, grouped later by category, for the service assignment window; only people who can edit or invite staff open it. */
export async function listAssignableServices(actor: AuthUser): Promise<{ services: AssignableService[]; categories: Specialty[] }> {
  if (!can(actor, "users.update")) assertPermission(actor, "users.create");
  const [services, categories] = await Promise.all([catalogRepository.listAssignable(actor.clinicId), loadTreatmentCategories(actor.clinicId)]);
  return { services, categories };
}

/** Removes duplicate services; only specialists keep a recognised specialty. */
function normalise(input: ClinicalProfile): ClinicalProfile {
  return {
    bookable: input.bookable,
    designation: input.designation,
    qualifications: input.qualifications,
    primarySpecialty: input.designation === "specialist" ? input.primarySpecialty : null,
    practiceAreas: input.practiceAreas,
    serviceIds: [...new Set(input.serviceIds)],
  };
}

async function assertValidProfile(clinicId: string, profile: ClinicalProfile, before: ClinicalProfile | null, tx: TransactionClient) {
  // A specialty switched off later may stay on profiles that already had it, but can't be newly chosen.
  if (profile.primarySpecialty) {
    const entry = (await loadSpecialties(clinicId, tx)).find((x) => x.key === profile.primarySpecialty);
    if (!entry || (!entry.active && before?.primarySpecialty !== entry.key)) throw Errors.validation({ primarySpecialty: ["Choose a recognised specialty from the clinic's list"] });
  }

  if (!profile.serviceIds.length) return;
  const services = await catalogRepository.findActiveByIds(clinicId, profile.serviceIds, tx);
  if (services.length !== profile.serviceIds.length || services.some((s) => s.kind !== "service")) {
    throw Errors.validation({ serviceIds: ["A service is no longer on the service list. Reload and try again."] });
  }
}

function toAffected(row: Upcoming, reason: AffectedAppointment["reason"], showPatients: boolean): AffectedAppointment {
  return { id: row.id, startsAt: row.startsAt, patientName: showPatients ? row.patient.contact.fullName : null, services: row.services.map((s) => s.service.name), reason };
}

/** Upcoming bookings a change leaves behind: all of them when bookings are switched off, else those using a service taken off the profile. */
export function profileImpact(before: ClinicalProfile | null, after: ClinicalProfile, upcoming: Upcoming[], showPatients: boolean): AffectedAppointment[] {
  if (before?.bookable && !after.bookable) return upcoming.map((a) => toAffected(a, "not_bookable", showPatients));
  const removed = (before?.serviceIds ?? []).filter((id) => !after.serviceIds.includes(id));
  if (!removed.length) return [];
  return upcoming.filter((a) => a.services.some((s) => removed.includes(s.service.id))).map((a) => toAffected(a, "service_removed", showPatients));
}

const canonical = (p: ClinicalProfile) => JSON.stringify([p.bookable, p.designation, p.qualifications, p.primarySpecialty, [...p.practiceAreas].sort(), [...p.serviceIds].sort()]);

const impactMessage = (count: number) =>
  `${count} upcoming appointment${count === 1 ? " is" : "s are"} affected. ${count === 1 ? "It stays" : "They stay"} on the calendar; confirm to save.`;

/** Validates, locks the provider against new bookings, and works out the impact; shared by preview and save so both see the same result. */
async function prepareChange(actor: AuthUser, input: ClinicalProfileInput, tx: TransactionClient) {
  assertPermission(actor, "users.update");
  const data = saveClinicalProfileSchema.parse(input);
  const member = await loadMember(actor, data.userId);
  if (!canEditProfile(actor, member)) throw Errors.forbidden("You cannot change this clinical profile.");
  if (!isProviderRole(member.role)) throw Errors.validation({ userId: ["Only owners, general managers and dentists can have a clinical profile."] });

  // Same lock as booking, so no appointment can land between the impact check and the save.
  await appointmentsRepository.lockDentist(member.id, tx);
  const before = await providersRepository.findProfile(member.id, tx);
  // Legacy practice areas are kept untouched until an administrator reviews and clears them.
  const profile = normalise({ ...data, practiceAreas: data.clearLegacyAreas ? [] : (before?.practiceAreas ?? []) });
  await assertValidProfile(actor.clinicId, profile, before, tx);
  const upcoming = await providersRepository.upcomingAppointments(actor.clinicId, member.id, new Date(), tx);
  const affected = profileImpact(before, profile, upcoming, can(actor, "patients.read"));
  return { member, profile, before, affected, confirmed: data.confirmImpact };
}

export async function previewClinicalProfileImpact(actor: AuthUser, input: ClinicalProfileInput): Promise<AffectedAppointment[]> {
  return prisma.$transaction(async (tx) => (await prepareChange(actor, input, tx)).affected);
}

export async function saveClinicalProfile(actor: AuthUser, input: ClinicalProfileInput): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { member, profile, before, affected, confirmed } = await prepareChange(actor, input, tx);
    if (before && canonical(before) === canonical(profile)) return;
    if (affected.length && !confirmed) throw Errors.conflict(impactMessage(affected.length), { confirmImpact: [impactMessage(affected.length)] });

    await providersRepository.saveProfile(actor.clinicId, member.id, profile, tx);
    await audit(
      {
        action: AUDIT_ACTIONS.PROVIDER_PROFILE_UPDATED,
        resourceType: "user",
        resourceId: member.id,
        actorId: actor.id,
        clinicId: actor.clinicId,
        before: before ? { ...before } : undefined,
        metadata: { ...profile, affectedAppointmentIds: affected.map((a) => a.id) },
      },
      tx,
    );
  });
}

// ─── Hooks used by team management ──────────────────────────────────────────

/** A user who becomes a dentist gets the bookable profile the role always implied. */
export const ensureDentistProfile = (clinicId: string, userId: string, tx: TransactionClient) => providersRepository.ensureProfile(clinicId, userId, tx);

/** The clinic's switched-on specialties, for choosing on an invite. */
export async function activeSpecialties(clinicId: string): Promise<Specialty[]> {
  return (await loadSpecialties(clinicId)).filter((s) => s.active);
}

/** Gives a newly invited dentist the chosen designation, specialty and services; only switched-on specialties and active dental services pass. */
export async function setInvitedClinicalProfile(
  clinicId: string,
  userId: string,
  input: { designation: Designation | null; primarySpecialty: string | null; serviceIds: string[] },
  tx: TransactionClient,
) {
  const profile = normalise({ bookable: true, designation: input.designation, qualifications: null, primarySpecialty: input.primarySpecialty, practiceAreas: [], serviceIds: input.serviceIds });
  if (!profile.designation && !profile.serviceIds.length) return;
  await assertValidProfile(clinicId, profile, null, tx);
  await providersRepository.saveProfile(clinicId, userId, profile, tx);
}

/** Before a bookable provider leaves the provider roles or is deactivated, their upcoming bookings must be confirmed; returns the count. */
export async function assertProviderExitConfirmed(clinicId: string, member: { id: string; name: string; role: Role }, confirmed: boolean, tx: TransactionClient): Promise<number> {
  if (!isProviderRole(member.role)) return 0;
  await appointmentsRepository.lockDentist(member.id, tx);
  const profile = await providersRepository.findProfile(member.id, tx);
  if (!profile?.bookable) return 0;
  const count = await providersRepository.countUpcoming(clinicId, member.id, new Date(), tx);
  if (count && !confirmed) {
    const message = `${member.name} has ${count} upcoming appointment${count === 1 ? "" : "s"}. ${count === 1 ? "It stays" : "They stay"} on the calendar, but no new bookings can be made for them. Confirm to continue.`;
    throw Errors.conflict(message, { confirmImpact: [message] });
  }
  return count;
}
