"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, addMonths } from "@backend/config/clinic";
import { cn } from "@/lib/utils";
import { WEEKDAYS, weekdayOf } from "@backend/features/public-site/public-intake.schema";

const WEEKS_SHOWN = 6;
const SCAN_DAYS = 14;
const KEY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

const format = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-PH", { ...options, timeZone: "UTC" });
export const longDate = (date: string) => format(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

interface Props {
  id: string;
  value: string;
  onChange: (date: string) => void;
  /** First and last selectable clinic dates (YYYY-MM-DD). */
  min: string;
  max: string;
  closedDays: string[];
  labelledBy: string;
  describedBy?: string;
  invalid?: boolean;
}

/** A compact month calendar; days the clinic is closed or outside the booking window can't be chosen. */
export function DatePicker({ id, value, onChange, min, max, closedDays, labelledBy, describedBy, invalid }: Props) {
  const isUnavailable = (date: string) => date < min || date > max || closedDays.includes(weekdayOf(date));
  const firstOpen = () => Array.from({ length: SCAN_DAYS }, (_, i) => addDays(min, i)).find((d) => !isUnavailable(d)) ?? min;
  const [focused, setFocused] = useState(() => value || firstOpen());
  const gridRef = useRef<HTMLDivElement>(null);
  const month = focused.slice(0, 7);

  const weeks = useMemo(() => {
    const first = `${month}-01`;
    const start = addDays(first, -WEEKDAYS.indexOf(weekdayOf(first)));
    return Array.from({ length: WEEKS_SHOWN }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
  }, [month]);

  const canShow = (date: string) => date.slice(0, 7) >= min.slice(0, 7) && date.slice(0, 7) <= max.slice(0, 7);

  function moveFocus(next: string) {
    if (!canShow(next)) return;
    setFocused(next);
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus());
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const weekday = WEEKDAYS.indexOf(weekdayOf(focused));
    const next =
      event.key in KEY_STEPS
        ? addDays(focused, KEY_STEPS[event.key])
        : event.key === "Home"
          ? addDays(focused, -weekday)
          : event.key === "End"
            ? addDays(focused, 6 - weekday)
            : event.key === "PageUp"
              ? addMonths(focused, -1)
              : event.key === "PageDown"
                ? addMonths(focused, 1)
                : null;
    if (!next) return;
    event.preventDefault();
    moveFocus(next);
  }

  const showMonth = (step: number) => setFocused((cur) => addMonths(cur, step));

  return (
    <div id={id} className={cn("max-w-sm rounded-soft border bg-white p-3 sm:p-4", invalid ? "border-danger" : "border-ink/60")}>
      <div className="flex items-center justify-between">
        <p className="text-[0.9375rem] font-semibold" aria-live="polite">
          {format(`${month}-01`, { month: "long", year: "numeric" })}
        </p>
        <div className="flex gap-1">
          <button type="button" onClick={() => showMonth(-1)} disabled={!canShow(addMonths(`${month}-01`, -1))} aria-label="Previous month" className="grid size-11 place-items-center rounded-soft text-ink-soft hover:bg-sand disabled:opacity-30 disabled:hover:bg-transparent">
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => showMonth(1)} disabled={!canShow(addMonths(`${month}-01`, 1))} aria-label="Next month" className="grid size-11 place-items-center rounded-soft text-ink-soft hover:bg-sand disabled:opacity-30 disabled:hover:bg-transparent">
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div ref={gridRef} role="grid" aria-labelledby={labelledBy} aria-describedby={describedBy} onKeyDown={onKeyDown} className="mt-2">
        <div role="row" className="grid grid-cols-7">
          {WEEKDAYS.map((d) => (
            <span key={d} role="columnheader" aria-label={d} className="py-2 text-center text-xs text-subtle">
              {d.slice(0, 2)}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} role="row" className="grid grid-cols-7">
            {week.map((date) => {
              if (date.slice(0, 7) !== month) return <span key={date} role="gridcell" aria-hidden="true" />;
              const unavailable = isUnavailable(date);
              const selected = date === value;
              return (
                <span key={date} role="gridcell" aria-selected={selected}>
                  <button
                    type="button"
                    data-date={date}
                    tabIndex={date === focused ? 0 : -1}
                    aria-disabled={unavailable || undefined}
                    aria-label={`${longDate(date)}${date === min ? ", today" : ""}${unavailable ? ", unavailable" : ""}`}
                    onFocus={() => setFocused(date)}
                    onClick={() => !unavailable && onChange(date)}
                    className={cn(
                      "relative grid h-11 w-full place-items-center rounded-soft text-[0.9375rem] tabular-nums transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-700",
                      selected ? "bg-brand-800 font-semibold text-white" : unavailable ? "cursor-not-allowed text-subtle/40" : "text-ink hover:bg-brand-50",
                    )}
                  >
                    {Number(date.slice(8))}
                    {date === min && !selected && <span aria-hidden="true" className="absolute bottom-1.5 size-1 rounded-full bg-brand-700" />}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
