"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "@backend/lib/api/response";
import { requireAuth } from "@backend/lib/authorization";
import { BILLING_ENABLED } from "@backend/config/features";
import type { BookingUsageInput, CategoryChange } from "./catalog.schema";
import { changeTreatmentCategory, countUpcomingBookings, createService, restoreDefaultPriceList, setServiceActive, updateService, updateTreatmentCategories } from "./catalog.service";
import type { KeyedEntry, KeyedListInput } from "@backend/lib/keyed-list";
import type { CatalogService, ServiceInput } from "./catalog.types";

// The price list also feeds the "Services offered" list on the clinic profile.
const revalidateSettings = () => revalidatePath("/settings", "layout");

export async function createServiceAction(input: ServiceInput): Promise<ActionResult<CatalogService>> {
  return runAction(async () => {
    const service = await createService(await requireAuth(), input);
    revalidateSettings();
    return service;
  }, BILLING_ENABLED ? "Added to the price list. New invoices use it now." : "Service added.");
}

export async function updateServiceAction(id: string, input: ServiceInput): Promise<ActionResult<CatalogService>> {
  return runAction(async () => {
    const service = await updateService(await requireAuth(), id, input);
    revalidateSettings();
    return service;
  }, BILLING_ENABLED ? "Service updated. New invoices use the new price." : "Service updated.");
}

export async function restoreDefaultPriceListAction(): Promise<ActionResult<{ added: number; updated: number }>> {
  return runAction(async () => {
    const result = await restoreDefaultPriceList(await requireAuth());
    revalidateSettings();
    return result;
  }, "Default price list restored. Your own added items were kept.");
}

export async function updateTreatmentCategoriesAction(input: KeyedListInput): Promise<ActionResult<KeyedEntry[]>> {
  return runAction(async () => {
    const list = await updateTreatmentCategories(await requireAuth(), input);
    revalidateSettings();
    return list;
  }, "Categories saved.");
}

// The Services table saves each change as it is made, so these return no success message.
export async function changeTreatmentCategoryAction(change: CategoryChange): Promise<ActionResult<KeyedEntry[]>> {
  return runAction(async () => {
    const list = await changeTreatmentCategory(await requireAuth(), change);
    revalidateSettings();
    return list;
  });
}

export async function setServiceActiveAction(id: string, active: boolean): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    await setServiceActive(await requireAuth(), id, active);
    revalidateSettings();
    return undefined;
  });
}

export async function countUpcomingBookingsAction(usage: BookingUsageInput): Promise<ActionResult<number>> {
  return runAction(async () => countUpcomingBookings(await requireAuth(), usage));
}
