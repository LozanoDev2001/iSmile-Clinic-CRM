"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { clinicToday, minutesToTime, timeToMinutes } from "@backend/config/clinic";
import { MAX_PERIODS_PER_DAY, validDay, type Interval, type WeeklyHours } from "@backend/features/providers/availability";
import { removeScheduleOverrideAction, saveScheduleOverrideAction, saveWeeklyHoursAction } from "@backend/features/providers/providers.controller";
import type { ScheduleView } from "@backend/features/providers/schedule.service";
import { WEEKDAYS } from "@backend/features/settings/settings.schema";
import type { OpeningHours } from "@backend/features/settings/settings.types";
import { cn } from "@/lib/utils";
import { SaveBar } from "./team/save-bar";
import { useTeamWorkspace, useUnsavedChanges } from "./team/team-workspace";
import { withConsent } from "./team/with-consent";

const DEFAULT_PERIOD: Interval = { start: 9 * 60, end: 17 * 60 };
const timeField = "h-9 rounded-full border border-[#D5DCE5] bg-white px-3 text-sm outline-none focus-visible:border-[#1D5296] disabled:opacity-60";
const softButton = "h-9 rounded-full border border-[#D5DCE5] bg-white px-3.5 text-[13px] text-[#0E2A47] hover:bg-[#F4F6F9] disabled:opacity-60";

const fromClinic = (hours: OpeningHours[]): WeeklyHours => hours.map((h) => (h.closed ? [] : [{ start: timeToMinutes(h.open), end: timeToMinutes(h.close) }]));
const describe = (periods: Interval[]) => (periods.length ? periods.map((p) => `${minutesToTime(p.start)}–${minutesToTime(p.end)}`).join(", ") : "Not working");

function DayEditor({ periods, disabled, onChange }: { periods: Interval[]; disabled: boolean; onChange: (periods: Interval[]) => void }) {
  const set = (i: number, patch: Partial<Interval>) => onChange(periods.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const invalid = periods.length > 0 && !validDay(periods);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {invalid ? (
        <span role="alert" className="basis-full text-xs text-[#A1301F]">
          Each period must end after it starts, on 5-minute steps, without overlapping another.
        </span>
      ) : null}
      {periods.map((p, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          <input type="time" step={300} aria-label="From" value={minutesToTime(p.start)} disabled={disabled} onChange={(e) => e.target.value && set(i, { start: timeToMinutes(e.target.value) })} className={timeField} />
          <span className="text-[#5E6B7E]">–</span>
          <input type="time" step={300} aria-label="Until" value={minutesToTime(p.end)} disabled={disabled} onChange={(e) => e.target.value && set(i, { end: timeToMinutes(e.target.value) })} className={timeField} />
          <button type="button" aria-label="Remove period" disabled={disabled} onClick={() => onChange(periods.filter((_, j) => j !== i))} className="grid size-8 place-items-center rounded-full text-[#5E6B7E] hover:bg-[#F4F6F9]">
            <X className="size-4" aria-hidden />
          </button>
        </span>
      ))}
      {periods.length ? null : <span className="text-sm text-[#5E6B7E]">Not working</span>}
      {periods.length < MAX_PERIODS_PER_DAY ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            const last = periods[periods.length - 1];
            onChange([...periods, last ? { start: Math.min(last.end + 60, 23 * 60), end: Math.min(last.end + 120, 24 * 60 - 5) } : DEFAULT_PERIOD]);
          }}
          className={softButton}
        >
          {periods.length ? "+ Period (after a break)" : "+ Working period"}
        </button>
      ) : null}
    </div>
  );
}

