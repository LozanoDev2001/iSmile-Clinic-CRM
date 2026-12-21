import type { TreatmentCategoryTab } from "@backend/features/catalog/catalog.types";
import type { EligibleDentist } from "@backend/features/care-team/care-team.types";
import type { ReportedHealth } from "@backend/features/assessments/assessment.types";
import type { DentalChartData } from "@backend/features/dental-chart/dental-chart.types";
import type { z } from "zod";
import type { listPatientsQuerySchema, patientClinicalSchema, patientInputSchema } from "./patient.schema";

// ─── Inputs ─────────────────────────────────────────────────────────────────

export type ListPatientsQuery = z.infer<typeof listPatientsQuerySchema>;
export type PatientFilter = ListPatientsQuery["filter"];
export type PatientInput = z.input<typeof patientInputSchema>;
export type PatientData = z.output<typeof patientInputSchema>;
/** The patient's own details; requested treatments are stored by the care team. */
export type PatientFields = Omit<PatientData, "treatments">;
export type PatientClinicalInput = z.input<typeof patientClinicalSchema>;
export type PatientClinicalData = z.output<typeof patientClinicalSchema>;

// ─── Outputs / DTOs ─────────────────────────────────────────────────────────

/** Visible to any role with `patients.read`. No clinical data. */
export interface PatientSummary {
  id: string;
  clinicId: string;
  patientNo: string;
  /** From the linked `contacts` row. */
  fullName: string;
  phone: string | null;
  email: string | null;
  /** City as stored on the contact, e.g. "Makati", "Antipolo City, Rizal" or an older "Outside Metro Manila". */
  city: string | null;
  /** Calendar date, YYYY-MM-DD. Demographic, not clinical: the front desk registers it. */
  dob: string | null;
  sex: string | null;
  primaryDentistId: string | null;
  status: string;
  createdAt: Date;
}

/** Returned only to roles with `patients.medical.read`. */
export interface PatientMedicalDetail extends PatientSummary {
  medicalAlerts: string | null;
}

export type PatientDetail = PatientSummary | PatientMedicalDetail;

export interface PatientStats {
  total: number;
  createdSince: number;
}

export interface PatientListResult {
  items: PatientSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface NamedRef {
  id: string;
  name: string;
}

export interface EmergencyContact {
  name: string;
  relationship: string | null;
  phone: string | null;
  landline: string | null;
  /** Explicitly has no landline. */
  landlineNa: boolean;
}

export interface PatientClinical {
  allergies: string | null;
  medicalConditions: string | null;
  medications: string | null;
  /** Answers from the initial assessment, when one was saved. */
  reported: ReportedHealth | null;
}

export interface PatientVisit {
  id: string;
  occurredAt: Date;
  dentistName: string | null;
  procedures: string[];
  /** Notes recorded on the visit's appointment, such as the procedure done, oldest first. */
  notes: string[];
}

export interface UpcomingAppointment {
  id: string;
  startsAt: Date;
  serviceName: string | null;
  dentistName: string | null;
  status: string;
}

/** Everything the patient file shows. Sections the user may not see are null. */
export interface PatientFile extends PatientSummary {
  civilStatus: string | null;
  occupation: string | null;
  address: string | null;
  preferredChannel: string | null;
  marketingOptIn: boolean;
  primaryDentist: NamedRef | null;
  payer: NamedRef | null;
  hmoMemberNo: string | null;
  scPwdId: string | null;
  emergencyContact: EmergencyContact | null;
  upcoming: UpcomingAppointment[];
  /** Treatments chosen on the lead this patient came from; null when they did not come through Leads. */
  interestedIn: { treatments: NamedRef[]; won: boolean; closedAt: Date | null } | null;
  /** Needs `patients.medical.read`. */
  clinical: PatientClinical | null;
  /** Visit history and dental chart; need `treatments.read`. */
  visits: PatientVisit[] | null;
  chart: DentalChartData | null;
}

export interface PatientFormOptions {
  /** Active dentists with the services they are assigned to; any of them can be the primary attending dentist. */
  dentists: EligibleDentist[];
  hmos: NamedRef[];
  /** Category tabs for the service picker. */
  serviceCategories: TreatmentCategoryTab[];
}
