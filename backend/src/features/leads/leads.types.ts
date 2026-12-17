import type { z } from "zod";
import type { NamedRef } from "@backend/features/patients/patients.types";
import type { LEAD_STAGES, LEAD_STATUSES, createLeadSchema, leadActionSchema } from "./lead.schema";
import type { TreatmentCategoryTab } from "@backend/features/catalog/catalog.types";

export type LeadStage = (typeof LEAD_STAGES)[number];
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export type CreateLeadInput = z.input<typeof createLeadSchema>;
export type LeadActionInput = z.input<typeof leadActionSchema>;

export interface LeadCard {
  id: string;
  name: string;
  phone: string | null;
  stage: LeadStage;
  status: LeadStatus;
  hot: boolean;
  message: string | null;
  source: NamedRef | null;
  /** The first treatment, kept for readers that show one. */
  interest: NamedRef | null;
  /** Every treatment they are interested in, in order; `active` is false once taken off the price list. */
  interests: LeadTreatment[];
  assignee: NamedRef | null;
  nextActionAt: Date | null;
  attempts: number;
  createdAt: Date;
  closedAt: Date | null;
  closedReason: string | null;
  wonValue: number | null;
}

export interface LeadActivityEntry {
  id: string;
  type: string;
  content: string | null;
  actorName: string | null;
  occurredAt: Date;
}

export interface LeadDetail extends LeadCard {
  contactId: string;
  email: string | null;
  preferredChannel: string | null;
  patient: { id: string; patientNo: string } | null;
  appointment: { id: string; startsAt: Date; status: string } | null;
  /** When a website assessment arrived; the answers are fetched separately, for medical access only. */
  assessmentSubmittedAt: Date | null;
  activities: LeadActivityEntry[];
}

export interface LeadBoard {
  columns: Record<LeadStage, LeadCard[]>;
  openCount: number;
  hotCount: number;
  unassignedCount: number;
  dueCount: number;
  wonThisMonth: number;
  wonValueThisMonth: number;
  sources: (NamedRef & { open: number })[];
}

export type LeadCounts = Record<LeadStatus, number>;

export interface Tally {
  label: string;
  count: number;
}

export interface ClosedLeads {
  leads: LeadCard[];
  total: number;
  /** Leads closed the other way in the same period, for the share of closed leads. */
  otherTotal: number;
  value: number;
  avgDaysToWin: number | null;
  reasons: Tally[];
  stages: Tally[];
  sources: Tally[];
}

export interface LeadOptions {
  staff: NamedRef[];
  sources: NamedRef[];
  services: (NamedRef & { price: number; durationMinutes: number | null })[];
  dentists: NamedRef[];
  /** Category tabs for the treatment picker, with how many bookable treatments each holds. */
  treatmentCategories: TreatmentCategoryTab[];
}

export interface LeadTreatment extends NamedRef {
  active: boolean;
}
