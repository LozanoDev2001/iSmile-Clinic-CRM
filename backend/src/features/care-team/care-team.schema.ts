import { z } from "zod";
import { requestedTreatmentsSchema } from "@backend/features/patients/patient.schema";

const id = z.uuid();
const nullableId = z.union([z.uuid(), z.literal(""), z.null()]).transform((v) => v || null);
const reason = z.string().trim().min(3, "Give a short reason").max(255, "Use at most 255 characters");

/** `expectedCurrentId` is who the screen showed, so a change made meanwhile is caught instead of overwritten. */
export const transferPrimarySchema = z.object({ patientId: id, dentistId: nullableId, expectedCurrentId: nullableId, reason });

export const addTreatmentsSchema = z.object({ patientId: id, treatments: requestedTreatmentsSchema.min(1, "Add at least one service") });

/** The reason is required only when a dentist is replaced or removed; first assignments need none. */
export const reassignTreatmentSchema = z.object({
  itemId: id,
  dentistId: nullableId,
  expectedDentistId: nullableId,
  reason: z.union([reason, z.literal(""), z.null()]).transform((v) => v || null),
});

export const cancelTreatmentSchema = z.object({ itemId: id, reason });
