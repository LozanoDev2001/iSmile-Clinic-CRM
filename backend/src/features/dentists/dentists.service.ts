import "server-only";
import { z } from "zod";
import { addDays, clinicInstant, clinicToday } from "@backend/config/clinic";
import { appointmentsRepository } from "@backend/features/appointments/appointments.repository";
import { assertPermission, can, recordScope, type AuthUser } from "@backend/lib/authorization";
import { catalogRepository } from "@backend/features/catalog/catalog.repository";
import { providersRepository } from "@backend/features/providers/providers.repository";
import { treatmentCategoriesFrom } from "@backend/features/catalog/catalog.service";
import { specialtiesFrom } from "@backend/features/providers/providers.service";
import { DESIGNATION_LABELS, toDesignation } from "@backend/features/providers/providers.types";
import { treatmentAreaLabels } from "@backend/features/providers/treatment-areas";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import { toDateString } from "@backend/features/patients/patients.repository";
import { dentistsRepository } from "./dentists.repository";
import type { DentistProfileSummary, DentistsBoard } from "./dentists.types";

const ASSIGNED_LIST_LIMIT = 100;

const boardQuerySchema = z.object({
  dentist: z.uuid().optional().catch(undefined),
  date: z.iso.date().catch(() => clinicToday()),
});

/** The selected dentist's full clinical setup; designation and treatment areas come with the summary. */
async function profileSummary(clinicId: string, dentistId: string): Promise<DentistProfileSummary | null> {
  const today = clinicToday();
  const [profile, schedule, clinic] = await Promise.all([
    providersRepository.findProfile(dentistId),
    providersRepository.schedule(dentistId, today, today),
    settingsRepository.findClinicSettings(clinicId),
  ]);
  if (!profile) return null;
  const label = new Map(specialtiesFrom(clinic?.settings).map((x) => [x.key, x.label]));
  const categories = treatmentCategoriesFrom(clinic?.settings);
  const services = (await catalogRepository.assignableByIds(clinicId, profile.serviceIds))
    .filter((x) => x.active)
    .map((x) => ({ name: x.name, category: treatmentAreaLabels([x], categories)[0] }));
  return {
    recognisedSpecialty: profile.designation === "specialist" && profile.primarySpecialty ? (label.get(profile.primarySpecialty) ?? null) : null,
    qualifications: profile.qualifications,
    services,
    takesAppointments: profile.bookable,
    ownHours: schedule.weekly !== null,
  };
}

/** Designation as shown to staff, and treatment areas derived from the dentist's assigned services. */
function clinicalFields(row: { designation: string | null; services: { service: { categoryKey: string | null } }[] } | undefined, categories: { key: string; label: string }[]) {
  const designation = toDesignation(row?.designation ?? null);
  const services = row?.services.map((s) => s.service) ?? [];
  return { designation: designation ? DESIGNATION_LABELS[designation] : null, treatmentAreas: treatmentAreaLabels(services, categories), serviceCount: services.length };
}

export async function getDentistsBoard(user: AuthUser, rawQuery: unknown): Promise<DentistsBoard> {
  assertPermission(user, "dentists.read");
  const { dentist, date } = boardQuerySchema.parse(rawQuery);
  const scope = recordScope(user);
  const showPatients = can(user, "patients.read");

  const [dentists, appointments, clinic] = await Promise.all([
    dentistsRepository.list(scope),
    appointmentsRepository.listInRange(scope, clinicInstant(date), clinicInstant(addDays(date, 1))),
    settingsRepository.findClinicSettings(user.clinicId),
  ]);
  const ids = dentists.map((d) => d.id);
  const [counts, clinical] = await Promise.all([
    showPatients && ids.length ? dentistsRepository.attendedCounts(user.clinicId, ids) : [],
    dentistsRepository.clinicalSummaries(ids),
  ]);
  const categories = treatmentCategoriesFrom(clinic?.settings);

  const summaries = dentists.map((d) => ({
    id: d.id,
    name: d.fullName,
    ...clinicalFields(clinical.find((c) => c.userId === d.id), categories),
    appointmentCount: appointments.filter((a) => a.dentist?.id === d.id && a.status !== "no_show").length,
    patientCount: showPatients ? (counts.find((c) => c.dentistId === d.id)?.count ?? 0) : null,
  }));
  const summary = summaries.find((d) => d.id === dentist) ?? summaries[0];
  if (!summary) return { date, dentists: summaries, selected: null };

  const [patients, primaryPatientCount, profile] = await Promise.all([
    showPatients ? dentistsRepository.attendedPatients(user.clinicId, summary.id, new Date(), ASSIGNED_LIST_LIMIT) : null,
    showPatients ? dentistsRepository.primaryCount(user.clinicId, summary.id) : null,
    profileSummary(user.clinicId, summary.id),
  ]);
  return {
    date,
    dentists: summaries,
    selected: {
      ...summary,
      appointments: appointments.filter((a) => a.dentist?.id === summary.id),
      profile,
      editHref: can(user, "users.update") ? `/settings/team?member=${summary.id}&tab=clinical` : null,
      patients:
        patients?.map((p) => ({
          id: p.id,
          name: p.contact.fullName,
          patientNo: p.patientNo,
          dob: toDateString(p.dob),
          sex: p.sex,
          phone: p.contact.phone,
          primary: p.primaryDentistId === summary.id,
          treating: p.treatmentPlans.flatMap((plan) => plan.treatmentItems.map((i) => i.service.name)),
          interestedIn: p.leads[0]?.services.map((s) => s.service.name) ?? [],
          nextVisit: p.appointments[0]?.startsAt ?? null,
          lastVisit: p.encounters[0]?.occurredAt ?? null,
        })) ?? null,
      primaryPatientCount,
    },
  };
}
