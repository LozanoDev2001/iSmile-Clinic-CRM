import type { z } from "zod";
import type { Condition, EndReason, FindingStatus, findingInputSchema } from "./dental-chart.schema";
import type { Surface } from "./teeth";

export type FindingInput = z.input<typeof findingInputSchema>;

/** What the chart colours a tooth by; the worst-first order lives in the service. */
export type ToothState = "healthy" | "treated" | "crown" | "implant" | "planned" | "attention" | "extracted";

/** A condition or treatment on a tooth, from a chart finding or a treatment-plan item. */
export interface ToothMark {
  condition: Condition | "treated";
  status: FindingStatus;
  surfaces: Surface[];
  /** Service name for plan items; null for findings. */
  label: string | null;
}

export interface ToothSummary {
  state: ToothState;
  marks: ToothMark[];
}

/** Charted teeth only; a tooth missing from the map is healthy. */
export type DentalChartData = Record<string, ToothSummary>;

export interface ToothFindingEntry {
  id: string;
  condition: Condition;
  status: FindingStatus;
  surfaces: Surface[];
  diagnosis: string | null;
  notes: string | null;
  recordedBy: string | null;
  recordedAt: Date;
  endedAt: Date | null;
  endedBy: string | null;
  endReason: EndReason | null;
}

export interface ToothTreatmentEntry {
  id: string;
  service: string;
  done: boolean;
  /** Visit date when done. */
  doneAt: Date | null;
  dentist: string | null;
}

export interface ToothDetail {
  tooth: string;
  summary: ToothSummary;
  /** Newest first, including closed ones, so the drawer doubles as the audit trail. */
  findings: ToothFindingEntry[];
  treatments: ToothTreatmentEntry[];
  files: {
    id: string;
    filename: string;
    mimeType: string;
    uploadedAt: Date;
    uploadedBy: string | null;
  }[];
}
