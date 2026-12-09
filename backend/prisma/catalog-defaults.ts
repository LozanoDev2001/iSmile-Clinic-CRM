// Brings a clinic's categories, specialties and price list up to the current defaults without overwriting anything staff chose.
import type { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_TREATMENT_CATEGORIES } from "../src/features/catalog/catalog.types";
import { DEFAULT_SPECIALTIES } from "../src/features/providers/providers.types";
import { DEFAULT_DRAFT_SERVICES, DEFAULT_PRICE_LIST } from "../src/features/catalog/default-price-list";

interface Entry {
  key: string;
  label: string;
  active: boolean;
}

/** Labels the earlier default list used; a category still carrying one was never renamed by staff. */
const PREVIOUS_LABELS: Record<string, string> = {
  general_dentistry: "General dentistry",
  cosmetic_dentistry: "Cosmetic dentistry",
  orthodontics: "Orthodontics",
  pediatric_dentistry: "Pediatric dentistry",
  endodontics: "Endodontics",
  oral_surgery: "Oral surgery",
  diagnostics: "Diagnostics",
};
/** Retired from the defaults: a general dentist's work is filed by procedure, not by the dentist's title. */
const RETIRED = "general_dentistry";

export interface CatalogSyncResult {
  /** Lists stored in the clinic's settings for the first time, so they are the clinic's own data rather than code defaults. */
  listsSaved: number;
  specialtiesAdded: number;
  categoriesAdded: number;
  categoriesRenamed: number;
  servicesFiled: number;
  medicinesRetyped: number;
  draftsAdded: number;
}

function isEntry(value: unknown): value is Entry {
  const e = value as Entry;
  return typeof e?.key === "string" && typeof e.label === "string" && typeof e.active === "boolean";
}

/** Updates a saved category list; a clinic still on the defaults needs nothing, as it reads the new defaults directly. */
function syncCategories(saved: Entry[]) {
  let renamed = 0;
  const next = saved.map((e) => {
    const latest = DEFAULT_TREATMENT_CATEGORIES.find((d) => d.key === e.key);
    if (e.key === RETIRED && e.label === PREVIOUS_LABELS[RETIRED] && e.active) {
      renamed += 1;
      return { ...e, active: false };
    }
    if (latest && PREVIOUS_LABELS[e.key] === e.label && latest.label !== e.label) {
      renamed += 1;
      return { ...e, label: latest.label };
    }
    return e;
  });
  const known = new Set(next.map((e) => e.key));
  const added = DEFAULT_TREATMENT_CATEGORIES.filter((d) => !known.has(d.key));
  return { list: [...next, ...added], added: added.length, renamed };
}

export async function syncCatalogDefaults(prisma: PrismaClient, clinicId: string): Promise<CatalogSyncResult> {
  return prisma.$transaction(async (tx) => {
    const result: CatalogSyncResult = { listsSaved: 0, specialtiesAdded: 0, categoriesAdded: 0, categoriesRenamed: 0, servicesFiled: 0, medicinesRetyped: 0, draftsAdded: 0 };

    const clinic = await tx.clinic.findUniqueOrThrow({ where: { id: clinicId }, select: { settings: true } });
    const settings = (clinic.settings ?? {}) as Record<string, unknown>;
    const section = (name: string) => (typeof settings[name] === "object" && settings[name] !== null ? settings[name] : {}) as Record<string, unknown>;
    const catalog = section("catalog");
    const clinical = section("clinical");
    let categories: Entry[] = DEFAULT_TREATMENT_CATEGORIES;
    let specialties: Entry[] = DEFAULT_SPECIALTIES;
    let changed = false;

    if (Array.isArray(catalog.categories) && catalog.categories.every(isEntry)) {
      const { list, added, renamed } = syncCategories(catalog.categories);
      categories = list;
      changed = added + renamed > 0;
      result.categoriesAdded = added;
      result.categoriesRenamed = renamed;
    } else {
      result.listsSaved += 1;
      changed = true;
    }
    if (Array.isArray(clinical.specialties) && clinical.specialties.every(isEntry)) {
      // New recognised specialties are appended; entries staff renamed or switched off stay as they are.
      const known = new Set(clinical.specialties.map((e) => e.key));
      const added = DEFAULT_SPECIALTIES.filter((d) => !known.has(d.key));
      specialties = [...clinical.specialties, ...added];
      result.specialtiesAdded = added.length;
      if (added.length) changed = true;
    } else {
      result.listsSaved += 1;
      changed = true;
    }
    if (changed) {
      const next = { ...settings, catalog: { ...catalog, categories }, clinical: { ...clinical, specialties } };
      await tx.clinic.update({ where: { id: clinicId }, data: { settings: next as unknown as Prisma.InputJsonValue } });
    }

    // Standard items are filed under their suggested category only while staff have not filed them elsewhere.
    for (const d of DEFAULT_PRICE_LIST) {
      if (d.categoryKey) {
        const filed = await tx.service.updateMany({ where: { clinicId, code: d.code, OR: [{ categoryKey: null }, { categoryKey: RETIRED }] }, data: { categoryKey: d.categoryKey } });
        result.servicesFiled += filed.count;
      }
      if (d.kind === "medicine") {
        const retyped = await tx.service.updateMany({ where: { clinicId, code: d.code, kind: "product" }, data: { kind: "medicine" } });
        result.medicinesRetyped += retyped.count;
      }
    }

    // Suggested services arrive switched off, unpriced and unassigned; a name already on the list (any status) is never added twice.
    for (const s of DEFAULT_DRAFT_SERVICES) {
      const exists = await tx.service.count({ where: { clinicId, OR: [{ code: s.code }, { name: s.name }] } });
      if (exists) continue;
      await tx.service.create({
        data: { clinicId, code: s.code, name: s.name, kind: "service", categoryKey: s.categoryKey, durationMinutes: s.durationMinutes, price: 0, hmoCoverable: false, bookable: true, active: false },
      });
      result.draftsAdded += 1;
    }

    if (Object.values(result).some((n) => n > 0)) {
      await tx.auditLog.create({ data: { clinicId, actorId: null, action: "service.defaults_synced", entityType: "clinic", entityId: clinicId, afterData: { ...result } } });
    }
    return result;
  });
}
