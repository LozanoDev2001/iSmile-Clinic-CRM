"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { saveAssessment } from "./assessment.service";
import type { SaveMode } from "./assessment.schema";

export async function saveAssessmentAction(patientId: string, input: unknown, mode: SaveMode, expectedVersion: number | null): Promise<ActionResult<{ version: number }>> {
  return runAction(
    async () => {
      const saved = await saveAssessment(await requireAuth(), patientId, input, mode, expectedVersion);
      revalidatePath("/patients", "layout");
      return saved;
    },
    mode === "complete" ? "Assessment saved as completed." : "Assessment saved as a draft.",
  );
}
