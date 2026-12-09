"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { addTreatments, cancelTreatment, reassignTreatment, transferPrimaryDentist } from "./care-team.service";
import type { AddTreatmentsInput, CancelTreatmentInput, ReassignTreatmentInput, TransferPrimaryInput } from "./care-team.types";

export async function transferPrimaryDentistAction(input: TransferPrimaryInput): Promise<ActionResult<void>> {
  return runAction(async () => {
    await transferPrimaryDentist(await requireAuth(), input);
    revalidatePath("/patients", "layout");
  }, "Primary attending dentist changed.");
}

export async function addTreatmentsAction(input: AddTreatmentsInput): Promise<ActionResult<void>> {
  return runAction(async () => {
    await addTreatments(await requireAuth(), input);
    revalidatePath("/patients", "layout");
  }, "Services added.");
}

export async function reassignTreatmentAction(input: ReassignTreatmentInput): Promise<ActionResult<{ upcomingWithPrevious: number }>> {
  return runAction(async () => {
    const result = await reassignTreatment(await requireAuth(), input);
    revalidatePath("/patients", "layout");
    return result;
  }, "Treating dentist updated.");
}

export async function cancelTreatmentAction(input: CancelTreatmentInput): Promise<ActionResult<void>> {
  return runAction(async () => {
    await cancelTreatment(await requireAuth(), input);
    revalidatePath("/patients", "layout");
  }, "Service cancelled.");
}
