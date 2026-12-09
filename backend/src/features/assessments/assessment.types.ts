import type { AssessmentStatus, AssessmentValues } from "./assessment.schema";

export type AssessmentState = "not_started" | AssessmentStatus;

export interface AssessmentVersionEntry {
  version: number;
  status: AssessmentStatus;
  savedAt: Date;
  savedBy: string | null;
}

export interface AssessmentDetail {
  status: AssessmentState;
  /** Saved answers merged with the profile's allergy, medicine and emergency-contact fields. */
  values: AssessmentValues;
  /** Sent back on save so two people can't overwrite each other; null before the first save. */
  version: number | null;
  createdAt: Date | null;
  createdBy: string | null;
  updatedAt: Date | null;
  updatedBy: string | null;
  completedAt: Date | null;
  history: AssessmentVersionEntry[];
}

/** Patient-reported answers the profile's clinical card reflects. */
export interface ReportedHealth {
  hasAllergies: boolean | null;
  takingMedication: boolean | null;
  conditions: string[] | null;
  conditionsOther: string | null;
}
