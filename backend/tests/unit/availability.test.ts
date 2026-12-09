import { describe, expect, it } from "vitest";
import { fitsWithin, validDay, workingIntervals, type WeeklyHours } from "@backend/features/providers/availability";

const MONDAY = "2030-01-07";
const open = { day: "Mon" as const, closed: false, open: "09:00", close: "18:00" };
const week = (monday: { start: number; end: number }[]): WeeklyHours => [monday, [], [], [], [], [], []];

describe("workingIntervals", () => {
  it("uses clinic hours only when the dentist has no own schedule", () => {
    expect(workingIntervals(open, null, undefined, MONDAY)).toEqual([{ start: 540, end: 1080 }]);
  });

  it("never falls back to clinic hours on an explicitly non-working day", () => {
    expect(workingIntervals(open, week([]), undefined, MONDAY)).toEqual([]);
  });

  it("keeps breaks and clips the dentist's hours to clinic hours", () => {
    const hours = week([{ start: 480, end: 720 }, { start: 780, end: 1140 }]);
    expect(workingIntervals(open, hours, undefined, MONDAY)).toEqual([{ start: 540, end: 720 }, { start: 780, end: 1080 }]);
  });

  it("lets a date change replace the weekly day, but never opens a closed clinic", () => {
    expect(workingIntervals(open, week([]), [{ start: 600, end: 720 }], MONDAY)).toEqual([{ start: 600, end: 720 }]);
    expect(workingIntervals(open, null, [], MONDAY)).toEqual([]);
    expect(workingIntervals({ ...open, closed: true }, null, [{ start: 600, end: 720 }], MONDAY)).toEqual([]);
  });
});

describe("fitsWithin", () => {
  it("requires the whole visit inside one period", () => {
    const working = [{ start: 540, end: 720 }, { start: 780, end: 1080 }];
    expect(fitsWithin(working, 660, 720)).toBe(true);
    expect(fitsWithin(working, 690, 750)).toBe(false);
  });
});

describe("validDay", () => {
  it("sorts periods and rejects overlaps, off-grid times and inverted periods", () => {
    expect(validDay([{ start: 780, end: 1020 }, { start: 540, end: 720 }])).toEqual([{ start: 540, end: 720 }, { start: 780, end: 1020 }]);
    expect(validDay([{ start: 540, end: 720 }, { start: 700, end: 800 }])).toBeNull();
    expect(validDay([{ start: 541, end: 720 }])).toBeNull();
    expect(validDay([{ start: 720, end: 540 }])).toBeNull();
  });
});
