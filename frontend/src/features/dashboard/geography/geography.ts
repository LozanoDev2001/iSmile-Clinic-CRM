import type { GeographyLocation } from "@backend/features/dashboard/dashboard.types";

/** The map box; the loading placeholder uses the same size so nothing jumps when the map arrives. */
export const MAP_BOX = "relative h-[440px] overflow-hidden rounded-[18px] @min-[640px]:h-[500px] @min-[980px]:h-[560px]";

export const GEO_FILTERS = ["all", "inside", "outside"] as const;
export type GeoFilter = (typeof GEO_FILTERS)[number];

/** A location as the map and ranking use it: its PSGC code as id, and a short label for the map. */
export interface MapPlace extends GeographyLocation {
  id: string;
  label: string;
}

export const COLORS = {
  inside: "#1D5296",
  insideInk: "#0E2A47",
  insideSoft: "#DCEAFB",
  visited: "rgba(29,82,150,.55)",
  noVisit: "rgba(29,82,150,.14)",
  outside: "#E8890C",
  /** Map pins: orange body, blue ring round the count. */
  pin: "#FFAA24",
  pinDeep: "#E8890C",
  outsideInk: "#6B3B00",
  outsideSoft: "#FDE3BD",
  unknown: "#9AA6B6",
  /** Open leads, not patients yet. */
  lead: "#7C5CD6",
  ink: "#0E2A47",
  muted: "#46566B",
  soft: "#5E6B7E",
  backdrop: "#EEF2F7",
  ncr: "#FFFFFF",
  edge: "#DDE3EB",
} as const;

/** "Antipolo City" reads as "Antipolo" on the map; Quezon City keeps its name. */
const shortName = (name: string) => (name === "Quezon City" ? name : name.replace(/ City$/, ""));

export const toPlaces = (locations: GeographyLocation[]): MapPlace[] => locations.map((l) => ({ ...l, id: l.psgc, label: shortName(l.name) }));

export const inFilter = (filter: GeoFilter, place: { inside: boolean }) => filter === "all" || (filter === "inside") === place.inside;

export const formatCount = (n: number) => n.toLocaleString("en-PH");

export const shareText = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : "0%");

/** Whole-percent change, or null when there is nothing safe to compare against. */
export const growth = (now: number, previous: number | null) => (previous ? Math.round(((now - previous) / previous) * 100) : null);
