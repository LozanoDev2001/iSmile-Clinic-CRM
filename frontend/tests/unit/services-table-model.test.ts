import { describe, expect, it } from "vitest";
import type { ServicesTableRow } from "@backend/features/catalog/catalog.types";
import type { KeyedEntry } from "@backend/lib/keyed-list";
import { formatDuration, groupServices, matchParts, visibleGroups } from "@/features/settings/services-table-model";

const category = (key: string, label: string, active = true): KeyedEntry => ({ key, label, active });
const service = (id: string, name: string, categoryKey: string | null, patch: Partial<ServicesTableRow> = {}): ServicesTableRow => ({
  id,
  name,
  description: null,
  kind: "service",
  durationMinutes: 30,
  categoryKey,
  bookable: true,
  active: true,
  dentists: [],
  ...patch,
});

const categories = [category("diagnostics", "Diagnostics & Imaging"), category("ortho", "Orthodontics", false), category("empty", "Implant Dentistry")];
const services = [
  service("1", "Panoramic X-ray", "diagnostics", { dentists: ["Dr. Reyes", "Dr. Lim"] }),
  service("2", "Periapical X-ray", "diagnostics", { active: false, dentists: ["Dr. Reyes"] }),
  service("3", "Braces adjustment", "ortho"),
  service("4", "Braces", null),
];
const groups = groupServices(categories, services);

describe("groupServices", () => {
  it("keeps the category order and puts services outside every category last, under Uncategorized", () => {
    expect(groups.map((g) => [g.key, g.services.map((s) => s.id)])).toEqual([
      ["diagnostics", ["1", "2"]],
      ["ortho", ["3"]],
      ["empty", []],
      ["uncategorized", ["4"]],
    ]);
  });

  it("leaves Uncategorized out when nothing is in it", () => {
    expect(groupServices(categories, services.slice(0, 3)).map((g) => g.key)).not.toContain("uncategorized");
  });
});

describe("visibleGroups", () => {
  it("shows every category with all its services, on and off, counting every service and dentist", () => {
    const shown = visibleGroups(groups, "");
    expect(shown.map((g) => [g.key, g.services.map((s) => s.id)])).toEqual([
      ["diagnostics", ["1", "2"]],
      ["ortho", ["3"]],
      ["empty", []],
      ["uncategorized", ["4"]],
    ]);
    expect(shown[0]).toMatchObject({ total: 2, dentistCount: 2 });
  });

  it("a service match keeps only matching services and opens the category; a category match keeps all", () => {
    const byService = visibleGroups(groups, "x-ray");
    expect(byService.map((g) => [g.key, g.services.length, g.matchedByService])).toEqual([["diagnostics", 2, true]]);
    const byCategory = visibleGroups(groups, "ORTHO");
    expect(byCategory.map((g) => [g.key, g.services.length, g.matchedByService])).toEqual([["ortho", 1, false]]);
  });
});

describe("formatting", () => {
  it("writes durations as minutes and hours", () => {
    expect([30, 60, 90, 0, null].map(formatDuration)).toEqual(["30 min", "1 hr", "1 hr 30 min", "—", "—"]);
  });

  it("splits text around every case-insensitive match", () => {
    expect(matchParts("Panoramic X-ray", "x-RAY")).toEqual([
      { text: "Panoramic ", match: false },
      { text: "X-ray", match: true },
    ]);
  });
});
