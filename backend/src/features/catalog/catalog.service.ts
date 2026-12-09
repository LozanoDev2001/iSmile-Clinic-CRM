import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { BILLING_ENABLED } from "@backend/config/features";
import { assertPermission, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { mergeKeyedList, readKeyedList, type KeyedEntry } from "@backend/lib/keyed-list";
import { settingsRepository } from "@backend/features/settings/settings.repository";
import type { Prisma } from "@backend/generated/prisma/client";
import {
  MAX_TREATMENT_CATEGORIES,
  TREATMENT_PAGE_SIZE,
  UNCATEGORIZED,
  bookingUsageSchema,
  categoryChangeSchema,
  serviceIdSchema,
  serviceInputSchema,
  treatmentCategoriesSchema,
  treatmentSearchSchema,
} from "./catalog.schema";
import { catalogRepository, type TreatmentCategoryFilter } from "./catalog.repository";
import { DEFAULT_PRICE_LIST } from "./default-price-list";
import {
  DEFAULT_TREATMENT_CATEGORIES,
  type CatalogService,
  type ServiceInput,
  type ServicesTable,
  toServiceKind,
  type TreatmentCategoryTab,
  type TreatmentPage,
} from "./catalog.types";

type ServiceRow = NonNullable<Awaited<ReturnType<typeof catalogRepository.findById>>>;

const DUPLICATE_NAME = "A service with this name is already on the list.";

function fromRow(row: ServiceRow): CatalogService {
  return { ...row, price: row.price.toNumber(), kind: toServiceKind(row.kind), taxClass: row.taxClass === "vat_exempt" ? "vat_exempt" : "vatable" };
}

// Price, tax and HMO stay stored but are not sent while billing is off.
function toCatalogService(row: ServiceRow): CatalogService {
  const service = fromRow(row);
  return BILLING_ENABLED ? service : { ...service, price: 0, taxClass: "vatable", hmoCoverable: false };
}

async function assertNameFree(clinicId: string, name: string, excludeId: string | undefined, tx: TransactionClient) {
  if (await catalogRepository.nameTaken(clinicId, name, excludeId, tx)) throw Errors.conflict(DUPLICATE_NAME, { name: [DUPLICATE_NAME] });
}

// Default items keep the clinic's standard order (consultation first); the clinic's own items follow by name.
const DEFAULT_ORDER = new Map(DEFAULT_PRICE_LIST.map((s, i) => [s.code, i]));
const listPosition = (code: string) => DEFAULT_ORDER.get(code) ?? DEFAULT_PRICE_LIST.length;

/** Every item, active first; inactive ones stay listed so they can be reviewed or switched back on. */
export async function listServices(actor: AuthUser): Promise<CatalogService[]> {
  assertPermission(actor, "settings.read");
  // Medicines and products exist only to be sold at checkout, so they are hidden with billing.
  const rows = (await catalogRepository.listAll(actor.clinicId)).filter((r) => BILLING_ENABLED || toServiceKind(r.kind) === "service");
  return rows.sort((a, b) => Number(b.active) - Number(a.active) || listPosition(a.code) - listPosition(b.code)).map(toCatalogService);
}

type ServiceSummary = Pick<CatalogService, "name" | "price" | "kind" | "taxClass" | "hmoCoverable" | "durationMinutes" | "categoryKey" | "bookable" | "active">;

const summary = (data: ServiceSummary): ServiceSummary => ({
  name: data.name,
  price: data.price,
  kind: data.kind,
  taxClass: data.taxClass,
  hmoCoverable: data.hmoCoverable,
  durationMinutes: data.durationMinutes,
  categoryKey: data.categoryKey,
  bookable: data.bookable,
  active: data.active,
});

export async function createService(actor: AuthUser, input: ServiceInput): Promise<CatalogService> {
  assertPermission(actor, "settings.update");
  const data = serviceInputSchema.parse(input);
  if (!BILLING_ENABLED && data.kind !== "service") throw Errors.validation({ kind: ["Only dental services can be added."] });
  return prisma.$transaction(async (tx) => {
    if (data.active) await assertNameFree(actor.clinicId, data.name, undefined, tx);
    await assertCategory(actor.clinicId, data.categoryKey, null, tx);
    const code = `S-${randomUUID().slice(0, 8).toUpperCase()}`;
    const created = await catalogRepository.create(actor.clinicId, code, data, tx);
    await audit(
      {
        action: AUDIT_ACTIONS.SERVICE_CREATED,
        resourceType: "service",
        resourceId: created.id,
        actorId: actor.id,
        clinicId: actor.clinicId,
        metadata: summary(data),
      },
      tx,
    );
    return toCatalogService(await loadOrThrow(actor.clinicId, created.id, tx));
  });
}

async function loadOrThrow(clinicId: string, id: string, tx: TransactionClient) {
  const row = await catalogRepository.findById(clinicId, id, tx);
  if (!row) throw Errors.notFound("service");
  return row;
}

export async function updateService(actor: AuthUser, rawId: unknown, input: ServiceInput): Promise<CatalogService> {
  assertPermission(actor, "settings.update");
  const id = serviceIdSchema.parse(rawId);
  const data = serviceInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const existing = await loadOrThrow(actor.clinicId, id, tx);
    if (data.active) await assertNameFree(actor.clinicId, data.name, id, tx);
    await assertCategory(actor.clinicId, data.categoryKey, existing.categoryKey, tx);
    const before = fromRow(existing);
    if (!BILLING_ENABLED && before.kind !== "service") throw Errors.notFound("service");
    // The form has no price, tax or HMO fields while billing is off; keep the stored values.
    const written = BILLING_ENABLED ? data : { ...data, kind: before.kind, price: before.price, taxClass: before.taxClass, hmoCoverable: before.hmoCoverable };
    await catalogRepository.update(id, written, tx);
    await audit(
      {
        action: AUDIT_ACTIONS.SERVICE_UPDATED,
        resourceType: "service",
        resourceId: id,
        actorId: actor.id,
        clinicId: actor.clinicId,
        before: summary(before),
        metadata: summary(written),
      },
      tx,
    );
    return toCatalogService(await loadOrThrow(actor.clinicId, id, tx));
  });
}

