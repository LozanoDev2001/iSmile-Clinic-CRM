import { describe, expect, it } from "vitest";
import {
  customRangeError,
  periodHref,
  samePeriod,
} from "@/features/dashboard/period";

const today = "2026-12-09";

describe("periodHref", () => {
  it("builds the same URLs as the desktop filter", () => {
    expect(periodHref({ kind: "preset", days: 30 })).toBe("/dashboard?kpi=30");
    expect(
      periodHref({ kind: "custom", from: "2026-11-01", to: "2026-12-09" }),
    ).toBe("/dashboard?kpi=custom&from=2026-11-01&to=2026-12-09");
  });
});

describe("samePeriod", () => {
  it("compares presets by days and custom ranges by dates", () => {
    expect(
      samePeriod({ kind: "preset", days: 30 }, { kind: "preset", days: 30 }),
    ).toBe(true);
    expect(
      samePeriod({ kind: "preset", days: 30 }, { kind: "preset", days: 90 }),
    ).toBe(false);
    expect(
      samePeriod(
        { kind: "custom", from: "2026-11-01", to: today },
        { kind: "custom", from: "2026-11-01", to: today },
      ),
    ).toBe(true);
    expect(
      samePeriod(
        { kind: "custom", from: "2026-11-10", to: today },
        { kind: "preset", days: 30 },
      ),
    ).toBe(false);
  });
});

describe("customRangeError", () => {
  it("accepts a complete, ordered range up to today", () => {
    expect(customRangeError("2026-11-01", today, today)).toBeNull();
    expect(customRangeError(today, today, today)).toBeNull();
  });

  it("explains each refusal instead of changing the dates", () => {
    expect(customRangeError("", today, today)).toMatch(/start date/);
    expect(customRangeError("2026-11-01", "", today)).toMatch(/end date/);
    expect(customRangeError("2026-11-01", "2026-12-10", today)).toMatch(
      /future/,
    );
    expect(customRangeError("2026-12-05", "2026-12-01", today)).toMatch(
      /before the start/,
    );
  });

  it("allows up to 366 days inclusive, like the server", () => {
    expect(customRangeError("2025-12-09", today, today)).toBeNull(); // 366 days
    expect(customRangeError("2025-12-08", today, today)).toMatch(
      /up to 366 days/,
    );
  });
});
