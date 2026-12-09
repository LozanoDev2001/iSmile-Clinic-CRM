import { describe, expect, it } from "vitest";
import {
  granularityFor,
  formatRange,
  sumCounts,
  toBuckets,
  weekStart,
} from "@/features/dashboard/lead-buckets";

const day = (date: string, total = 0, converted = 0, terminated = 0) => ({
  date,
  total,
  converted,
  terminated,
});

function daysFrom(from: string, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return day(d.toISOString().slice(0, 10), i % 3, i % 2, i % 5 === 0 ? 1 : 0);
  });
}

describe("granularityFor", () => {
  it("shows days for 7D, weeks for 30D and 90D, months for long custom ranges", () => {
    expect(granularityFor(7)).toBe("daily");
    expect(granularityFor(30)).toBe("weekly");
    expect(granularityFor(90)).toBe("weekly");
    expect(granularityFor(366)).toBe("monthly");
  });
});

describe("weekStart", () => {
  it("returns the Monday on or before the date", () => {
    expect(weekStart("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(weekStart("2026-12-09")).toBe("2026-12-07"); // Wednesday
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // across the year
  });
});

describe("toBuckets", () => {
  const thirtyDays = daysFrom("2026-11-10", 30);

  it("keeps one point per day for daily, across the month change", () => {
    const buckets = toBuckets(thirtyDays, "daily");
    expect(buckets).toHaveLength(30);
    expect(buckets[0]).toMatchObject({ from: "2026-11-10", to: "2026-11-10" });
    expect(buckets[29]).toMatchObject({ from: "2026-12-09", to: "2026-12-09" });
  });

  it("groups Monday weeks and clips partial weeks to the period", () => {
    const buckets = toBuckets(thirtyDays, "weekly");
    // 10 Nov 2026 is a Tuesday: the first week starts that day, not the Monday before.
    expect(buckets[0]).toMatchObject({ from: "2026-11-10", to: "2026-11-15" });
    expect(buckets[1]).toMatchObject({ from: "2026-11-16", to: "2026-11-22" });
    expect(buckets[buckets.length - 1]).toMatchObject({
      from: "2026-12-07",
      to: "2026-12-09",
    });
  });

  it("groups calendar months restricted to the period", () => {
    expect(toBuckets(thirtyDays, "monthly").map((b) => [b.from, b.to])).toEqual(
      [
        ["2026-11-10", "2026-11-30"],
        ["2026-12-01", "2026-12-09"],
      ],
    );
  });

  it("never changes the period totals, whatever the grouping", () => {
    const days = daysFrom("2025-10-15", 120);
    const expected = sumCounts(days);
    for (const granularity of ["daily", "weekly", "monthly"] as const) {
      expect(sumCounts(toBuckets(days, granularity))).toEqual(expected);
    }
  });

  it("handles an empty period and a single day", () => {
    expect(toBuckets([], "weekly")).toEqual([]);
    expect(toBuckets([day("2026-12-09", 2, 1, 0)], "monthly")).toEqual([
      {
        from: "2026-12-09",
        to: "2026-12-09",
        total: 2,
        converted: 1,
        terminated: 0,
      },
    ]);
  });
});

describe("formatRange", () => {
  it("shortens shared months and years", () => {
    expect(formatRange("2026-12-09", "2026-12-09")).toBe("9 Dec 2026");
    expect(formatRange("2026-12-07", "2026-12-13")).toBe("7 – 13 Dec 2026");
    expect(formatRange("2026-11-29", "2026-12-05")).toBe("29 Nov – 5 Dec 2026");
    expect(formatRange("2026-12-28", "2027-01-03")).toBe(
      "28 Dec 2026 – 3 Jan 2027",
    );
  });
});