/** Writes the default price list for a clinic: missing items are added, existing ones reset to their default price and settings. Custom items and categories stay. */
export async function applyDefaultPriceList(clinicId: string, tx: TransactionClient): Promise<{ added: number; updated: number }> {
  let added = 0;
  for (const { code, categoryKey, ...data } of DEFAULT_PRICE_LIST) {
    // An active item with the same name wins, so a restore never creates a duplicate name.
    const existing = (await catalogRepository.findActiveByName(clinicId, data.name, tx)) ?? (await catalogRepository.findByCode(clinicId, code, tx));
    if (existing) await catalogRepository.restore(existing.id, data, tx);
    else {
      await catalogRepository.create(clinicId, code, { ...data, categoryKey }, tx);
      added += 1;
    }
  }
  return { added, updated: DEFAULT_PRICE_LIST.length - added };
}

export async function restoreDefaultPriceList(actor: AuthUser): Promise<{ added: number; updated: number }> {
  assertPermission(actor, "settings.update");
  // Restoring resets prices, which are hidden while billing is off.
  if (!BILLING_ENABLED) throw Errors.notFound("page");
  return prisma.$transaction(async (tx) => {
    const result = await applyDefaultPriceList(actor.clinicId, tx);
    await audit({ action: AUDIT_ACTIONS.SERVICE_DEFAULTS_RESTORED, resourceType: "service", actorId: actor.id, clinicId: actor.clinicId, metadata: result }, tx);
    return result;
  });
}

// ─── Treatment categories ───────────────────────────────────────────────────

/** The clinic's treatment categories from clinics.settings, or the starting list until one is saved. */
export const treatmentCategoriesFrom = (settings: unknown): KeyedEntry[] =>
  readKeyedList((settings as { catalog?: { categories?: unknown } } | null)?.catalog?.categories, DEFAULT_TREATMENT_CATEGORIES);

export async function loadTreatmentCategories(clinicId: string, tx: TransactionClient = prisma): Promise<KeyedEntry[]> {
  const clinic = await settingsRepository.findClinicSettings(clinicId, tx);
  if (!clinic) throw Errors.notFound("clinic");
  return treatmentCategoriesFrom(clinic.settings);
}

export async function getTreatmentCategories(actor: AuthUser): Promise<KeyedEntry[]> {
  assertPermission(actor, "settings.read");
  return loadTreatmentCategories(actor.clinicId);
}

/** Categories can be renamed or switched off but never removed, since treatments are filed under them. */
export async function updateTreatmentCategories(actor: AuthUser, input: unknown): Promise<KeyedEntry[]> {
  assertPermission(actor, "settings.update");
  const entries = treatmentCategoriesSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const clinic = await settingsRepository.findClinicSettings(actor.clinicId, tx);
    if (!clinic) throw Errors.notFound("clinic");
    const before = treatmentCategoriesFrom(clinic.settings);
    const next = mergeKeyedList(before, entries, "categories");
    await settingsRepository.setSettingsField(actor.clinicId, clinic.settings, "catalog", "categories", next as unknown as Prisma.InputJsonValue, tx);
    await audit(
      { action: AUDIT_ACTIONS.TREATMENT_CATEGORIES_UPDATED, resourceType: "clinic", resourceId: actor.clinicId, actorId: actor.id, clinicId: actor.clinicId, before: { categories: before }, metadata: { categories: next } },
      tx,
    );
    return next;
  });
}

