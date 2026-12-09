"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { checkPatientImport, importPatients } from "./import.service";
import type { ImportCheck, ImportOutcome, ImportPatientsInput } from "./import.types";

export async function checkPatientImportAction(input: ImportPatientsInput): Promise<ActionResult<ImportCheck>> {
  return runAction(async () => checkPatientImport(await requireAuth(), input));
}

export async function importPatientsAction(input: ImportPatientsInput): Promise<ActionResult<ImportOutcome>> {
  return runAction(async () => {
    const outcome = await importPatients(await requireAuth(), input);
    revalidatePath("/patients", "layout");
    return outcome;
  }, "Patients imported.");
}
