"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { getLeadAssessment, saveAssessment } from "./assessment.service";
import type { AssessmentForm, SaveMode } from "./assessment.schema";
import type { LeadAssessmentDetail } from "./assessment.types";

export async function saveAssessmentAction(patientId: string, input: unknown, mode: SaveMode, expectedVersion: number | null, form: AssessmentForm | null): Promise<ActionResult<{ version: number }>> {
  return runAction(
    async () => {
      const saved = await saveAssessment(await requireAuth(), patientId, input, mode, expectedVersion, form);
      revalidatePath("/patients", "layout");
      return saved;
    },
    mode === "complete" ? "Assessment saved as completed." : "Assessment saved as a draft.",
  );
}

export async function getLeadAssessmentAction(leadId: string): Promise<ActionResult<LeadAssessmentDetail | null>> {
  return runAction(async () => getLeadAssessment(await requireAuth(), leadId));
}
