import { UNCATEGORIZED } from "@backend/features/catalog/catalog.schema";
import type { ServicesTableRow } from "@backend/features/catalog/catalog.types";
import type { KeyedEntry } from "@backend/lib/keyed-list";

export interface ServiceGroup {
  /** Category key, or UNCATEGORIZED for services outside every known category. */
  key: string;
  /** null for the fixed Uncategorized group, which can't be renamed, switched off, moved or deleted. */
  category: KeyedEntry | null;
  services: ServicesTableRow[];
}

export interface VisibleGroup extends ServiceGroup {
  /** Shown because some of its services match the search, so it opens to show them. */
  matchedByService: boolean;
  /** All its services and their distinct dentists, whatever the search shows. */
  total: number;
  dentistCount: number;
}

/** Categories in the clinic's order with their services; Uncategorized comes last and only when something is in it. */
export function groupServices(categories: KeyedEntry[], services: ServicesTableRow[]): ServiceGroup[] {
  const known = new Set(categories.map((c) => c.key));
  const groups = categories.map((c) => ({ key: c.key, category: c, services: services.filter((s) => s.categoryKey === c.key) }));
  const loose = services.filter((s) => !s.categoryKey || !known.has(s.categoryKey));
  return loose.length ? [...groups, { key: UNCATEGORIZED, category: null, services: loose }] : groups;
}

export const groupLabel = (group: ServiceGroup) => group.category?.label ?? "Uncategorized";

/** Applies the search: a category name match keeps all its services, a service match keeps only matching ones. */
export function visibleGroups(groups: ServiceGroup[], query: string): VisibleGroup[] {
  const q = query.trim().toLowerCase();
  return groups.flatMap((group): VisibleGroup[] => {
    const whole = { ...group, total: group.services.length, dentistCount: groupDentists(group) };
    const services = group.services;
    if (!q || groupLabel(group).toLowerCase().includes(q)) return [{ ...whole, services, matchedByService: false }];
    const hits = services.filter((s) => s.name.toLowerCase().includes(q));
    return hits.length ? [{ ...whole, services: hits, matchedByService: true }] : [];
  });
}

/** "30 min", "1 hr", "1 hr 30 min"; a dash when no length is set. */
export function formatDuration(minutes: number | null): string {
  if (!minutes) return "—";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} hr` : "", rest ? `${rest} min` : ""].filter(Boolean).join(" ");
}

/** Splits text around case-insensitive matches of the query, for highlighting. */
export function matchParts(text: string, query: string): { text: string; match: boolean }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [{ text, match: false }];
  const parts: { text: string; match: boolean }[] = [];
  const lower = text.toLowerCase();
  let from = 0;
  for (let at = lower.indexOf(q); at !== -1; at = lower.indexOf(q, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false });
    parts.push({ text: text.slice(at, at + q.length), match: true });
    from = at + q.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts;
}

/** Distinct dentists who perform any service in the group. */
export function groupDentists(group: ServiceGroup): number {
  return new Set(group.services.flatMap((s) => s.dentists)).size;
}
