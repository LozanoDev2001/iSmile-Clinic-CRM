import type { CalendarAppointment } from "@backend/features/appointments/appointments.types";

/** A patient the dentist attends, as their primary attending dentist, treating dentist, or both. */
export interface AttendedPatient {
  id: string;
  name: string;
  patientNo: string;
  dob: string | null;
  sex: string | null;
  phone: string | null;
  primary: boolean;
  /** Planned services this dentist is treating. */
  treating: string[];
  /** Treatments chosen on the lead the patient came from. */
  interestedIn: string[];
  nextVisit: Date | null;
  lastVisit: Date | null;
}

export interface DentistSummary {
  id: string;
  name: string;
  /** "General Dentist" or "Specialist Dentist"; null until set in Team & roles. */
  designation: string | null;
  /** Derived from assigned dental services, never chosen by hand. */
  treatmentAreas: string[];
  serviceCount: number;
  /** Appointments on the chosen day, no-shows left out. */
  appointmentCount: number;
  /** Patients they attend as primary or treating dentist; null when the viewer can't see patient records. */
  patientCount: number | null;
}

/** The dentist's clinical setup as recorded in Team & roles; read-only here. */
export interface DentistProfileSummary {
  /** Only for specialist dentists. */
  recognisedSpecialty: string | null;
  qualifications: string | null;
  /** Services they are assigned to, by name, with their treatment area; empty means not set up yet. */
  services: { name: string; category: string }[];
  takesAppointments: boolean;
  /** Own weekly hours rather than the clinic's opening hours. */
  ownHours: boolean;
}

export interface DentistDetail extends DentistSummary {
  profile: DentistProfileSummary | null;
  /** Where to edit the profile, for people allowed to; null otherwise. */
  editHref: string | null;
  appointments: CalendarAppointment[];
  /** Null when the viewer can't see patient records. */
  patients: AttendedPatient[] | null;
  /** Of the attended patients, those with this dentist as primary attending dentist. */
  primaryPatientCount: number | null;
}

export interface DentistsBoard {
  date: string;
  dentists: DentistSummary[];
  selected: DentistDetail | null;
}
