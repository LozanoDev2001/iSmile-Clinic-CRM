import "server-only";
import { Errors } from "@backend/lib/errors/app-error";
import { readKeyedList, type KeyedEntry } from "@backend/lib/keyed-list";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import { catalogRepository } from "./catalog.repository";
import { DEFAULT_TREATMENT_CATEGORIES } from "./catalog.types";
import { DEFAULT_PRICE_LIST } from "./default-price-list";

// Default items keep the clinic's standard order (consultation first); the clinic's own items follow by name.
const DEFAULT_ORDER = new Map(DEFAULT_PRICE_LIST.map((s, i) => [s.code, i]));
export const listPosition = (code: string) => DEFAULT_ORDER.get(code) ?? DEFAULT_PRICE_LIST.length;

/** The clinic's treatment categories from clinics.settings, or the starting list until one is saved. */
export const treatmentCategoriesFrom = (settings: unknown): KeyedEntry[] =>
  readKeyedList((settings as { catalog?: { categories?: unknown } } | null)?.catalog?.categories, DEFAULT_TREATMENT_CATEGORIES);

export async function loadTreatmentCategories(clinicId: string, tx: TransactionClient = prisma): Promise<KeyedEntry[]> {
  const clinic = await settingsRepository.findClinicSettings(clinicId, tx);
  if (!clinic) throw Errors.notFound("clinic");
  return treatmentCategoriesFrom(clinic.settings);
}

/** Active dental services the clinic offers, in category order then list order; those under a switched-off category are left out. */
export async function offeredServices(clinicId: string) {
  const [services, categories] = await Promise.all([catalogRepository.listActive(clinicId), loadTreatmentCategories(clinicId)]);
  return offeredFrom(services, categories);
}

/** The offered subset of active catalog rows, ordered as offeredServices() describes. */
export function offeredFrom<T extends { code: string; name: string; kind: string; categoryKey: string | null }>(services: T[], categories: KeyedEntry[]): T[] {
  const position = new Map(categories.map((c, i) => [c.key, i]));
  const off = new Set(categories.filter((c) => !c.active).map((c) => c.key));
  const rank = (key: string | null) => position.get(key ?? "") ?? categories.length;
  return services
    .filter((s) => s.kind === "service" && !(s.categoryKey && off.has(s.categoryKey)))
    .sort((a, b) => rank(a.categoryKey) - rank(b.categoryKey) || listPosition(a.code) - listPosition(b.code) || a.name.localeCompare(b.name));
}
