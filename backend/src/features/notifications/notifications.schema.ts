import { z } from "zod";
import { NOTIFICATION_CATEGORIES } from "./notifications.types";

export const PAGE_SIZE = 20;
const MAX_IDS = 100;

/** "<ms since epoch>.<uuid>": the last item of the previous page. */
const cursorSchema = z.string().regex(/^\d{1,15}\.[0-9a-f-]{36}$/);

export const listQuerySchema = z.object({
  status: z.enum(["all", "unread", "archived"]).catch("all"),
  category: z.enum(NOTIFICATION_CATEGORIES).optional().catch(undefined),
  cursor: cursorSchema.optional().catch(undefined),
  limit: z.coerce.number().int().min(1).max(50).catch(PAGE_SIZE),
});
export type ListQuery = Partial<z.input<typeof listQuerySchema>>;

export const idsSchema = z.array(z.uuid()).min(1).max(MAX_IDS);
export const idSchema = z.uuid();
export const markReadSchema = z.union([z.literal("all"), idsSchema]);
export const archiveSchema = z.object({ ids: idsSchema, archived: z.boolean() });
export type ArchiveInput = z.input<typeof archiveSchema>;

export const preferenceSchema = z.object({
  category: z.enum(NOTIFICATION_CATEGORIES),
  inApp: z.boolean(),
  email: z.boolean(),
});
export type PreferenceInput = z.input<typeof preferenceSchema>;
