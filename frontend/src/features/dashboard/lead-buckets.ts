import type { DayLeadPerformance } from "@backend/features/dashboard/dashboard.types";

export type Granularity = "daily" | "weekly" | "monthly";
export type LeadCounts = Omit<DayLeadPerformance, "date">;

/** One point on the chart: the counts of every day from `from` to `to` (YYYY-MM-DD, inclusive). */
export interface LeadBucket extends LeadCounts {
  from: string;
  to: string;
}

// 7D shows each day; 30D, 90D and custom ranges up to about six months show weeks; longer ones show months.
const MAX_DAILY_DAYS = 7;
const MAX_WEEKLY_DAYS = 186;
// getUTCDay() is 0 for Sunday; weeks start on Monday, as the clinic has no week-start setting.
const DAYS_PER_WEEK = 7;
const DAYS_BACK_TO_MONDAY = 6;
const MONTH_KEY_LENGTH = 7;

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

export function granularityFor(dayCount: number): Granularity {
  if (dayCount <= MAX_DAILY_DAYS) return "daily";
  return dayCount <= MAX_WEEKLY_DAYS ? "weekly" : "monthly";
}

/** The Monday on or before the date. */
export function weekStart(date: string) {
  const d = asDate(date);
  d.setUTCDate(
    d.getUTCDate() - ((d.getUTCDay() + DAYS_BACK_TO_MONDAY) % DAYS_PER_WEEK),
  );
  return d.toISOString().slice(0, 10);
}

function bucketKey(date: string, granularity: Granularity) {
  if (granularity === "weekly") return weekStart(date);
  return granularity === "monthly" ? date.slice(0, MONTH_KEY_LENGTH) : date;
}

/** Groups consecutive days into buckets; partial first and last weeks or months keep only the days given. */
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
