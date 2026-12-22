import { z } from "zod";
import { ACCESS_LEVELS, MODULE_KEYS } from "@backend/config/access";
import { ROLES } from "@backend/config/permissions";
import { emailSchema } from "@backend/features/auth/login.schema";
import { DESIGNATIONS, MAX_CREDENTIALS, MAX_PROVIDER_SERVICES } from "@backend/features/providers/providers.types";
import { entryKeySchema } from "@backend/lib/keyed-list";

export const idSchema = z.uuid("Invalid identifier");

const jobTitleSchema = z
  .string()
  .trim()
  .max(120, "Job title is too long")
  .nullish()
  .transform((v) => v || null);

export const inviteUserSchema = z
  .object({
    name: z.string().trim().min(2, "Name is too short").max(255, "Name is too long"),
    email: emailSchema,
    role: z.enum(ROLES, "Select a role"),
    jobTitle: jobTitleSchema,
    /** Clinical setup for a new dentist; ignored for other roles. */
    designation: z.enum(DESIGNATIONS).nullish().transform((v) => v ?? null),
    primarySpecialty: entryKeySchema.nullish().transform((v) => v ?? null),
    position: entryKeySchema.nullish().transform((v) => v ?? null),
    credentials: z.string().trim().max(MAX_CREDENTIALS, "Keep credentials under 120 characters").nullish().transform((v) => v || null),
    serviceIds: z.array(idSchema).max(MAX_PROVIDER_SERVICES, `Choose at most ${MAX_PROVIDER_SERVICES} services`).default([]),
  })
  .refine((v) => v.role !== "DENTIST" || v.designation !== "specialist" || !!v.primarySpecialty, { message: "Choose the recognised specialty.", path: ["primarySpecialty"] })
  .transform((v) => ({ ...v, primarySpecialty: v.designation === "specialist" ? v.primarySpecialty : null }));

export const setUserActiveSchema = z.object({
  userId: idSchema,
  active: z.boolean(),
  confirmImpact: z.boolean().default(false),
});

export const memberIdSchema = z.object({ userId: idSchema });

const accessListSchema = z
  .array(
    z.object({
      module: z.enum(MODULE_KEYS as [string, ...string[]]),
      level: z.enum(ACCESS_LEVELS),
      tabs: z.array(z.string().max(40)).max(10).default([]),
    }),
  )
  .max(MODULE_KEYS.length);

export const updateMemberSchema = z.object({
  userId: idSchema,
  role: z.enum(ROLES, "Select a role"),
  jobTitle: jobTitleSchema,
  confirmImpact: z.boolean().default(false),
  access: accessListSchema,
  /** What the editor loaded; a mismatch means someone else saved in between. */
  expected: z.object({ role: z.enum(ROLES), jobTitle: jobTitleSchema, access: accessListSchema }).optional(),
});

export const TEAM_PAGE_SIZE = 30;
export const MEMBER_FILTERS = ["ALL", "ACTIVE", "INVITED", "DEACTIVATED"] as const;

export const teamSearchSchema = z.object({
  q: z.string().trim().max(80).default(""),
  status: z.enum(MEMBER_FILTERS).default("ALL"),
  page: z.number().int().min(0).max(1000).default(0),
});

export const ACCESS_LOG_PAGE_SIZE = 25;
export const ACCESS_LOG_TYPES = ["all", "invitations", "roles", "permissions", "status", "sign_in", "policies", "clinical"] as const;

/** Filters arrive from the URL, so unreadable values fall back to "no filter" instead of failing the page. */
export const accessLogQuerySchema = z.object({
  type: z.enum(ACCESS_LOG_TYPES).catch("all"),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  after: z
    .string()
    .regex(/^\d{1,19}$/)
    .optional(),
});
