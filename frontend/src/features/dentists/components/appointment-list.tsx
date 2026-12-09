import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { STATUS_META, formatMinutes, formatShortDate } from "@/features/appointments/calendar-state";
import { clinicMinutesOf } from "@backend/config/clinic";
import type { CalendarAppointment } from "@backend/features/appointments/appointments.types";
import { focusRing, primaryButtonClass } from "./dentists-ui";

interface AppointmentListProps {
  appointments: CalendarAppointment[];
  date: string;
  /** Booking link for the empty state; null when the viewer can't book. */
  bookHref: string | null;
}

/** One day's appointments for a dentist; each row opens the appointment in the calendar. */
export function AppointmentList({ appointments, date, bookHref }: AppointmentListProps) {
  if (!appointments.length) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
        <p className="text-base font-semibold">No appointments scheduled</p>
        <p className="text-sm text-[#64748B]">There are no appointments for {formatShortDate(date)}.</p>
        {bookHref ? (
          <Link href={bookHref} className={cn(primaryButtonClass, "mt-3")}>
            <CalendarPlus className="size-4" aria-hidden />
            Book visit
          </Link>
        ) : null}
      </div>
    );
  }
  return (
    <ul className="flex flex-col divide-y divide-[#E1E7EF]">
      {appointments.map((a) => {
        const status = STATUS_META[a.status];
        return (
          <li key={a.id}>
            <Link
              href={`/calendar?date=${date}&appt=${a.id}`}
              className={cn(
                "grid items-center gap-x-6 gap-y-2 px-6 py-5 transition-colors duration-150 hover:bg-[#F7F9FC] motion-reduce:transition-none sm:grid-cols-[176px_minmax(0,1fr)_auto]",
                focusRing,
              )}
            >
              <span className="text-[15px] font-semibold tabular-nums">
                {formatMinutes(clinicMinutesOf(a.startsAt))} – {formatMinutes(clinicMinutesOf(a.endsAt))}
              </span>
              <span className="flex min-w-0 flex-col gap-1">
                <span className={cn("truncate text-base font-medium", a.status === "no_show" && "line-through")}>{a.patient.name}</span>
                <span className="truncate text-sm text-[#64748B]">{[a.patient.patientNo, a.service?.name ?? "Service not set"].join(" · ")}</span>
              </span>
              <span className={cn("inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-[13px] font-medium", status.pill)}>
                <span className={cn("size-2 rounded-full ring-1 ring-black/10", status.dot)} aria-hidden />
                {status.label}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
