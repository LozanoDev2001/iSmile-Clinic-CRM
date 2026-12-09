"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { endFinding, recordFinding } from "./dental-chart.service";
import type { EndReason } from "./dental-chart.schema";
import type { FindingInput } from "./dental-chart.types";

export async function recordFindingAction(patientId: string, input: FindingInput): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const created = await recordFinding(await requireAuth(), patientId, input);
    revalidatePath("/patients", "layout");
    return created;
  }, "Saved to the dental chart.");
}

export async function endFindingAction(patientId: string, findingId: string, reason: EndReason): Promise<ActionResult<null>> {
  return runAction(
    async () => {
      await endFinding(await requireAuth(), patientId, { findingId, reason });
      revalidatePath("/patients", "layout");
      return null;
    },
    reason === "completed" ? "Marked as done." : reason === "resolved" ? "Marked as resolved." : "Removed as entered in error.",
  );
}
