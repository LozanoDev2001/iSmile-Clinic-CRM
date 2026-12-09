"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import { clinicMinutesOf, formatMinutes } from "@/config/clinic";
import type { UpcomingPatient } from "../dentist-selectors";
import { BILLING_ENABLED } from "@backend/config/features";
import { nextPatient } from "../dentist-selectors";
import { countdownLabel, shortDate } from "../format";
import { VisitHero } from "./visit-hero";

const MS_PER_MINUTE = 60_000;
const MS_PER_SECOND = 1000;

/** Re-fetches the page's server data every `seconds`, paused while the tab is hidden. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      timer ??= setInterval(() => router.refresh(), seconds * MS_PER_SECOND);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router, seconds]);
  return null;
}

/** Clinic-local minutes after midnight, ticking on each new minute; starts from the server's reading. */
export function useClinicMinutes(initial: number) {
  const [minutes, setMinutes] = useState(initial);
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const tick = () => setMinutes(clinicMinutesOf(new Date()));
    const first = setTimeout(() => {
      tick();
      interval = setInterval(tick, MS_PER_MINUTE);
    }, MS_PER_MINUTE - (Date.now() % MS_PER_MINUTE));
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, []);
  return minutes;
}

/** Red current-time line across the day grid; hidden outside the grid's hours. */
export function NowLine({ first, last, hourHeight, initialMinutes }: { first: number; last: number; hourHeight: number; initialMinutes: number }) {
  const now = useClinicMinutes(initialMinutes);
  if (now < first || now > last) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute right-0 left-14 z-0 h-0.5 bg-[#E5484D]/80" style={{ top: ((now - first) / 60) * hourHeight }}>
      <span className="absolute -top-[3px] -left-1 size-2 rounded-full bg-[#E5484D]" />
    </div>
  );
}

/** A visit on a later day, for when nobody else is due today. */
export interface LaterVisit extends UpcomingPatient {
  date: string;
}

// The payer line is billing data, left out while billing is off.
const about = (p: UpcomingPatient) => (!BILLING_ENABLED ? "" : p.payerName ? `Payer: ${p.payerName}.` : "Self-pay or no payer on file.");

/** Shown when nobody is in the chair: today's next patient with a live countdown, else the next visit ahead. */
export function UpNext({ upcoming, later, today, initialMinutes }: { upcoming: UpcomingPatient[]; later: LaterVisit | null; today: string; initialMinutes: number }) {
  const now = useClinicMinutes(initialMinutes);
  const next = nextPatient(upcoming, now);
  if (next) {
    return (
      <VisitHero
        kicker={`Up next · starts ${countdownLabel(next.startMinutes - now)}`}
        name={next.name}
        service={next.service}
        about={about(next)}
        when={`${shortDate(today)}, ${formatMinutes(next.startMinutes)}`}
        minutes={next.durationMinutes}
        href={`/calendar?date=${today}&appt=${next.id}`}
        cta="Open visit"
      />
    );
  }
  if (later) {
    return (
      <VisitHero
        kicker="Next appointment"
        name={later.name}
        service={later.service}
        about={about(later)}
        when={`${shortDate(later.date)}, ${formatMinutes(later.startMinutes)}`}
        minutes={later.durationMinutes}
        href={`/calendar?date=${later.date}&appt=${later.id}`}
        cta="Open in calendar"
      />
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-[#D7F2E5] text-[#2E8A57]" aria-hidden>
        <CalendarCheck className="size-7" strokeWidth={1.6} />
      </span>
      <span className="text-base font-medium">Your chair is free</span>
      <span className="text-[13px] text-[#5E6B7E]">No more patients today and nothing booked in the next two weeks.</span>
      <Link href="/calendar" className="text-[13px] text-[#1D5296] underline underline-offset-2">
        Open the calendar
      </Link>
    </div>
  );
}
