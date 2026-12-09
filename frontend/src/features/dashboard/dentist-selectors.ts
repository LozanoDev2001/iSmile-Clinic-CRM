import { clinicMinutesOf } from "@/config/clinic";
import type { AppointmentStatus, CalendarAppointment } from "@backend/features/appointments/appointments.types";

const MS_PER_MINUTE = 60_000;
const HOUR = 60;
const PERCENT = 100;
/** Blocks shorter than this get a single truncated line so text never clips. */
export const COMPACT_BLOCK_PX = 45;
/** Statuses of a patient who has not been seen yet today. */
const STILL_TO_SEE: AppointmentStatus[] = ["booked", "confirmed", "checked_in"];

export const minutesBetween = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / MS_PER_MINUTE);
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export const doneCount = (list: CalendarAppointment[]) => list.filter((a) => a.status === "completed").length;

/** Booked chair minutes; no-shows free their time. */
export const chairMinutes = (list: CalendarAppointment[]) => sum(list.filter((a) => a.status !== "no_show").map((a) => minutesBetween(a.startsAt, a.endsAt)));

/** Booked minutes as a whole percentage of the open minutes, or null when the clinic is closed. */
export const utilisation = (bookedMinutes: number, openMinutes: number) => (openMinutes > 0 ? Math.round((bookedMinutes / openMinutes) * PERCENT) : null);

/** Day-by-day running total. */
export const runningTotals = (values: number[]) => values.reduce<number[]>((acc, v) => [...acc, (acc.at(-1) ?? 0) + v], []);

/** Total of the first `day` days, so this month and last compare over the same days. */
export const toDateTotal = (values: number[], day: number) => sum(values.slice(0, Math.max(0, day)));

/** The chair when every appointment today uses the same one; otherwise null. */
export function singleChair(list: CalendarAppointment[]) {
  const names = new Set(list.map((a) => a.chair?.name ?? null));
  const [only] = names;
  return names.size === 1 && only ? only : null;
}

/** "5 patients in Chair 2 today, 2 done so far". */
export function todaySubline(list: CalendarAppointment[]) {
  if (!list.length) return "No patients booked today";
  const chair = singleChair(list);
  const patients = `${list.length} ${list.length === 1 ? "patient" : "patients"}`;
  return `${patients}${chair ? ` in ${chair}` : ""} today, ${doneCount(list)} done so far`;
}

export interface UpcomingPatient {
  id: string;
  name: string;
  service: string | null;
  startMinutes: number;
  durationMinutes: number;
  payerName: string | null;
}

/** Today's patients not seen yet, in time order, for the "next patient" countdown. */
export const upcomingPatients = (list: CalendarAppointment[]): UpcomingPatient[] =>
  list
    .filter((a) => STILL_TO_SEE.includes(a.status))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map(toUpcoming);

export const toUpcoming = (a: CalendarAppointment): UpcomingPatient => ({
  id: a.id,
  name: a.patient.name,
  service: a.service?.name ?? null,
  startMinutes: clinicMinutesOf(a.startsAt),
  durationMinutes: minutesBetween(a.startsAt, a.endsAt),
  payerName: a.patient.payerName,
});

/** The first patient still to be seen who starts from now on. */
export const nextPatient = (upcoming: UpcomingPatient[], nowMinutes: number) => upcoming.find((p) => p.startMinutes >= nowMinutes) ?? null;

/** The first few slots and how many more are left. */
export const slotPreview = (slots: number[], shown: number) => ({ shown: slots.slice(0, shown), more: Math.max(0, slots.length - shown) });

/** Whole-hour range the day grid covers: opening hours widened to fit any appointment outside them. */
export function gridRange(hours: { open: number; close: number } | null, list: CalendarAppointment[]) {
  const starts = list.map((a) => clinicMinutesOf(a.startsAt));
  const ends = list.map((a) => clinicMinutesOf(a.endsAt));
  const first = Math.min(hours?.open ?? Infinity, ...starts);
  const last = Math.max(hours?.close ?? -Infinity, ...ends);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last <= first) return null;
  return { first: Math.floor(first / HOUR) * HOUR, last: Math.ceil(last / HOUR) * HOUR };
}
