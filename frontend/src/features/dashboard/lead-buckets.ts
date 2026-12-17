import type { DayLeadPerformance } from "@backend/features/dashboard/dashboard.types";

export type Granularity = "daily" | "monthly";
export type LeadCounts = Omit<DayLeadPerformance, "date">;

/** One point on the chart: the counts of every day from `from` to `to` (YYYY-MM-DD, inclusive). */
export interface LeadBucket extends LeadCounts {
  from: string;
  to: string;
}

// 7D, 30D, 90D and custom ranges up to about six months show each day; longer custom ranges show months.
const MAX_DAILY_DAYS = 186;
const MONTH_KEY_LENGTH = 7;

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

export const granularityFor = (dayCount: number): Granularity => (dayCount <= MAX_DAILY_DAYS ? "daily" : "monthly");

const bucketKey = (date: string, granularity: Granularity) => (granularity === "monthly" ? date.slice(0, MONTH_KEY_LENGTH) : date);

/** Groups consecutive days into buckets; partial first and last months keep only the days given. */
export function toBuckets(
  days: DayLeadPerformance[],
  granularity: Granularity,
): LeadBucket[] {
  const buckets: LeadBucket[] = [];
  let lastKey: string | null = null;
  for (const { date, total, converted, terminated } of days) {
    const key = bucketKey(date, granularity);
    const last = buckets[buckets.length - 1];
    if (last && key === lastKey) {
      last.to = date;
      last.total += total;
      last.converted += converted;
      last.terminated += terminated;
    } else {
      buckets.push({ from: date, to: date, total, converted, terminated });
    }
    lastKey = key;
  }
  return buckets;
}

export function sumCounts(rows: LeadCounts[]): LeadCounts {
  return rows.reduce(
    (sum, r) => ({
      total: sum.total + r.total,
      converted: sum.converted + r.converted,
      terminated: sum.terminated + r.terminated,
    }),
    {
      total: 0,
      converted: 0,
      terminated: 0,
    },
  );
}

const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayMonthYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const dayOnly = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  timeZone: "UTC",
});

/** "7 – 13 Dec 2026", "29 Nov – 5 Dec 2026" or "29 Dec 2025 – 4 Jan 2026"; a single day is just "9 Dec 2026". */
export function formatRange(from: string, to: string) {
  if (from === to) return dayMonthYear.format(asDate(to));
  const end = dayMonthYear.format(asDate(to));
  if (from.slice(0, 4) !== to.slice(0, 4))
    return `${dayMonthYear.format(asDate(from))} – ${end}`;
  if (from.slice(0, MONTH_KEY_LENGTH) !== to.slice(0, MONTH_KEY_LENGTH))
    return `${dayMonth.format(asDate(from))} – ${end}`;
  return `${dayOnly.format(asDate(from))} – ${end}`;
}
