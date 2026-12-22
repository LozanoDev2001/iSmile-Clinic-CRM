import type { Role } from "@backend/config/permissions";

/** One entry of the clinic's specialty list; keys never change, so renaming a label keeps every profile pointing at it. */
export interface Specialty {
  key: string;
  label: string;
  active: boolean;
}

export const MAX_PROVIDER_SERVICES = 300;
export const MAX_QUALIFICATIONS = 2000;
export const MAX_AFFILIATIONS = 2000;
export const MAX_CREDENTIALS = 120;

/** A dentist's professional classification; set by an administrator, never derived from services or treatment areas. */
export const DESIGNATIONS = ["general", "specialist"] as const;
export type Designation = (typeof DESIGNATIONS)[number];
export const DESIGNATION_LABELS: Record<Designation, string> = { general: "General Dentist", specialist: "Specialist Dentist" };
export const toDesignation = (value: string | null): Designation | null => (value === "general" || value === "specialist" ? value : null);

/** Starting list until the clinic saves its own: recognised dental specialties only. General dentistry is not one; a dentist without a specialty is a general dentist. Entries can be renamed or switched off, never removed. */
export const DEFAULT_SPECIALTIES: Specialty[] = [
  { key: "orthodontics", label: "Orthodontics", active: true },
  { key: "pediatric_dentistry", label: "Pediatric Dentistry", active: true },
  { key: "endodontics", label: "Endodontics", active: true },
  { key: "periodontics", label: "Periodontics", active: true },
  { key: "prosthodontics", label: "Prosthodontics", active: true },
  { key: "oral_surgery", label: "Oral and Maxillofacial Surgery", active: true },
  { key: "oral_medicine", label: "Oral Medicine", active: true },
  { key: "oral_radiology", label: "Oral and Maxillofacial Radiology", active: true },
  { key: "other_specialty", label: "Other recognised specialty", active: true },
];

/** Starting list of clinic positions until the clinic saves its own; entries can be renamed or switched off, never removed. */
export const DEFAULT_POSITIONS: Specialty[] = [
  { key: "head_dentist", label: "Head Dentist", active: true },
  { key: "consultant", label: "Consultant", active: true },
  { key: "associate_dentist", label: "Associate Dentist", active: true },
];

export interface ClinicalProfile {
  bookable: boolean;
  /** Null until an administrator chooses; never derived from the services they perform. */
  designation: Designation | null;
  /** Education and training, one entry per line. */
  qualifications: string | null;
  /** Key from the clinic position list. */
  position: string | null;
  /** Post-nominal letters, e.g. "DMD, FPPDSI". */
  credentials: string | null;
  /** Memberships and awards, one entry per line. */
  affiliations: string | null;
  /** Recognised specialty key; only for specialist dentists. */
  primarySpecialty: string | null;
  /** Legacy hand-picked practice areas, kept for review only; treatment areas now come from assigned services. */
  practiceAreas: string[];
  serviceIds: string[];
}

export interface ClinicalProfileInput extends Omit<ClinicalProfile, "designation" | "qualifications" | "position" | "credentials" | "affiliations" | "practiceAreas"> {
  designation?: Designation | null;
  qualifications?: string | null;
  position?: string | null;
  credentials?: string | null;
  affiliations?: string | null;
  /** The administrator reviewed the legacy practice areas and clears them. */
  clearLegacyAreas?: boolean;
  userId: string;
  /** Set once the editor has seen the affected appointments and accepts them. */
  confirmImpact?: boolean;
}

export interface ClinicalProfileView {
  member: { id: string; name: string; role: Role };
  /** The role may hold a clinical profile. */
  eligible: boolean;
  /** The viewer may change this profile. */
  editable: boolean;
  profile: ClinicalProfile | null;
  specialties: Specialty[];
  positions: Specialty[];
  /** The clinic's service categories, in their order, for naming treatment areas. */
  categories: Specialty[];
  /** The services on the profile; inactive ones were taken off the price list since. */
  selectedServices: AssignableService[];
  /** Legacy practice areas, labelled, for the administrator to review against the derived treatment areas. */
  legacyAreas: { key: string; label: string }[];
}

/** An upcoming booking a change would leave on a provider who can no longer take it, or isn't set up for it. */
export interface AffectedAppointment {
  id: string;
  startsAt: Date;
  /** Null when the viewer can't see patient records. */
  patientName: string | null;
  services: string[];
  reason: "not_bookable" | "service_removed";
}

/** A dental service that can be assigned to a dentist; medicines and products never are. */
export interface AssignableService {
  id: string;
  name: string;
  /** Service category key; null = uncategorized. */
  categoryKey: string | null;
  active: boolean;
}

/** What the team list shows about someone's clinical setup; null when they aren't a provider. */
export interface ProviderSummary {
  bookable: boolean;
  servicesConfigured: boolean;
}
