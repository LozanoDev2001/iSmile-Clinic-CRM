import { z } from "zod";
import { BILLING_ENABLED } from "@backend/config/features";
import { MAX_DURATION, MIN_DURATION } from "../appointments/appointment.schema";
import { MAX_LABEL_LENGTH, entryKeySchema, keyedListInputSchema } from "@backend/lib/keyed-list";

export const SERVICE_KINDS = ["service", "medicine", "product"] as const;
/** VAT-able prices include VAT when the clinic is VAT-registered; VAT-exempt items never carry VAT. */
export const TAX_CLASSES = ["vatable", "vat_exempt"] as const;

const MAX_PRICE = 10_000_000;
const MAX_DESCRIPTION = 1000;

export const serviceIdSchema = z.uuid("Invalid service identifier");

export const SERVICE_DURATION_STEP = 15;

const pesoAmount = (message: string) =>
  z.coerce
    .number({ error: message })
    .min(0, message)
    .max(MAX_PRICE, "That price is too high.")
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Use at most 2 decimal places.");

export const serviceInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .transform((v) => v.replace(/\s+/g, " "))
      .pipe(z.string().min(3, "Type the service or item name.").max(120)),
    description: z
      .string()
      .trim()
      .max(MAX_DESCRIPTION, "Keep the description under 1,000 characters.")
      .nullish()
      .transform((v) => v || null),
    price: pesoAmount("Enter a price of ₱0 or more."),
    kind: z.enum(SERVICE_KINDS),
    taxClass: z.enum(TAX_CLASSES).default("vatable"),
    hmoCoverable: z.boolean(),
    durationMinutes: z.coerce.number().int().min(0).max(MAX_DURATION),
    categoryKey: entryKeySchema.nullish().transform((v) => v ?? null),
    bookable: z.boolean().default(true),
    active: z.boolean().default(true),
  })
  .refine((v) => v.kind !== "service" || (v.durationMinutes >= MIN_DURATION && v.durationMinutes % SERVICE_DURATION_STEP === 0), {
    message: "Choose how long this service takes.",
    path: ["durationMinutes"],
  })
  // Drafts can wait for a price; anything offered to patients needs one. Prices are hidden while billing is off.
  .refine((v) => !BILLING_ENABLED || !v.active || v.price > 0, { message: "Enter a price above ₱0 before making it active.", path: ["price"] })
  // Medicines and products are not booked or filed as treatments, so they carry no duration or category.
  .transform((v) => {
    const isService = v.kind === "service";
    return {
      ...v,
      durationMinutes: isService ? v.durationMinutes : null,
      categoryKey: isService ? v.categoryKey : null,
      bookable: isService && v.bookable,
    };
  });

export const MAX_TREATMENT_CATEGORIES = 40;
export const treatmentCategoriesSchema = keyedListInputSchema("category", MAX_TREATMENT_CATEGORIES);

const categoryLabel = z.string().trim().min(2, "Name the category").max(MAX_LABEL_LENGTH, "Category name is too long");

/** One change to the category list, saved as soon as it is made. */
export const categoryChangeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("add"), label: categoryLabel }),
  z.object({ type: z.literal("rename"), key: entryKeySchema, label: categoryLabel }),
  z.object({ type: z.literal("active"), key: entryKeySchema, active: z.boolean() }),
  z.object({ type: z.literal("move"), key: entryKeySchema, direction: z.enum(["up", "down"]) }),
  z.object({ type: z.literal("delete"), key: entryKeySchema }),
]);
export type CategoryChange = z.input<typeof categoryChangeSchema>;

/** What a switch-off would affect: one category's services or one service. */
export const bookingUsageSchema = z.union([z.object({ categoryKey: entryKeySchema }), z.object({ serviceId: serviceIdSchema })]);
export type BookingUsageInput = z.input<typeof bookingUsageSchema>;

export const UNCATEGORIZED = "uncategorized";
export const TREATMENT_PAGE_SIZE = 50;
const MAX_TREATMENT_PAGES = 1000;

/** One page of the treatment picker: a name fragment, a category tab ("all", a key or "uncategorized") and a page number. */
export const treatmentSearchSchema = z.object({
  q: z.string().trim().max(80).default(""),
  category: z.string().max(40).default("all"),
  page: z.number().int().min(0).max(MAX_TREATMENT_PAGES).default(0),
});
