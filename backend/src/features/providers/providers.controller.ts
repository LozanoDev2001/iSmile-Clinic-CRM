"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { listAssignableServices, previewClinicalProfileImpact, saveClinicalProfile, updatePositions, updateSpecialties } from "./providers.service";
import type { AffectedAppointment, AssignableService, ClinicalProfileInput, Specialty } from "./providers.types";
import { removeScheduleOverride, saveScheduleOverride, saveWeeklyHours, type RemoveOverrideInput, type ScheduleOverrideInput, type WeeklyHoursInput } from "./schedule.service";

const TEAM_PATH = "/settings/team";

// Hours are edited from Team & roles and, for one's own schedule, from My profile.
function revalidateSchedulePages() {
  revalidatePath(TEAM_PATH);
  revalidatePath("/profile");
}

export async function previewClinicalProfileImpactAction(input: ClinicalProfileInput): Promise<ActionResult<AffectedAppointment[]>> {
  return runAction(async () => previewClinicalProfileImpact(await requireAuth(), input));
}

export async function saveClinicalProfileAction(input: ClinicalProfileInput): Promise<ActionResult> {
  return runAction(async () => {
    await saveClinicalProfile(await requireAuth(), input);
    revalidatePath("/", "layout");
    return undefined;
  }, "Clinical profile saved.");
}

export async function updateSpecialtiesAction(input: { key?: string; label: string; active: boolean }[]): Promise<ActionResult<Specialty[]>> {
  return runAction(async () => {
    const list = await updateSpecialties(await requireAuth(), input);
    revalidatePath(TEAM_PATH);
    return list;
  }, "Specialties saved.");
}

export async function updatePositionsAction(input: { key?: string; label: string; active: boolean }[]): Promise<ActionResult<Specialty[]>> {
  return runAction(async () => {
    const list = await updatePositions(await requireAuth(), input);
    // Positions order and label the public dentist pages too.
    revalidatePath("/", "layout");
    return list;
  }, "Positions saved.");
}

export async function saveWeeklyHoursAction(input: WeeklyHoursInput): Promise<ActionResult> {
  return runAction(async () => {
    await saveWeeklyHours(await requireAuth(), input);
    revalidateSchedulePages();
    return undefined;
  }, "Working hours saved.");
}

export async function saveScheduleOverrideAction(input: ScheduleOverrideInput): Promise<ActionResult> {
  return runAction(async () => {
    await saveScheduleOverride(await requireAuth(), input);
    revalidateSchedulePages();
    return undefined;
  }, "Day saved.");
}

export async function removeScheduleOverrideAction(input: RemoveOverrideInput): Promise<ActionResult> {
  return runAction(async () => {
    await removeScheduleOverride(await requireAuth(), input);
    revalidateSchedulePages();
    return undefined;
  }, "Back to the usual hours for that day.");
}

export async function listAssignableServicesAction(): Promise<ActionResult<{ services: AssignableService[]; categories: Specialty[] }>> {
  return runAction(async () => listAssignableServices(await requireAuth()));
}
