import { z } from "zod";

export const IMPORT_MAX_ROWS = 500;

export const IMPORT_CELL_MAX = 255;

const cell = z.string().max(IMPORT_CELL_MAX).optional().default("");

export const importRowSchema = z.object({
  fullName: cell,
  phone: cell,
  email: cell,
  dob: cell,
  sex: cell,
  address: cell,
});

export const importPatientsSchema = z.object({
  rows: z
    .array(importRowSchema)
    .min(1, "The file has no patient rows.")
    .max(IMPORT_MAX_ROWS, `Import at most ${IMPORT_MAX_ROWS} patients at a time. Split the file and import it in parts.`),
});
