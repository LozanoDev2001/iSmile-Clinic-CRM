import { z } from "zod";
import { SURFACES, isPrimary, isTooth, surfacesFor } from "./teeth";

export const CONDITIONS = ["caries", "fracture", "filling", "root_canal", "crown", "implant", "missing", "extracted"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const FINDING_STATUSES = ["existing", "planned", "completed"] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

/** Conditions recorded on surfaces; the rest apply to the whole tooth. */
export const SURFACE_CONDITIONS: readonly Condition[] = ["caries", "fracture", "filling"];
/** Things found on examination, never planned or done as treatment. */
export const OBSERVED_CONDITIONS: readonly Condition[] = ["caries", "fracture", "missing"];

export const END_REASONS = ["completed", "resolved", "error"] as const;
export type EndReason = (typeof END_REASONS)[number];

export const toothSchema = z.string().refine(isTooth, "Choose a valid tooth (FDI number).");
const findingIdSchema = z.uuid("Invalid finding identifier");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => v || null);

export const findingInputSchema = z
  .object({
    tooth: toothSchema,
    condition: z.enum(CONDITIONS, {
      error: "Choose the condition or treatment.",
    }),
    status: z.enum(FINDING_STATUSES, { error: "Choose the status." }),
    surfaces: z.array(z.enum(SURFACES)).max(5).default([]),
    diagnosis: optionalText(300),
    notes: optionalText(2000),
  })
  .superRefine((v, ctx) => {
    if (OBSERVED_CONDITIONS.includes(v.condition) && v.status !== "existing")
      ctx.addIssue({
        code: "custom",
        path: ["status"],
        message: "This is recorded as found on examination.",
      });
    if (v.condition === "implant" && isPrimary(v.tooth))
      ctx.addIssue({
        code: "custom",
        path: ["condition"],
        message: "Implants aren't placed on primary teeth.",
      });
    if (!SURFACE_CONDITIONS.includes(v.condition)) {
      if (v.surfaces.length)
        ctx.addIssue({
          code: "custom",
          path: ["surfaces"],
          message: "This applies to the whole tooth; clear the surfaces.",
        });
      return;
    }
    if (!v.surfaces.length)
      ctx.addIssue({
        code: "custom",
        path: ["surfaces"],
        message: "Choose at least one surface.",
      });
    const allowed = surfacesFor(v.tooth);
    if (v.surfaces.some((s) => !allowed.includes(s)))
      ctx.addIssue({
        code: "custom",
        path: ["surfaces"],
        message: "That surface doesn't apply to this tooth.",
      });
  })
  .transform((v) => ({ ...v, surfaces: [...new Set(v.surfaces)] }));

export const endFindingSchema = z.object({
  findingId: findingIdSchema,
  reason: z.enum(END_REASONS, { error: "Choose why this finding is closed." }),
});
