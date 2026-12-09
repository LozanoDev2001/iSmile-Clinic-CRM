import { z } from "zod";
import { DENTIST_REPORTS } from "./dentist-reports.types";

export const KPI_WINDOWS = ["7", "30", "90"] as const;
export const DEFAULT_KPI_WINDOW = "30";
/** Longest custom range, so one request can't scan years of data. */
export const MAX_CUSTOM_KPI_DAYS = 366;

const optionalDate = z.iso.date().optional().catch(undefined);

/** Unknown windows fall back to 30 days, so a hand-edited URL still renders; from/to set a custom range. */
export const kpiQuerySchema = z.object({
  days: z.enum(KPI_WINDOWS).catch(DEFAULT_KPI_WINDOW).transform(Number),
  from: optionalDate,
  to: optionalDate,
});

/** Longest range the dentist schedule loads at once: a month view of whole weeks. */
export const MAX_SCHEDULE_DAYS = 42;
const MS_PER_DAY = 86_400_000;

export const scheduleQuerySchema = z
  .object({ date: z.iso.date(), from: z.iso.date(), to: z.iso.date() })
  .refine((q) => q.from <= q.date && q.date <= q.to && (Date.parse(q.to) - Date.parse(q.from)) / MS_PER_DAY < MAX_SCHEDULE_DAYS, { message: "Choose a valid schedule range" });

export const dentistReportQuerySchema = z.object({
  report: z.enum(DENTIST_REPORTS),
  date: z.iso.date().optional().catch(undefined),
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional()
    .catch(undefined),
});
