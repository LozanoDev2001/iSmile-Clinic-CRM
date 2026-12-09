import { addDays, addMonths, weekdayOf } from "@backend/config/clinic";
import type { ChartUnit, CompareMode, RangePreset } from "./reports.types";

/** A reporting period of clinic-local calendar days, both ends included (YYYY-MM-DD). */
export interface DateRange {
  from: string;
  to: string;
}

export interface Bucket extends DateRange {
  key: string;
}

const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;

export const daysIn = (r: DateRange) => Math.round((Date.parse(r.to) - Date.parse(r.from)) / MS_PER_DAY) + 1;

const mondayOf = (date: string) => addDays(date, -((weekdayOf(date) + 6) % DAYS_PER_WEEK));
const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
const monthEnd = (date: string) => addDays(addMonths(monthStart(date), 1), -1);
/** The longest period (a whole month) whose revenue chart shows weekly bars. */
const WEEKLY_UP_TO_DAYS = 31;
const quarterStart = (date: string) => `${date.slice(0, 4)}-${String(Math.floor((Number(date.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;

/** The days a preset covers on `today`; "custom" uses the given dates. */
export function resolveRange(preset: RangePreset, today: string, custom?: Partial<DateRange>): DateRange {
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const day = addDays(today, -1);
      return { from: day, to: day };
    }
    case "this_week": {
      const from = mondayOf(today);
      return { from, to: addDays(from, DAYS_PER_WEEK - 1) };
    }
    case "last_week": {
      const from = addDays(mondayOf(today), -DAYS_PER_WEEK);
      return { from, to: addDays(from, DAYS_PER_WEEK - 1) };
    }
    case "this_month":
      return { from: monthStart(today), to: monthEnd(today) };
    case "last_month": {
      const from = addMonths(monthStart(today), -1);
      return { from, to: monthEnd(from) };
    }
    case "this_quarter": {
      const from = quarterStart(today);
      return { from, to: addDays(addMonths(from, 3), -1) };
    }
    case "this_year":
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
    case "custom":
      return custom?.from && custom.to && custom.from <= custom.to ? { from: custom.from, to: custom.to } : { from: monthStart(today), to: monthEnd(today) };
  }
}

/** Whole calendar months (or weeks, quarters, years) compare with the unit before; other ranges with the same number of days before. */
export function compareRange(range: DateRange, preset: RangePreset, mode: CompareMode): DateRange {
  if (mode === "previous_year") return { from: addMonths(range.from, -12), to: addMonths(range.to, -12) };
  const months = preset === "this_month" || preset === "last_month" ? 1 : preset === "this_quarter" ? 3 : preset === "this_year" ? 12 : 0;
  if (months) {
    const from = addMonths(range.from, -months);
    return { from, to: addDays(addMonths(from, months), -1) };
  }
  const days = daysIn(range);
  return { from: addDays(range.from, -days), to: addDays(range.from, -1) };
}

/** Monday-to-Sunday weeks covering the range, the first and last cut at its edges. */
export function weekBuckets(range: DateRange): Bucket[] {
  const buckets: Bucket[] = [];
  for (let start = mondayOf(range.from); start <= range.to; start = addDays(start, DAYS_PER_WEEK)) {
    const end = addDays(start, DAYS_PER_WEEK - 1);
    buckets.push({ key: start, from: start < range.from ? range.from : start, to: end > range.to ? range.to : end });
  }
  return buckets;
}

/** Bar size for the revenue chart: weeks for a month or shorter, months for anything longer. */
export const chartUnit = (range: DateRange): ChartUnit => (daysIn(range) <= WEEKLY_UP_TO_DAYS ? "week" : "month");

export const chartBuckets = (range: DateRange) => (chartUnit(range) === "week" ? weekBuckets(range) : monthBuckets(range));

/** One bucket per calendar month covering the range, the first and last cut at its edges. */
export function monthBuckets(range: DateRange): Bucket[] {
  const buckets: Bucket[] = [];
  for (let start = monthStart(range.from); start <= range.to; start = addMonths(start, 1)) {
    const end = monthEnd(start);
    buckets.push({ key: start, from: start < range.from ? range.from : start, to: end > range.to ? range.to : end });
  }
  return buckets;
}

/** Index of the bucket a clinic-local date falls in, or -1. */
export const bucketIndex = (buckets: Bucket[], date: string) => buckets.findIndex((b) => date >= b.from && date <= b.to);

/** One bucket per day of the range. */
export function dayBuckets(range: DateRange): Bucket[] {
  const buckets: Bucket[] = [];
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) buckets.push({ key: d, from: d, to: d });
  return buckets;
}