/** A provider's own weekly hours and one-off day changes; without an own schedule the clinic's opening hours apply. */
export function WorkingHoursCard({ userId, firstName, view, clinicHours }: { userId: string; firstName: string; view: ScheduleView; clinicHours: OpeningHours[] }) {
  const [weekly, setWeekly] = useState<WeeklyHours | null>(view.weekly);
  const [day, setDay] = useState({ date: "", periods: [DEFAULT_PERIOD], note: "" });
  const [pending, startTransition] = useTransition();
  const { confirm } = useTeamWorkspace();
  const disabled = !view.editable || pending;
  const weeklyDirty = JSON.stringify(weekly) !== JSON.stringify(view.weekly);
  const weeklyValid = !weekly || weekly.every((periods) => !periods.length || validDay(periods));
  useUnsavedChanges(`hours-${userId}`, weeklyDirty || day.date !== "");

  const saveWeekly = () =>
    startTransition(async () => {
      if (!weeklyValid) return void toast.error("Fix the highlighted periods first.");
      await withConsent((confirmImpact) => saveWeeklyHoursAction({ userId, weekly, confirmImpact }), confirm);
    });
  const saveDay = () =>
    startTransition(async () => {
      if (!day.date) return void toast.error("Pick a date.");
      if (day.periods.length && !validDay(day.periods)) return void toast.error("Fix the highlighted periods first.");
      const result = await withConsent((confirmImpact) => saveScheduleOverrideAction({ userId, date: day.date, intervals: day.periods, note: day.note, confirmImpact }), confirm);
      if (result?.success) setDay({ date: "", periods: [DEFAULT_PERIOD], note: "" });
    });
  const removeDay = (date: string) =>
    startTransition(async () => {
      if (!(await confirm({ title: `Remove the change on ${date}?`, body: "That day goes back to the usual hours. Existing appointments are not moved.", confirmLabel: "Remove" }))) return;
      await withConsent((confirmImpact) => removeScheduleOverrideAction({ userId, date, confirmImpact }), confirm);
    });

  return (
    <section aria-label="Working hours" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <h3 className="text-[15px] font-medium">Working hours</h3>
          <span className="text-[13px] text-[#5E6B7E]">When {firstName} can be booked, always within the clinic’s opening hours. Existing appointments are never moved.</span>
        </div>
        <span className="flex items-center gap-2 text-[13px] text-[#46566B]">
          {weekly ? "Using own working hours" : "Using clinic opening hours"}
          <button
            type="button"
            role="switch"
            aria-checked={weekly !== null}
            aria-label="Own schedule"
            disabled={disabled}
            onClick={() => setWeekly(weekly ? null : fromClinic(clinicHours))}
            className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60", weekly ? "bg-[#2E9E63]" : "bg-[#D5DCE5]")}
          >
            <span className={cn("absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform", weekly && "translate-x-5")} />
          </button>
        </span>
      </div>

      {weekly ? (
        <ul className="flex flex-col">
          {WEEKDAYS.map((label, i) => (
            <li key={label} className="flex flex-wrap items-center gap-3 border-b border-[#EDF0F4] py-2.5">
              <span className="w-10 text-sm font-medium">{label}</span>
              <DayEditor periods={weekly[i]} disabled={disabled} onChange={(periods) => setWeekly(weekly.map((p, j) => (j === i ? periods : p)))} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-[#F4F6F9] px-4 py-3 text-sm text-[#46566B]">No own schedule: {firstName} is bookable whenever the clinic is open. Switch on to set their days and breaks.</p>
      )}

      {view.editable ? <SaveBar dirty={weeklyDirty} pending={pending} saveLabel="Save working hours" onSave={saveWeekly} onDiscard={() => setWeekly(view.weekly)} /> : null}

      <div className="flex flex-col gap-2 border-t border-[#EDF0F4] pt-4">
        <span className="text-[15px] font-medium">One-off changes</span>
        <span className="text-xs text-[#5E6B7E]">Replace the usual hours on a single date, e.g. an extra Saturday or a short day. Leave is handled separately.</span>
        <ul className="flex flex-col gap-1">
          {view.overrides.map((o) => (
            <li key={o.date} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F4F6F9]/80 px-3.5 py-2 text-sm">
              <span>
                <span className="font-medium">{o.date}</span> · {describe(o.intervals)}
                {o.note ? <span className="text-[#5E6B7E]"> · {o.note}</span> : null}
              </span>
              {view.editable ? (
                <button type="button" disabled={pending} onClick={() => removeDay(o.date)} className="text-[13px] text-[#A1301F] hover:underline">
                  Remove
                </button>
              ) : null}
            </li>
          ))}
          {view.overrides.length ? null : <li className="text-sm text-[#5E6B7E]">No upcoming changes.</li>}
        </ul>
        {view.editable ? (
          <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-[#D5DCE5] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" aria-label="Date" min={clinicToday()} value={day.date} disabled={disabled} onChange={(e) => setDay({ ...day, date: e.target.value })} className={timeField} />
              <input aria-label="Note" placeholder="Note (optional)" maxLength={255} value={day.note} disabled={disabled} onChange={(e) => setDay({ ...day, note: e.target.value })} className={cn(timeField, "min-w-40 flex-1")} />
            </div>
            <DayEditor periods={day.periods} disabled={disabled} onChange={(periods) => setDay({ ...day, periods })} />
            <button type="button" disabled={pending} onClick={saveDay} className={cn(softButton, "self-start")}>
              Save this day
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
