/** Treatment areas are derived, never stored: the distinct service categories of a dentist's assigned dental services. */
export const UNCATEGORIZED_AREA = "uncategorized";

/** Category keys covered by these services, in the clinic's category order; uncategorized ones come last. */
export function treatmentAreaKeys(services: readonly { categoryKey: string | null }[], categoryOrder: readonly string[]): string[] {
  const keys = new Set(services.map((s) => (s.categoryKey && categoryOrder.includes(s.categoryKey) ? s.categoryKey : UNCATEGORIZED_AREA)));
  return [...categoryOrder.filter((k) => keys.has(k)), ...(keys.has(UNCATEGORIZED_AREA) ? [UNCATEGORIZED_AREA] : [])];
}

/** Labels for those areas from the clinic's category list. */
export function treatmentAreaLabels(services: readonly { categoryKey: string | null }[], categories: readonly { key: string; label: string }[]): string[] {
  const label = new Map(categories.map((c) => [c.key, c.label]));
  return treatmentAreaKeys(services, categories.map((c) => c.key)).map((k) => label.get(k) ?? "Uncategorized");
}
