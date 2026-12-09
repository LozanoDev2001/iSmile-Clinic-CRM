import type { KpiFormat } from "@backend/features/dashboard/dashboard.types";

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const PERCENT = 100;

const compact = new Intl.NumberFormat("en-PH", { notation: "compact", maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 1 });

/** ₱494K, ₱1.2M: short amounts for cards and chart axes. */
export const compactPeso = (n: number) => `${n < 0 ? "-" : ""}₱${compact.format(Math.abs(n))}`;
export const fullPeso = (n: number) => `₱${whole.format(n)}`;

export function duration(seconds: number) {
  if (seconds < SECONDS_PER_MINUTE) return `${Math.round(seconds)} sec`;
  if (seconds < SECONDS_PER_HOUR) return `${oneDecimal.format(seconds / SECONDS_PER_MINUTE)} min`;
  return `${oneDecimal.format(seconds / SECONDS_PER_HOUR)} hr`;
}

export function kpiValue(value: number | null, format: KpiFormat) {
  if (value === null) return "—";
  if (format === "percent") return `${oneDecimal.format(value)}%`;
  if (format === "seconds") return duration(value);
  return whole.format(value);
}

/** "+5", "−4.9 pts", "−1.3 min": the change against the previous window. */
export function kpiDelta(value: number | null, previous: number | null, format: KpiFormat) {
  if (value === null || previous === null) return null;
  const change = value - previous;
  const sign = change > 0 ? "+" : change < 0 ? "−" : "±";
  const size = Math.abs(change);
  if (format === "percent") return `${sign}${oneDecimal.format(size)} pts`;
  if (format === "seconds") return `${sign}${duration(size)}`;
  return `${sign}${whole.format(size)}`;
}

/** Month-on-month change as a percentage, or null when last month was zero. */
export function percentChange(value: number, previous: number) {
  if (!previous) return null;
  const change = ((value - previous) / Math.abs(previous)) * PERCENT;
  return `${change >= 0 ? "+" : "−"}${oneDecimal.format(Math.abs(change))}%`;
}

const MINUTES_PER_HOUR = 60;

/** "3h 30m": chair time and visit lengths. */
export function durationLabel(minutes: number) {
  const m = Math.max(0, Math.round(minutes));
  return `${Math.floor(m / MINUTES_PER_HOUR)}h ${String(m % MINUTES_PER_HOUR).padStart(2, "0")}m`;
}

/** "00:30": a booking's length as the price list shows it. */
export function hhmm(minutes: number) {
  const m = Math.max(0, Math.round(minutes));
  return `${String(Math.floor(m / MINUTES_PER_HOUR)).padStart(2, "0")}:${String(m % MINUTES_PER_HOUR).padStart(2, "0")}`;
}

/** "now", "in 25 min", "in 1h 05m": time until a visit starts. */
export function countdownLabel(minutes: number) {
  if (minutes <= 0) return "now";
  return minutes < MINUTES_PER_HOUR ? `in ${minutes} min` : `in ${durationLabel(minutes)}`;
}

/** "Dr. Lim" for dentists, the first name for everyone else. */
export function greetingName(fullName: string) {
  const words = fullName.trim().split(/\s+/);
  return /^dr\.?$/i.test(words[0] ?? "") && words.length > 1 ? `Dr. ${words.at(-1)}` : (words[0] ?? "");
}

export const initials = (name: string) =>
  name
    .replace(/^Dr\.?\s*/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");

const MS_PER_DAY = 86_400_000;
const weekdayShort = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
const dayMonthShort = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const fullDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const weekdayLong = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" });

/** "Monday, 2 November 2026" for a clinic-local YYYY-MM-DD. */
export function longDate(isoDate: string) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return `${weekdayLong.format(date)}, ${fullDate.format(date)}`;
}

/** "Mon, 2 Nov" for a clinic-local YYYY-MM-DD. */
export function shortDate(isoDate: string) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return `${weekdayShort.format(date)}, ${dayMonthShort.format(date)}`;
}

/** "today", "yesterday" or "Mon, 2 Nov" for a clinic-local date against clinic-local today. */
export function dayWord(isoDate: string, todayIso: string) {
  const days = Math.round((Date.parse(todayIso) - Date.parse(isoDate)) / MS_PER_DAY);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return shortDate(isoDate);
}

const AVATAR_TONES = ["#DCEAFB", "#FDE3BD", "#D7F2E5", "#FBD9D4", "#E6E0FA"] as const;

/** A stable soft tint per name, so each patient keeps the same avatar colour everywhere. */
export const avatarTone = (name: string) => AVATAR_TONES[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_TONES.length];
