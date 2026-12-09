import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { Avatar } from "@/components/shared/avatar";
import { Pill } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import { formatLongDate, formatMinutes, formatShortDate } from "@/features/appointments/calendar-state";
import { SEX_LABELS, ageFrom, formatDay, labelOf } from "@/features/patients/format";
import { addDays, clinicMinutesOf, clinicToday } from "@backend/config/clinic";
import type { AttendedPatient, DentistDetail } from "@backend/features/dentists/dentists.types";
import { AppointmentList } from "./appointment-list";
import { ServicesTable } from "./services-table";
import { boardHref, cardClass, focusRing, outlineButtonClass, plural, type BoardLocation } from "./dentists-ui";

const UPCOMING_SHOWN = 5;

export interface PanelProps {
  dentist: DentistDetail;
  location: BoardLocation;
  bookHref: string | null;
}

function Panel({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn(cardClass, "min-w-0", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E7EF] px-6 py-5">
        <h3 className="text-lg font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dt className="text-[13px] font-medium text-[#64748B]">{label}</dt>
      <dd className="text-[15px] leading-relaxed [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

const dayLabel = (date: string) => (date === clinicToday() ? `Today · ${formatShortDate(date)}` : formatLongDate(date));

const textLinkClass = cn("inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-[#205B99] hover:underline underline-offset-4", focusRing);

export function OverviewPanel({ dentist: d, location, bookHref }: PanelProps) {
  const upcoming = (d.patients ?? [])
    .filter((p): p is AttendedPatient & { nextVisit: Date } => p.nextVisit !== null)
    .sort((a, b) => a.nextVisit.getTime() - b.nextVisit.getTime())
    .slice(0, UPCOMING_SHOWN);
  return (
    <div className="flex flex-col gap-6">
      <Panel
        title={dayLabel(location.date)}
        aside={
          <Link href={`/calendar?date=${location.date}`} className={textLinkClass}>
            <CalendarDays className="size-4" aria-hidden />
            View calendar
          </Link>
        }
      >
        <AppointmentList appointments={d.appointments} date={location.date} bookHref={bookHref} />
      </Panel>

      {d.patients ? (
        <Panel title="Upcoming visits">
          {upcoming.length ? (
            <ul className="flex flex-col divide-y divide-[#E1E7EF]">
              {upcoming.map((p) => (
                <li key={p.id}>
                  <Link href={`/patients/${p.id}`} className={cn("flex items-center gap-4 px-6 py-4 transition-colors duration-150 hover:bg-[#F7F9FC] motion-reduce:transition-none", focusRing)}>
                    <Avatar name={p.name} letters={2} className="size-10 text-sm" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[15px] font-medium">{p.name}</span>
                      <span className="text-[13px] text-[#64748B]">{p.patientNo}</span>
                    </span>
                    <span className="text-sm font-medium tabular-nums">{formatDay(p.nextVisit)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-6 py-10 text-center text-sm text-[#64748B]">No upcoming visits booked with this dentist.</p>
          )}
        </Panel>
      ) : null}
    </div>
  );
}

const navButtonClass = cn("grid size-11 place-items-center rounded-xl border border-[#D5DEEA] bg-white text-[#17334E] hover:bg-[#F3F6FA]", focusRing);

export function SchedulePanel({ dentist: d, location, bookHref }: PanelProps) {
  const today = clinicToday();
  const active = d.appointments.filter((a) => a.status !== "no_show");
  const first = active[0];
  const last = active[active.length - 1];
  return (
    <div className="flex flex-col gap-6">
      <Panel
        title={formatLongDate(location.date)}
        aside={
          <nav aria-label="Pick a day" className="flex items-center gap-2">
            <Link href={boardHref({ ...location, date: addDays(location.date, -1) })} aria-label="Previous day" className={navButtonClass}>
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
            <Link
              href={boardHref({ ...location, date: today })}
              aria-current={location.date === today ? "date" : undefined}
              className={cn(outlineButtonClass, location.date === today && "border-[#205B99] bg-[#EAF2FF] text-[#205B99] hover:bg-[#EAF2FF]")}
            >
              Today
            </Link>
            <Link href={boardHref({ ...location, date: addDays(location.date, 1) })} aria-label="Next day" className={navButtonClass}>
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </nav>
        }
      >
        <AppointmentList appointments={d.appointments} date={location.date} bookHref={bookHref} />
      </Panel>

      <Panel title="Working schedule">
        <dl className="grid gap-x-8 gap-y-6 px-6 py-6 sm:grid-cols-3">
          <Fact label="Working hours">{d.profile ? (d.profile.ownHours ? "Own working hours" : "Clinic opening hours") : "Not configured"}</Fact>
          <Fact label="Appointment availability">{d.profile ? (d.profile.takesAppointments ? "Accepting appointments" : "Not taking appointments") : "Not configured"}</Fact>
          <Fact label={`Booked window · ${formatShortDate(location.date)}`}>
            {first ? `${formatMinutes(clinicMinutesOf(first.startsAt))} – ${formatMinutes(clinicMinutesOf(last.endsAt))}` : "No appointments"}
          </Fact>
        </dl>
      </Panel>
    </div>
  );
}

function EditLink({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <Link href={href} className={textLinkClass}>
      <Pencil className="size-4" aria-hidden />
      Edit in Team &amp; roles
    </Link>
  );
}

export function ProfilePanel({ dentist: d }: PanelProps) {
  const p = d.profile;
  return (
    <Panel title="Clinical profile" aside={<EditLink href={d.editHref} />}>
      {p ? (
        <div className="flex flex-col divide-y divide-[#E1E7EF]">
          <div className="flex flex-col gap-5 px-6 py-6">
            <h4 className="text-base font-semibold">Professional details</h4>
            <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              <Fact label="Professional designation">{d.designation ?? "Not configured"}</Fact>
              <Fact label="Recognised specialty">{p.recognisedSpecialty ?? "Not recorded"}</Fact>
              <div className="sm:col-span-2">
                <Fact label="Qualifications and training">{p.qualifications ?? "Not recorded"}</Fact>
              </div>
            </dl>
          </div>
          <div className="flex flex-col gap-5 px-6 py-6">
            <h4 className="text-base font-semibold">Availability</h4>
            <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              <Fact label="Working schedule">{p.ownHours ? "Own working hours" : "Clinic opening hours"}</Fact>
              <Fact label="Appointment availability">{p.takesAppointments ? "Accepting appointments" : "Not taking appointments"}</Fact>
            </dl>
          </div>
        </div>
      ) : (
        <p className="px-6 py-10 text-center text-sm text-[#64748B]">No clinical profile yet.</p>
      )}
    </Panel>
  );
}

export function ServicesPanel({ dentist: d }: PanelProps) {
  const services = d.profile?.services ?? [];
  return (
    <Panel title={`Assigned services · ${services.length}`} aside={<EditLink href={d.editHref} />}>
      {services.length ? (
        <ServicesTable services={services} />
      ) : (
        <p className="px-6 py-10 text-center text-sm text-[#64748B]">No dental services assigned yet.</p>
      )}
    </Panel>
  );
}

function PatientRow({ p }: { p: AttendedPatient }) {
  const age = ageFrom(p.dob);
  const facts = [p.patientNo, age !== null ? `${age} yrs` : null, labelOf(SEX_LABELS, p.sex), p.phone].filter(Boolean).join(" · ");
  return (
    <li>
      <Link
        href={`/patients/${p.id}`}
        className={cn(
          "grid gap-x-6 gap-y-3 px-6 py-5 transition-colors duration-150 hover:bg-[#F7F9FC] motion-reduce:transition-none md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_180px]",
          focusRing,
        )}
      >
        <span className="flex min-w-0 items-center gap-3.5">
          <Avatar name={p.name} letters={2} className="size-10 text-sm" />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="truncate text-[15px] font-medium">{p.name}</span>
              {p.primary ? <Pill tone="purple">Primary</Pill> : null}
              {p.treating.length ? <Pill tone="green">Treating</Pill> : null}
            </span>
            <span className="truncate text-[13px] text-[#64748B]">{facts}</span>
          </span>
        </span>
        <span className="flex min-w-0 flex-col gap-1 text-sm leading-relaxed">
          <span className="[overflow-wrap:anywhere]">
            <span className="text-[#64748B]">Needs: </span>
            {p.treating.length ? p.treating.join(", ") : "No planned services with this dentist"}
          </span>
          {p.interestedIn.length ? (
            <span className="[overflow-wrap:anywhere]">
              <span className="text-[#64748B]">Interested in: </span>
              {p.interestedIn.join(", ")}
            </span>
          ) : null}
        </span>
        <span className="flex flex-col gap-1 text-sm md:text-right">
          <span>
            <span className="text-[#64748B]">Next: </span>
            {p.nextVisit ? formatDay(p.nextVisit) : "Not booked"}
          </span>
          <span>
            <span className="text-[#64748B]">Last: </span>
            {p.lastVisit ? formatDay(p.lastVisit) : "No visits yet"}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Everyone the dentist attends, as primary attending dentist or treating dentist for a planned service. */
export function PatientsPanel({ dentist: d }: PanelProps) {
  const patients = d.patients ?? [];
  const total = d.patientCount ?? patients.length;
  return (
    <Panel title={`Patients · ${total}`}>
      {patients.length ? (
        <ul aria-label="Patients" className="flex flex-col divide-y divide-[#E1E7EF]">
          {patients.map((p) => (
            <PatientRow key={p.id} p={p} />
          ))}
        </ul>
      ) : (
        <p className="px-6 py-10 text-center text-sm text-[#64748B]">
          No patients yet. Make them the primary attending dentist or assign them a service from a patient&apos;s Dental care team.
        </p>
      )}
      {total > patients.length ? (
        <p className="border-t border-[#E1E7EF] px-6 py-4 text-[13px] text-[#64748B]">
          Showing the first {plural(patients.length, "patient")} by name.
        </p>
      ) : null}
    </Panel>
  );
}