function assertLabelFree(list: KeyedEntry[], label: string, exceptKey?: string) {
  if (list.some((c) => c.key !== exceptKey && c.label.toLowerCase() === label.toLowerCase())) {
    throw Errors.validation({ label: ["Each service category needs a different name"] });
  }
}

/** The list after one change; a category can only be deleted once nothing is filed under it, switched-off services included. */
async function changedCategories(clinicId: string, list: KeyedEntry[], change: z.output<typeof categoryChangeSchema>, tx: TransactionClient): Promise<KeyedEntry[]> {
  if (change.type === "add") {
    if (list.length >= MAX_TREATMENT_CATEGORIES) throw Errors.validation({ label: [`Keep the list to ${MAX_TREATMENT_CATEGORIES} categories`] });
    assertLabelFree(list, change.label);
    return mergeKeyedList(list, [...list, { label: change.label, active: true }], "categories");
  }
  const index = list.findIndex((c) => c.key === change.key);
  if (index < 0) throw Errors.notFound("category");
  const set = (patch: Partial<KeyedEntry>) => list.map((c, i) => (i === index ? { ...c, ...patch } : c));
  switch (change.type) {
    case "rename":
      assertLabelFree(list, change.label, change.key);
      return set({ label: change.label });
    case "active":
      return set({ active: change.active });
    case "move": {
      const target = index + (change.direction === "up" ? -1 : 1);
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    }
    case "delete": {
      const filed = (await catalogRepository.idsInCategory(clinicId, change.key, tx)).length;
      if (filed) {
        const message = `Move or delete its ${filed} ${filed === 1 ? "service" : "services"} first.`;
        throw Errors.validation({ key: [message] }, message);
      }
      return list.filter((c) => c.key !== change.key);
    }
  }
}

/** One change to the categories, saved straight away; switching a category off keeps each service's own setting. */
export async function changeTreatmentCategory(actor: AuthUser, input: unknown): Promise<KeyedEntry[]> {
  assertPermission(actor, "settings.update");
  const change = categoryChangeSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const clinic = await settingsRepository.findClinicSettings(actor.clinicId, tx);
    if (!clinic) throw Errors.notFound("clinic");
    const before = treatmentCategoriesFrom(clinic.settings);
    const next = await changedCategories(actor.clinicId, before, change, tx);
    await settingsRepository.setSettingsField(actor.clinicId, clinic.settings, "catalog", "categories", next as unknown as Prisma.InputJsonValue, tx);
    await audit(
      { action: AUDIT_ACTIONS.TREATMENT_CATEGORIES_UPDATED, resourceType: "clinic", resourceId: actor.clinicId, actorId: actor.id, clinicId: actor.clinicId, before: { categories: before }, metadata: { change, categories: next } },
      tx,
    );
    return next;
  });
}

/** Switches one dental service on or off; existing bookings are never changed. */
export async function setServiceActive(actor: AuthUser, rawId: unknown, rawActive: unknown): Promise<void> {
  assertPermission(actor, "settings.update");
  const id = serviceIdSchema.parse(rawId);
  const active = z.boolean().parse(rawActive);
  await prisma.$transaction(async (tx) => {
    const existing = await loadOrThrow(actor.clinicId, id, tx);
    if (!BILLING_ENABLED && toServiceKind(existing.kind) !== "service") throw Errors.notFound("service");
    if (existing.active === active) return;
    if (active) await assertNameFree(actor.clinicId, existing.name, id, tx);
    if (active && BILLING_ENABLED && existing.price.toNumber() <= 0) throw Errors.validation({ price: ["Enter a price above ₱0 before making it active."] });
    await catalogRepository.setActive(id, active, tx);
    await audit(
      { action: AUDIT_ACTIONS.SERVICE_UPDATED, resourceType: "service", resourceId: id, actorId: actor.id, clinicId: actor.clinicId, before: { active: existing.active }, metadata: { active } },
      tx,
    );
  });
}

/** How many upcoming bookings a switch-off would leave in place, so staff can confirm first. */
export async function countUpcomingBookings(actor: AuthUser, input: unknown): Promise<number> {
  assertPermission(actor, "settings.update");
  const usage = bookingUsageSchema.parse(input);
  const ids = "serviceId" in usage ? [usage.serviceId] : (await catalogRepository.idsInCategory(actor.clinicId, usage.categoryKey)).map((s) => s.id);
  return catalogRepository.upcomingBookings(actor.clinicId, ids, new Date());
}

