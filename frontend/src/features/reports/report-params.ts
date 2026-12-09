import { methodLabel } from "@/features/billing/format";
import type { RangePreset, ReportFilterOptions, ReportFilters } from "@backend/features/reports/reports.types";

/** Report filters as they travel in the URL. */
export type ReportParams = Record<string, string | undefined>;

export const RANGE_LABELS: Record<RangePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
  this_quarter: "This quarter",
  this_year: "This year",
  custom: "Custom range",
};

export const FILTER_KEYS = ["range", "from", "to", "compare", "dentist", "service", "source", "method"] as const;

/** A /reports URL keeping the current filters, with some changed; empty values are dropped. */
export function reportsHref(params: ReportParams, changes: ReportParams = {}) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...changes })) if (v) search.set(k, v);
  const qs = search.toString();
  return qs ? `/reports?${qs}` : "/reports";
}

/** The Overview filters that narrow the figures, by name ("Dentist: Dr Cruz"), for the PDF header. */
export function appliedFilterLabels(filters: ReportFilters, options: ReportFilterOptions) {
  const nameOf = (list: { id: string; name: string }[], id?: string) => list.find((o) => o.id === id)?.name;
  const named: [string, string | undefined][] = [
    ["Dentist", nameOf(options.dentists, filters.dentist)],
    ["Treatment", nameOf(options.services, filters.service)],
    ["Source", nameOf(options.sources, filters.source)],
    ["Payment method", filters.method && methodLabel(filters.method)],
  ];
  return named.flatMap(([label, value]) => (value ? [`${label}: ${value}`] : []));
}

/** Just the filter keys, for links and exports that must use the same filters as the page. */
export const filterParams = (params: ReportParams): ReportParams => Object.fromEntries(FILTER_KEYS.flatMap((k) => (params[k] ? [[k, params[k]]] : [])));
