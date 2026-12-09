import { timeToMinutes, weekdayOf } from "@backend/config/clinic";
import type { OpeningHours } from "@backend/features/settings/settings.types";

/** Minutes after clinic-local midnight, end exclusive. */
export interface Interval {
  start: number;
  end: number;
}

/** Index 0 = Monday … 6 = Sunday, matching the clinic's WEEKDAYS. */
export type WeeklyHours = Interval[][];

export const DAYS_PER_WEEK = 7;
export const MINUTES_PER_DAY = 24 * 60;
export const MAX_PERIODS_PER_DAY = 4;
export const SCHEDULE_STEP_MINUTES = 5;

export const mondayIndex = (date: string) => (weekdayOf(date) + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;

/** When the dentist can see patients on a date: their override, else their weekly day, else (no own schedule) the clinic's hours; always inside clinic hours. */
export function workingIntervals(clinicDay: OpeningHours | undefined, weekly: WeeklyHours | null, override: Interval[] | undefined, date: string): Interval[] {
  if (!clinicDay || clinicDay.closed) return [];
  const clinic = { start: timeToMinutes(clinicDay.open), end: timeToMinutes(clinicDay.close) };
  const own = override ?? (weekly ? weekly[mondayIndex(date)] : [clinic]);
  return own.map((i) => ({ start: Math.max(i.start, clinic.start), end: Math.min(i.end, clinic.end) })).filter((i) => i.end > i.start);
}

/** Start times where `duration` fits wholly inside one working period without touching a busy interval. */
export function openStarts(working: Interval[], duration: number, busy: Interval[], earliest: number | null, step: number): number[] {
  const slots: number[] = [];
  for (const period of working) {
    for (let start = period.start; start + duration <= period.end; start += step) {
      if (earliest !== null && start < earliest) continue;
      if (busy.some((b) => start < b.end && start + duration > b.start)) continue;
      slots.push(start);
    }
  }
  return slots;
}

/** True when [start, end) lies inside a single working period. */
export const fitsWithin = (working: Interval[], start: number, end: number) => working.some((p) => start >= p.start && end <= p.end);

/** Periods sorted, inside the day, on the step grid and not overlapping; null when invalid. */
export function validDay(periods: Interval[]): Interval[] | null {
  const sorted = [...periods].sort((a, b) => a.start - b.start);
  const ok = sorted.every(
    (p, i) => p.start >= 0 && p.end <= MINUTES_PER_DAY && p.end > p.start && p.start % SCHEDULE_STEP_MINUTES === 0 && p.end % SCHEDULE_STEP_MINUTES === 0 && (i === 0 || p.start >= sorted[i - 1].end),
  );
  return ok && sorted.length <= MAX_PERIODS_PER_DAY ? sorted : null;
}
