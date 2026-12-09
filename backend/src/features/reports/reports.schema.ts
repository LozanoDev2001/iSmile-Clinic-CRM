import { z } from "zod";
import { PAYMENT_METHODS } from "@backend/features/billing/billing.schema";

export const RANGE_PRESETS = ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_quarter", "this_year", "custom"] as const;
export const COMPARE_MODES = ["previous_period", "previous_year"] as const;
/** Longest custom range, so one report can't scan years of records. */
export const MAX_RANGE_DAYS = 731;

const date = z.iso.date();
const optionalId = z.uuid().optional().catch(undefined);

export const monthQuerySchema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional().catch(undefined) });

/** Report filters from the URL; anything malformed falls back to its default rather than failing the page. */
export const reportFiltersSchema = z.object({
  range: z.enum(RANGE_PRESETS).catch("this_month"),
  from: date.optional().catch(undefined),
  to: date.optional().catch(undefined),
  compare: z.enum(COMPARE_MODES).catch("previous_period"),
  dentist: optionalId,
  service: optionalId,
  source: optionalId,
  method: z.enum(PAYMENT_METHODS).optional().catch(undefined),
});

export const ANALYTICS_SPANS = ["7d", "30d", "90d", "1y", "custom"] as const;
export const ANALYTICS_CHARTS = ["leads", "opportunities", "funnel", "source", "city", "tier", "active", "payer", "production", "treated"] as const;
/** Charts built from invoices and HMO coverage; hidden while billing is off. */
export const BILLING_ANALYTICS_CHARTS: readonly string[] = ["payer", "production"];

/** Patient analytics view from the URL; anything malformed falls back to the last 7 days of leads. */
export const analyticsQuerySchema = z.object({
  span: z.enum(ANALYTICS_SPANS).catch("7d"),
  from: date.optional().catch(undefined),
  to: date.optional().catch(undefined),
  chart: z.enum(ANALYTICS_CHARTS).catch("leads"),
});

export const COO_COMPARES = ["previous_month", "previous_year"] as const;

export const cooQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional().catch(undefined),
  compare: z.enum(COO_COMPARES).catch("previous_month"),
});

export const CONSULTANT_SPANS = ["7d", "30d", "90d", "custom"] as const;

export const consultantQuerySchema = z.object({
  span: z.enum(CONSULTANT_SPANS).catch("30d"),
  from: date.optional().catch(undefined),
  to: date.optional().catch(undefined),
});
