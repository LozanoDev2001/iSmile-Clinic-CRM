"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Dates are handled as UTC midnight so the grid never shifts with the viewer's time zone. */
function utcDate(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month, day));
}

const isoOf = (date: Date) => date.toISOString().slice(0, 10);
const fromIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return utcDate(y, m - 1, d);
};

interface MiniCalendarProps {
  /** Clinic-local today as YYYY-MM-DD. */
  today: string;
  /** Clinic-local dates with appointments; when given, days get a dot and a legend shows. */
  markedDays?: string[];
  /** When given, each day links here with the date appended (e.g. to set the schedule date). */
  dayHref?: string;
  /** The day highlighted when days are links. */
  selectedDate?: string;
}

const dayClass = (isSelected: boolean, isToday: boolean, sunday: boolean) =>
  cn(
    "flex h-[38px] flex-col items-center justify-center gap-0.5 rounded-full text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-[#1D5296]",
    isSelected ? "bg-[#1D5296] text-white" : "hover:bg-[#F4F6F9]",
    isToday && !isSelected && "border-[1.5px] border-[#1D5296]",
    !isSelected && (sunday ? "text-[#9AA6B6]" : "text-[#0E2A47]"),
  );

export function MiniCalendar({ today, markedDays, dayHref, selectedDate }: MiniCalendarProps) {
  const marked = new Set(markedDays);
  const todayDate = fromIso(today);
  const anchor = fromIso(selectedDate ?? today);
  const [view, setView] = useState(() => utcDate(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));
  const [picked, setPicked] = useState(todayDate);
  const selected = dayHref ? anchor : picked;

  const year = view.getUTCFullYear();
  const month = view.getUTCMonth();
  const leadingBlanks = view.getUTCDay();
  const daysInMonth = utcDate(year, month + 1, 0).getUTCDate();
  const shiftMonth = (delta: number) => setView(utcDate(year, month + delta, 1));

  return (
    <>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month" className="grid size-8 place-items-center rounded-full bg-[#F4F6F9] hover:bg-[#E9EDF3]">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <span className="text-sm" aria-live="polite">
          {monthLabel.format(view)}
        </span>
        <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month" className="grid size-8 place-items-center rounded-full bg-[#F4F6F9] hover:bg-[#E9EDF3]">
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] text-[#5E6B7E]" aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {Array.from({ length: leadingBlanks }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const date = utcDate(year, month, i + 1);
          const iso = isoOf(date);
          const isToday = date.getTime() === todayDate.getTime();
          const isSelected = date.getTime() === selected.getTime();
          const busy = marked.has(iso);
          const label = `${dayLabel.format(date)}${busy ? ", has appointments" : ""}${isToday ? ", today" : ""}`;
          const dot = <span className={cn("size-[5px] rounded-full", busy ? (isSelected ? "bg-white" : "bg-[#1D5296]") : "bg-transparent")} aria-hidden />;
          return dayHref ? (
            <Link key={iso} href={`${dayHref}${iso}`} scroll={false} aria-label={label} aria-current={isSelected ? "date" : undefined} className={dayClass(isSelected, isToday, date.getUTCDay() === 0)}>
              {i + 1}
              {dot}
            </Link>
          ) : (
            <button key={iso} type="button" onClick={() => setPicked(date)} aria-pressed={isSelected} aria-label={label} className={dayClass(isSelected, isToday, date.getUTCDay() === 0)}>
              {i + 1}
              {dot}
            </button>
          );
        })}
      </div>
      {markedDays ? (
        <div className="flex items-center gap-4 border-t border-[#EDF0F4] pt-2.5 text-[11px] text-[#5E6B7E]">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-[5px] rounded-full bg-[#1D5296]" aria-hidden />
            Has appointments
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-[1.5px] border-[#1D5296]" aria-hidden />
            Today
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 border-t border-[#EDF0F4] pt-2.5">
          <span className="text-xs text-[#5E6B7E]">{dayLabel.format(selected)}</span>
          <span className="text-xs text-[#5E6B7E]">Nothing scheduled.</span>
        </div>
      )}
    </>
  );
}
