import type { z } from "zod";
import type { importPatientsSchema, importRowSchema } from "./import.schema";

export type ImportRowInput = z.input<typeof importRowSchema>;
export type ImportPatientsInput = z.input<typeof importPatientsSchema>;

export type ImportRowStatus = "ready" | "duplicate" | "invalid";

export interface ImportRowResult {
  /** 1-based position in the uploaded rows. */
  row: number;
  status: ImportRowStatus;
  /** Why a row is skipped; empty for ready rows. */
  reason: string;
  fullName: string;
  phone: string | null;
  dob: string | null;
  /** Set when clean-up changed how the name is written. */
  originalName: string | null;
}

export interface ImportCheck {
  rows: ImportRowResult[];
  counts: Record<ImportRowStatus, number>;
}

export interface ImportOutcome {
  imported: number;
  skipped: number;
}
