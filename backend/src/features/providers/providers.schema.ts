import { z } from "zod";
import { idSchema } from "@backend/features/users/user.schema";
import { entryKeySchema, keyedListInputSchema } from "@backend/lib/keyed-list";
import { DESIGNATIONS, MAX_PROVIDER_SERVICES, MAX_QUALIFICATIONS } from "./providers.types";

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((v) => v || null);

const MAX_SPECIALTIES = 40;

export const specialtiesSchema = keyedListInputSchema("specialty", MAX_SPECIALTIES);

export const saveClinicalProfileSchema = z.object({
  userId: idSchema,
  bookable: z.boolean(),
  designation: z.enum(DESIGNATIONS).nullish().transform((v) => v ?? null),
  qualifications: optionalText(MAX_QUALIFICATIONS, "Keep qualifications under 2,000 characters"),
  primarySpecialty: entryKeySchema.nullish().transform((v) => v ?? null),
  serviceIds: z.array(idSchema).max(MAX_PROVIDER_SERVICES),
  clearLegacyAreas: z.boolean().default(false),
  confirmImpact: z.boolean().default(false),
})
  .refine((v) => v.designation !== "specialist" || !!v.primarySpecialty, { message: "Choose the recognised specialty.", path: ["primarySpecialty"] })
  // Only specialists carry a recognised specialty.
  .transform((v) => ({ ...v, primarySpecialty: v.designation === "specialist" ? v.primarySpecialty : null }));
