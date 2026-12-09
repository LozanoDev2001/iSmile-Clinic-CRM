import { MAX_CUSTOM_KPI_DAYS } from "@backend/features/dashboard/dashboard.schema";

/** The dashboard reporting period, as carried in the URL: a preset "last N days" window or a custom range. */
export type PeriodChoice =
  | { kind: "preset"; days: number }
  | { kind: "custom"; from: string; to: string };

const MS_PER_DAY = 86_400_000;

export function periodHref(choice: PeriodChoice) {
  if (choice.kind === "preset") return `/dashboard?kpi=${choice.days}`;
  return `/dashboard?${new URLSearchParams({ kpi: "custom", from: choice.from, to: choice.to })}`;
}

export function samePeriod(a: PeriodChoice, b: PeriodChoice) {
  if (a.kind === "preset") return b.kind === "preset" && a.days === b.days;
  return b.kind === "custom" && a.from === b.from && a.to === b.to;
}

/** Why a custom range would be refused, mirroring the server's rule (complete, in order, not in the future, not too long); null when valid. */
export function customRangeError(
  from: string,
  to: string,
  today: string,
): string | null {
  if (!from) return "Choose a start date.";
  if (!to) return "Choose an end date.";
  if (to > today) return "The end date can't be in the future.";
  if (from > to) return "The end date can't be before the start date.";
  const days = Math.round((Date.parse(to) - Date.parse(from)) / MS_PER_DAY) + 1;
  return days > MAX_CUSTOM_KPI_DAYS
    ? `Choose a range of up to ${MAX_CUSTOM_KPI_DAYS} days.`
    : null;
}
