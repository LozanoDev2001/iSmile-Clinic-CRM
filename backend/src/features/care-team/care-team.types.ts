import type { z } from "zod";
import type { NamedRef } from "@backend/features/patients/patients.types";
import type { addTreatmentsSchema, cancelTreatmentSchema, reassignTreatmentSchema, transferPrimarySchema } from "./care-team.schema";

export type TransferPrimaryInput = z.input<typeof transferPrimarySchema>;
export type AddTreatmentsInput = z.input<typeof addTreatmentsSchema>;
export type ReassignTreatmentInput = z.input<typeof reassignTreatmentSchema>;
export type CancelTreatmentInput = z.input<typeof cancelTreatmentSchema>;

/** A dentist as the care team shows them: designation and recognised specialty are labels. */
export interface CareTeamDentist extends NamedRef {
  designation: string | null;
  specialty: string | null;
}

/** A requested service still to be done. */
export interface PlannedTreatment {
  id: string;
  service: NamedRef;
  dentistId: string | null;
  assignedAt: Date | null;
}

export interface TreatingDentist extends CareTeamDentist {
  treatments: PlannedTreatment[];
  upcomingAppointments: number;
}

export interface PreviousDentist extends NamedRef {
  services: string[];
  lastAt: Date | null;
}

/** Everyone involved in a patient's care, derived from the primary dentist, planned treatments and visits. */
export interface CareTeam {
  primary: (CareTeamDentist & { since: Date | null }) | null;
  treating: TreatingDentist[];
  unassigned: PlannedTreatment[];
  previous: PreviousDentist[];
  /** Transfer the primary dentist and assign, reassign or cancel treatments. */
  canManage: boolean;
}

/** A dentist offered for a service: active providers assigned to it. */
export interface EligibleDentist extends CareTeamDentist {
  serviceIds: string[];
}
