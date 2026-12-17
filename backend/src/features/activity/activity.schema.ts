import { z } from "zod";
import { ROLES } from "@backend/config/permissions";
import { ACTIVITY_ACTIONS, ACTIVITY_MODULE_KEYS } from "./activity-catalog";

export const ACTIVITY_PAGE_SIZES = [10, 25, 50, 100] as const;
export const ACTIVITY_STATUSES = ["succeeded", "failed"] as const;
export const ACTIVITY_SORTS = ["newest", "oldest"] as const;
export const DEFAULT_ACTIVITY_PAGE_SIZE = 25;

const date = z.union([z.literal(""), z.iso.date()]).optional();
const optional = <T extends z.ZodType>(schema: T) => z.union([z.literal(""), schema]).optional();

/** Activity history filters, as they arrive from the page URL; anything unknown is ignored. */
export const activityQuerySchema = z.object({
  user: optional(z.uuid()).catch(undefined),
  role: optional(z.enum(ROLES)).catch(undefined),
  module: optional(z.enum(ACTIVITY_MODULE_KEYS)).catch(undefined),
  action: optional(z.string().refine((a) => a in ACTIVITY_ACTIONS)).catch(undefined),
  status: optional(z.enum(ACTIVITY_STATUSES)).catch(undefined),
  from: date.catch(undefined),
  to: date.catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  sort: z.enum(ACTIVITY_SORTS).catch("newest").default("newest"),
  page: z.coerce.number().int().min(1).max(100_000).catch(1).default(1),
  pageSize: z.coerce
    .number()
    .refine((n) => (ACTIVITY_PAGE_SIZES as readonly number[]).includes(n))
    .catch(DEFAULT_ACTIVITY_PAGE_SIZE)
    .default(DEFAULT_ACTIVITY_PAGE_SIZE),
});

export type ActivityQuery = z.infer<typeof activityQuerySchema>;

export const activityIdSchema = z.string().regex(/^\d{1,19}$/, "Unknown activity.");