/** Everything the Services table shows: categories in order and dental services with their assigned dentists; no price, tax or HMO data. */
export async function getServicesTable(actor: AuthUser): Promise<ServicesTable> {
  const [services, categories, assignments] = await Promise.all([listServices(actor), getTreatmentCategories(actor), catalogRepository.assignedDentists(actor.clinicId)]);
  const dentists = new Map<string, string[]>();
  for (const a of assignments) dentists.set(a.serviceId, [...(dentists.get(a.serviceId) ?? []), a.profile.user.fullName]);
  return {
    categories,
    services: services
      .filter((s) => s.kind === "service")
      .map((s) => ({ id: s.id, name: s.name, description: s.description, kind: s.kind, durationMinutes: s.durationMinutes, categoryKey: s.categoryKey, bookable: s.bookable, active: s.active, dentists: dentists.get(s.id) ?? [] })),
  };
}

/** Keys of switched-off categories; their services cannot be booked or offered by Mia. */
export async function offCategoryKeys(clinicId: string, tx: TransactionClient = prisma): Promise<Set<string>> {
  return new Set((await loadTreatmentCategories(clinicId, tx)).filter((c) => !c.active).map((c) => c.key));
}

/** Active dental services the clinic offers, in category order then list order; those under a switched-off category are left out. */
export async function offeredServices(clinicId: string) {
  const [services, categories] = await Promise.all([catalogRepository.listActive(clinicId), loadTreatmentCategories(clinicId)]);
  const position = new Map(categories.map((c, i) => [c.key, i]));
  const off = new Set(categories.filter((c) => !c.active).map((c) => c.key));
  const rank = (key: string | null) => position.get(key ?? "") ?? categories.length;
  return services
    .filter((s) => s.kind === "service" && !(s.categoryKey && off.has(s.categoryKey)))
    .sort((a, b) => rank(a.categoryKey) - rank(b.categoryKey) || listPosition(a.code) - listPosition(b.code) || a.name.localeCompare(b.name));
}

/** A category must be on the list and switched on, unless the treatment already had it. */
async function assertCategory(clinicId: string, key: string | null, previous: string | null, tx: TransactionClient) {
  if (!key || key === previous) return;
  const entry = (await loadTreatmentCategories(clinicId, tx)).find((c) => c.key === key);
  if (!entry?.active) throw Errors.validation({ categoryKey: ["Choose a category from the list"] });
}

// ─── Treatment picker ───────────────────────────────────────────────────────
// Callers check their own permission first; leads and clinical profiles both use the picker.

/** Tabs for each switched-on category, plus "Uncategorized" for treatments not filed under one of them, with counts from the database. */
export async function treatmentCategoryTabs(clinicId: string): Promise<TreatmentCategoryTab[]> {
  const [categories, counts] = await Promise.all([loadTreatmentCategories(clinicId), catalogRepository.categoryCounts(clinicId)]);
  const active = categories.filter((c) => c.active);
  const countOf = new Map(counts.map((c) => [c.categoryKey, c._count]));
  const filed = new Set(active.map((c) => c.key));
  const uncategorized = counts.filter((c) => !c.categoryKey || !filed.has(c.categoryKey)).reduce((n, c) => n + c._count, 0);
  return [
    ...active.map((c) => ({ key: c.key, label: c.label, count: countOf.get(c.key) ?? 0 })),
    ...(uncategorized ? [{ key: UNCATEGORIZED, label: "Uncategorized", count: uncategorized }] : []),
  ];
}

/** One page of bookable treatments, searched and filtered in the database so the full price list never has to be sent. */
export async function searchTreatmentPage(clinicId: string, rawQuery: unknown): Promise<TreatmentPage> {
  const { q, category, page } = treatmentSearchSchema.parse(rawQuery);
  let filter: TreatmentCategoryFilter = null;
  if (category === UNCATEGORIZED) filter = { uncategorizedBesides: (await loadTreatmentCategories(clinicId)).filter((c) => c.active).map((c) => c.key) };
  else if (category !== "all") filter = { key: category };
  const rows = await catalogRepository.searchTreatments(clinicId, { q, category: filter, skip: page * TREATMENT_PAGE_SIZE, take: TREATMENT_PAGE_SIZE + 1 });
  return { items: rows.slice(0, TREATMENT_PAGE_SIZE).map((r) => ({ id: r.id, name: r.name })), hasMore: rows.length > TREATMENT_PAGE_SIZE };
}
