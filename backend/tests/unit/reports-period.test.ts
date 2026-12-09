import { describe, expect, it } from "vitest";
import { chartBuckets, chartUnit, compareRange, monthBuckets, resolveRange, weekBuckets } from "@backend/features/reports/reports.period";

// Thursday 26 November 2026.
const TODAY = "2026-11-26";

describe("resolveRange", () => {
  it.each([
    ["today", { from: "2026-11-26", to: "2026-11-26" }],
    ["yesterday", { from: "2026-11-25", to: "2026-11-25" }],
    ["this_week", { from: "2026-11-23", to: "2026-11-29" }],
    ["last_week", { from: "2026-11-16", to: "2026-11-22" }],
    ["this_month", { from: "2026-11-01", to: "2026-11-30" }],
    ["last_month", { from: "2026-10-01", to: "2026-10-31" }],
    ["this_quarter", { from: "2026-10-01", to: "2026-12-31" }],
    ["this_year", { from: "2026-01-01", to: "2026-12-31" }],
  ] as const)("%s", (preset, expected) => {
    expect(resolveRange(preset, TODAY)).toEqual(expected);
  });

  it("uses a valid custom range and falls back to this month for an invalid one", () => {
    expect(resolveRange("custom", TODAY, { from: "2026-11-03", to: "2026-11-09" })).toEqual({ from: "2026-11-03", to: "2026-11-09" });
    expect(resolveRange("custom", TODAY, { from: "2026-11-09", to: "2026-11-03" })).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });
});

describe("compareRange", () => {
  it("compares calendar months with the whole month before, even when lengths differ", () => {
    expect(compareRange({ from: "2026-03-01", to: "2026-03-31" }, "this_month", "previous_period")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });

  it("compares other ranges with the same number of days just before", () => {
    expect(compareRange({ from: "2026-11-23", to: "2026-11-29" }, "this_week", "previous_period")).toEqual({ from: "2026-11-16", to: "2026-11-22" });
    expect(compareRange({ from: "2026-11-03", to: "2026-11-09" }, "custom", "previous_period")).toEqual({ from: "2026-10-27", to: "2026-11-02" });
  });

  it("compares with the same dates a year earlier", () => {
    expect(compareRange({ from: "2026-11-01", to: "2026-11-30" }, "this_month", "previous_year")).toEqual({ from: "2025-11-01", to: "2025-11-30" });
  });
});

describe("buckets", () => {
  it("charts a month or less by week and anything longer by month", () => {
    expect(chartUnit({ from: "2026-11-01", to: "2026-11-30" })).toBe("week");
    expect(chartUnit({ from: "2026-10-01", to: "2026-12-31" })).toBe("month");
    expect(chartBuckets({ from: "2026-10-01", to: "2026-12-31" }).map((b) => b.key)).toEqual(["2026-10-01", "2026-11-01", "2026-12-01"]);
  });

  it("splits a month into Monday-to-Sunday weeks cut at the month's edges", () => {
    const weeks = weekBuckets({ from: "2026-11-01", to: "2026-11-30" });
    expect(weeks[0]).toEqual({ key: "2026-10-26", from: "2026-11-01", to: "2026-11-01" });
    expect(weeks.at(-1)).toEqual({ key: "2026-11-30", from: "2026-11-30", to: "2026-11-30" });
    expect(weeks).toHaveLength(6);
  });

  it("covers a year in twelve months, cutting the first and last at the edges", () => {
    expect(monthBuckets({ from: "2026-01-01", to: "2026-12-31" }).map((b) => b.key)).toEqual(Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}-01`));
    expect(monthBuckets({ from: "2026-11-15", to: "2026-12-20" })).toEqual([
      { key: "2026-11-01", from: "2026-11-15", to: "2026-11-30" },
      { key: "2026-12-01", from: "2026-12-01", to: "2026-12-20" },
    ]);
  });
});
