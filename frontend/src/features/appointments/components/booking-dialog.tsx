"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Clock, X } from "lucide-react";
import { toast } from "sonner";
import { addDays, addMonths, clinicDateOf, clinicToday } from "@/config/clinic";
import { cn } from "@/lib/utils";
import { BOOKING_AHEAD_MONTHS, MAX_DURATION, MAX_SERVICES_PER_BOOKING, MIN_DURATION, STAFF_BOOKING_SOURCES } from "@backend/features/appointments/appointment.schema";
import { bookAppointmentAction, getOpenDaysAction, getOpenSlotsAction, rescheduleAppointmentAction } from "@backend/features/appointments/appointments.controller";
import type { BookableDentist, BookableService, BookingOptions, BookingSource, CalendarAppointment, OpenDay } from "@backend/features/appointments/appointments.types";
import { canBookFor } from "@backend/features/providers/service-compatibility";
import { openingHoursOn, type OpeningHours } from "@backend/features/settings/settings.types";
import { PatientPicker, type PatientChoice } from "@/features/patients/components/patient-picker";
import { SOURCE_LABELS, calendarHref, formatMinutes, formatMonth, formatShortDate, type CalendarState } from "../calendar-state";
import { minutesOf } from "./appointment-card";
import { BILLING_ENABLED } from "@backend/config/features";
import { callAction } from "@/lib/call-action";

const DEFAULT_DURATION = 30;
const DURATION_STEP = 5;
const QUICK_DAYS = 6;
const QUICK_DAYS_LOOKAHEAD = 14;
const AHEAD_SHORTCUTS = Array.from({ length: BOOKING_AHEAD_MONTHS }, (_, i) => i + 1);
/** Matches the dialog's transition length, so closing waits for the fade-out. */
const CLOSE_MS = 150;

/** The next few days the clinic is open, for one-tap day picking. */
function nextOpenDays(hours: OpeningHours[], today: string) {
  const days: string[] = [];
  for (let offset = 0; offset < QUICK_DAYS_LOOKAHEAD && days.length < QUICK_DAYS; offset++) {
    const day = addDays(today, offset);
    if (!openingHoursOn(hours, day)?.closed) days.push(day);
  }
  return days;
}

/** Months from this one to the last bookable one, as YYYY-MM. */
function bookableMonths(today: string, lastBookable: string) {
  const months: string[] = [];
  for (let m = `${today.slice(0, 7)}-01`; m.slice(0, 7) <= lastBookable.slice(0, 7); m = addMonths(m, 1)) months.push(m.slice(0, 7));
  return months;
}

/** 60 → "01:00". */
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

/** A service's length and price for this dentist: their own where set, else the price list's. */
function forDentist(service: BookableService, dentist: BookableDentist | undefined) {
  const own = dentist?.overrides.find((o) => o.serviceId === service.id);
  return { durationMinutes: own?.durationMinutes ?? service.durationMinutes, price: own?.price ?? service.price };
}

/** Services under their category headings, in the clinic's category order; anything not filed goes last under Uncategorized. */
function serviceGroups(services: BookableService[], categories: BookingOptions["categories"]) {
  const known = new Set(categories.map((c) => c.key));
  const groups = categories.map((c) => ({ key: c.key, label: c.label, services: services.filter((s) => s.categoryKey === c.key) }));
  const loose = services.filter((s) => !s.categoryKey || !known.has(s.categoryKey));
  return [...groups, { key: "uncategorized", label: "Uncategorized", services: loose }].filter((g) => g.services.length);
}

/** Total length of the picked services, rounded up to a bookable length. */
function durationFor(services: { durationMinutes: number | null }[]) {
  const total = services.reduce((sum, s) => sum + (s.durationMinutes ?? 0), 0);
  if (!total) return DEFAULT_DURATION;
  return Math.min(MAX_DURATION, Math.max(MIN_DURATION, Math.ceil(total / DURATION_STEP) * DURATION_STEP));
}

function dayLabel(d: OpenDay) {
  if (!d.slots) return `${formatShortDate(d.date)} · fully booked`;
  return `${formatShortDate(d.date)} · ${d.slots} open time${d.slots === 1 ? "" : "s"}`;
}

const focusRing = "outline-none focus-visible:ring-3 focus-visible:ring-[#1D5296]/35 focus-visible:ring-offset-1";

/** Pill used for every single-choice option in the dialog. */
const chip = (on: boolean) =>
  cn(
    "inline-flex h-10 items-center justify-center rounded-full border px-4 text-[13px] whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:border-[#E3E7ED] disabled:bg-[#F4F6F9] disabled:text-[#8A97A8]",
    focusRing,
    on ? "border-[#0E2A47] bg-[#0E2A47] font-medium text-white" : "border-[#D5DCE5] bg-white text-[#0E2A47] hover:border-[#A9B6C6] hover:bg-[#F4F6F9]",
  );

const fieldLabel = "text-[13px] font-medium text-[#46566B]";
const field =
  "h-12 w-full min-w-0 rounded-2xl border border-[#D5DCE5] bg-white px-4 text-[15px] text-[#0E2A47] transition-colors outline-none hover:border-[#A9B6C6] focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 disabled:opacity-60";

function Group({ labelId, label, aside, children }: { labelId: string; label: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span id={labelId} className={fieldLabel}>
          {label}
        </span>
        {aside}
      </div>
      {children}
    </div>
  );
}

/** Stops the page behind the dialog from scrolling while it is open. */
function useScrollLock() {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, []);
}

interface BookingDialogProps {
  state: CalendarState;
  options: BookingOptions;
  /** Set when rescheduling. */
  appointment: CalendarAppointment | null;
  patient: PatientChoice | null;
  closeHref: string;
}

export function BookingDialog({ state, options, appointment, patient: initialPatient, closeHref }: BookingDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const today = clinicToday();
  const lastBookable = addMonths(today, BOOKING_AHEAD_MONTHS);
  const moving = appointment !== null;
  const serviceById = new Map(options.services.map((s) => [s.id, s]));

  const [patient, setPatient] = useState<PatientChoice | null>(
    appointment
      ? {
          id: appointment.patient.id,
          name: appointment.patient.name,
          patientNo: appointment.patient.patientNo,
        }
      : initialPatient,
  );
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [category, setCategory] = useState("");
  const [dentistId, setDentistId] = useState(
    options.lockedDentistId ?? appointment?.dentist?.id ?? options.dentists.find((d) => d.id === state.dentist)?.id ?? options.dentists[0]?.id ?? "",
  );
  // A preselected dentist doesn't narrow the services; one the person picks (or is locked to) does.
  const [dentistPicked, setDentistPicked] = useState(!!options.lockedDentistId);
  const dentist = options.dentists.find((d) => d.id === dentistId);
  const visitServiceIds = moving ? appointment.services.map((s) => s.id) : serviceIds;
  const eligible = options.dentists.filter((d) => canBookFor(d.serviceIds, visitServiceIds));
  const visitServices = serviceIds.flatMap((id) => {
    const s = serviceById.get(id);
    return s ? [forDentist(s, dentist)] : [];
  });
  const duration = moving ? minutesOf(appointment).duration : durationFor(visitServices);
  const estimate = visitServices.reduce((sum, s) => sum + s.price, 0);
  const [date, setDate] = useState(() => {
    const start = appointment ? clinicDateOf(appointment.startsAt) : state.date;
    if (start < today) return today;
    return start > lastBookable ? lastBookable : start;
  });
  const month = date.slice(0, 7);
  const quickDays = nextOpenDays(options.hours, today);
  const [advanceOpen, setAdvanceOpen] = useState(() => !quickDays.includes(date));

  // Fetched slots and the picked time belong to one dentist/day/length; they reset when that changes.
  const slotKey = `${dentistId}|${date}|${duration}`;
  const [fetched, setFetched] = useState<{
    key: string;
    slots: number[];
  } | null>(null);
  const [picked, setPicked] = useState<{ key: string; minutes: number } | null>(null);
  const slots = fetched?.key === slotKey ? fetched.slots : null;
  const slot = picked?.key === slotKey ? picked.minutes : null;

  const daysKey = `${dentistId}|${month}|${duration}`;
  const [openDays, setOpenDays] = useState<{
    key: string;
    days: OpenDay[];
  } | null>(null);
  const monthDays = openDays?.key === daysKey ? openDays.days : null;

  const [source, setSource] = useState<BookingSource>("front_desk");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const [closing, setClosing] = useState(false);

  useScrollLock();

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    if (!dentistId || !date) return;
    let current = true;
    getOpenSlotsAction({
      dentistId,
      date,
      durationMinutes: duration,
      excludeAppointmentId: appointment?.id,
    }).then((result) => {
      if (!current) return;
      if (result.success)
        setFetched({
          key: `${dentistId}|${date}|${duration}`,
          slots: result.data,
        });
      else setError(result.error.message);
    });
    return () => {
      current = false;
    };
  }, [dentistId, date, duration, appointment?.id]);

  useEffect(() => {
    if (!dentistId) return;
    let current = true;
    getOpenDaysAction({
      dentistId,
      month,
      durationMinutes: duration,
      excludeAppointmentId: appointment?.id,
    }).then((result) => {
      if (!current) return;
      if (result.success)
        setOpenDays({
          key: `${dentistId}|${month}|${duration}`,
          days: result.data,
        });
      else setError(result.error.message);
    });
    return () => {
      current = false;
    };
  }, [dentistId, month, duration, appointment?.id]);

  const requestClose = () => {
    if (closing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return dialogRef.current?.close();
    setClosing(true);
    window.setTimeout(() => dialogRef.current?.close(), CLOSE_MS);
  };

  const pickMonth = (next: string) => {
    const first = `${next}-01`;
    setDate(first < today ? today : first);
  };

  const addService = (id: string) => {
    if (!id || serviceIds.includes(id)) return;
    const next = [...serviceIds, id];
    setServiceIds(next);
    // Switch to someone who can do the whole visit, unless the dentist is fixed.
    if (options.lockedDentistId || (dentist && canBookFor(dentist.serviceIds, next))) return;
    setDentistId(options.dentists.find((d) => canBookFor(d.serviceIds, next))?.id ?? "");
  };

  const save = () => {
    setError("");
    if (!patient) return setError("Choose a patient.");
    if (!dentistId) return setError("Choose a dentist.");
    if (slot === null) return setError("Pick an open time.");
    const slotInput = {
      dentistId,
      date,
      startMinutes: slot,
      durationMinutes: duration,
    };
    startSaving(async () => {
      const result = moving
        ? await callAction(() => rescheduleAppointmentAction(appointment.id, slotInput))
        : await callAction(() => bookAppointmentAction({
            ...slotInput,
            patientId: patient.id,
            serviceIds,
            bookingSource: source,
            notes: null,
          }));
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      toast.success(result.message ?? "Saved.");
      router.push(
        calendarHref(state, {
          view: "day",
          date,
          appt: result.data.id,
          form: undefined,
          patient: undefined,
        }),
        { scroll: false },
      );
      router.refresh();
    });
  };

  const title = moving ? `Move ${appointment.patient.name}'s appointment` : "New appointment";
  const dentistName = options.dentists.find((d) => d.id === dentistId)?.name;
  const slotsOn = new Map(monthDays?.map((d) => [d.date, d.slots]));
  // The picked day stays listed even when it's closed or the month is still loading.
  const pickedLabel = monthDays === null ? formatShortDate(date) : `${formatShortDate(date)} · clinic closed`;
  const dayOptions = [...(monthDays ?? []).map((d) => ({ date: d.date, label: dayLabel(d) })), ...(slotsOn.has(date) ? [] : [{ date, label: pickedLabel }])].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const dentistServices = dentistPicked && dentist?.serviceIds.length ? new Set(dentist.serviceIds) : null;
  const unpicked = options.services.filter((s) => !serviceIds.includes(s.id) && (!category || s.categoryKey === category) && (!dentistServices || dentistServices.has(s.id)));
  const summary = slot === null ? null : `${formatShortDate(date)} · ${formatMinutes(slot)} – ${formatMinutes(slot + duration)}${dentistName ? ` · ${dentistName}` : ""}`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="booking-title"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClose={() => router.push(closeHref, { scroll: false })}
      className={cn(
        "m-auto w-[min(600px,calc(100vw-24px))] max-w-none overflow-hidden rounded-[28px] bg-[#F7F9FC] p-0 text-[#0E2A47] shadow-[0_24px_64px_rgba(14,42,71,0.28)] backdrop:bg-[#0E2A47]/40 max-sm:rounded-[22px]",
        "transition-[opacity,translate] duration-150 ease-out motion-reduce:transition-none starting:translate-y-2 starting:opacity-0",
        closing && "translate-y-2 opacity-0",
      )}
    >
      <div className="flex max-h-[min(90dvh,880px)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E3E7ED] px-5 py-4 sm:px-6">
          <h2 id="booking-title" className="min-w-0 truncate text-xl font-medium">
            {title}
          </h2>
          <button type="button" onClick={requestClose} aria-label="Close" className={cn("grid size-10 shrink-0 place-items-center rounded-full text-[#46566B] hover:bg-white", focusRing)}>
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-x-hidden overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {moving ? null : (
            <div className="flex flex-col gap-2">
              <label htmlFor="booking-patient" className={fieldLabel}>
                Patient · type a name, or pick an existing patient
              </label>
              <PatientPicker value={patient} onChange={setPatient} inputId="booking-patient" shape="rounded" placeholder="Search by name, patient no. or mobile" />
            </div>
          )}

          {moving ? null : (
            <Group
              labelId="booking-services"
              label="Service"
              aside={
                serviceIds.length ? (
                  <span className="inline-flex items-center gap-1 text-xs text-[#46566B]" aria-live="polite">
                    <Clock className="size-3.5" aria-hidden />
                    Total {hhmm(duration)}{BILLING_ENABLED ? ` · ${peso.format(estimate)}` : ""} · {serviceIds.length} service
                    {serviceIds.length === 1 ? "" : "s"}
                  </span>
                ) : null
              }
            >
              {serviceIds.length ? (
                <ul className="flex flex-wrap gap-2">
                  {serviceIds.map((id) => {
                    const s = serviceById.get(id);
                    const name = s?.name ?? "Removed service";
                    return (
                      <li key={id} className="inline-flex h-10 max-w-full items-center gap-2 rounded-full border border-[#BCD3F2] bg-[#E4EEFB] pr-1 pl-3.5 text-[13px]">
                        <span className="min-w-0 truncate font-medium">{name}</span>
                        {s?.durationMinutes ? <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] text-[#46566B] tabular-nums">{hhmm(s.durationMinutes)}</span> : null}
                        <button
                          type="button"
                          aria-label={`Remove ${name}`}
                          onClick={() => setServiceIds((ids) => ids.filter((x) => x !== id))}
                          className={cn("grid size-8 shrink-0 place-items-center rounded-full text-[#46566B] hover:bg-white hover:text-[#A1301F]", focusRing)}
                        >
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {serviceIds.length < MAX_SERVICES_PER_BOOKING && options.categories.length ? (
                <select aria-label="Service category" value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
                  <option value="">All service categories</option>
                  {options.categories.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              ) : null}
              {dentistServices ? <p className="text-xs text-[#46566B]">Showing {dentist?.name}&apos;s services.</p> : null}
              {serviceIds.length < MAX_SERVICES_PER_BOOKING && !unpicked.length ? (
                <p className="text-xs text-[#5E6B7E]">No more services to add{category ? " in this category" : ""}.</p>
              ) : null}
              {serviceIds.length < MAX_SERVICES_PER_BOOKING && unpicked.length ? (
                <select aria-labelledby="booking-services" value="" onChange={(e) => addService(e.target.value)} className={cn(field, serviceIds.length > 0 && "border-dashed text-[#1D5296]")}>
                  <option value="">{serviceIds.length ? "+ Add another service" : "Choose a service"}</option>
                  {serviceGroups(unpicked, options.categories).map((g) => (
                    <optgroup key={g.key} label={g.label}>
                      {g.services.map((s) => {
                        const own = forDentist(s, dentistServices ? dentist : undefined);
                        return (
                          <option key={s.id} value={s.id}>
                            {s.name}
                            {own.durationMinutes ? ` · ${hhmm(own.durationMinutes)}` : ""}
                            {BILLING_ENABLED ? ` · ${peso.format(own.price)}` : ""}
                          </option>
                        );
                      })}
                    </optgroup>
                  ))}
                </select>
              ) : null}
            </Group>
          )}

          {options.lockedDentistId ? null : (
            <Group labelId="booking-dentist" label="Dentist">
              <div className="flex flex-wrap gap-2">
                {eligible.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={dentistId === d.id}
                    onClick={() => {
                      setDentistId(d.id);
                      setDentistPicked(true);
                    }}
                    className={chip(dentistId === d.id)}
                  >
                    {d.name}
                    {d.serviceIds.length ? null : <span className="ml-1.5 text-[11px] opacity-75">· Not set up</span>}
                  </button>
                ))}
                {options.dentists.length ? null : <span className="text-sm text-[#5E6B7E]">No dentists yet. Invite one in Settings › Team &amp; roles.</span>}
                {options.dentists.length && !eligible.length ? (
                  <span className="text-sm text-[#7A4300]">No dentist is assigned to every chosen service. Remove a service or assign it in Settings › {BILLING_ENABLED ? "Services & prices" : "Team & roles"}.</span>
                ) : null}
              </div>
              {dentist && !dentist.serviceIds.length && visitServiceIds.length ? (
                <p className="mt-2 text-xs text-[#5E6B7E]">This dentist&apos;s services aren&apos;t set up yet, so suitability isn&apos;t verified.</p>
              ) : null}
            </Group>
          )}

          <Group labelId="booking-days" label={`Next ${QUICK_DAYS} days`}>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {quickDays.map((d) => {
                const full = slotsOn.get(d) === 0;
                return (
                  <button key={d} type="button" aria-pressed={date === d} disabled={full} onClick={() => setDate(d)} className={cn(chip(date === d), "px-2")}>
                    {formatShortDate(d)}
                    {full ? <span className="sr-only"> (fully booked)</span> : null}
                  </button>
                );
              })}
            </div>
          </Group>

          <div className="flex flex-col gap-2">
            <details open={advanceOpen} onToggle={(e) => setAdvanceOpen(e.currentTarget.open)} className="group rounded-2xl border border-[#E3E7ED] bg-white/80">
              <summary className={cn("flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 [&::-webkit-details-marker]:hidden", focusRing)}>
                <span className="text-[13px] font-semibold">Book in advance · up to {BOOKING_AHEAD_MONTHS} months</span>
                <span className="flex items-center gap-2 text-xs text-[#5E6B7E]">
                  {quickDays.includes(date) ? null : <span className="font-medium text-[#1D5296]">{formatShortDate(date)}</span>}
                  <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                </span>
              </summary>
              <div className="flex flex-col gap-3 border-t border-[#EDF0F4] px-4 pt-3 pb-4">
                <div className="flex flex-wrap gap-2">
                  {AHEAD_SHORTCUTS.map((months) => {
                    const d = addMonths(today, months);
                    return (
                      <button key={months} type="button" aria-pressed={date === d} onClick={() => setDate(d)} className={chip(date === d)}>
                        In {months} month{months > 1 ? "s" : ""} · {formatShortDate(d)}
                      </button>
                    );
                  })}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={cn(fieldLabel, "flex min-w-0 flex-col gap-1.5")}>
                    Month
                    <select value={month} onChange={(e) => pickMonth(e.target.value)} className={cn(field, "h-11 text-sm")}>
                      {bookableMonths(today, lastBookable).map((m) => (
                        <option key={m} value={m}>
                          {formatMonth(`${m}-01`)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={cn(fieldLabel, "flex min-w-0 flex-col gap-1.5")}>
                    Day
                    <select value={date} onChange={(e) => setDate(e.target.value)} disabled={monthDays === null} className={cn(field, "h-11 text-sm")}>
                      {dayOptions.map((d) => (
                        <option key={d.date} value={d.date}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </details>
            <p className="text-xs font-medium text-[#1D5296]" aria-live="polite">
              {date === today ? "Booking for today" : `Booking for ${formatShortDate(date)}`}
            </p>
          </div>

          <Group
            labelId="booking-times"
            label={`Open times${dentistName ? ` for ${dentistName}` : ""}`}
            aside={
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DCEAFB] px-2.5 py-1 text-xs font-medium text-[#1D5296]">
                <Clock className="size-3.5" aria-hidden />
                Duration {hhmm(duration)} · {slot === null ? "pick a time to see when it ends" : `ends ${formatMinutes(slot + duration)}`}
              </span>
            }
          >
            <div aria-live="polite">
              {slots === null ? <p className="text-sm text-[#5E6B7E]">Checking the schedule…</p> : null}
              {slots?.length === 0 ? (
                <p className="rounded-2xl bg-white px-4 py-3 text-sm text-[#5E6B7E]">No open times. The clinic may be closed, or this day is fully booked. Pick another day.</p>
              ) : null}
            </div>
            {slots?.length ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
                {slots.map((m) => (
                  <button key={m} type="button" aria-pressed={slot === m} onClick={() => setPicked({ key: slotKey, minutes: m })} className={cn(chip(slot === m), "px-2 tabular-nums")}>
                    {formatMinutes(m)}
                  </button>
                ))}
              </div>
            ) : null}
          </Group>

          {moving ? null : (
            <Group labelId="booking-source" label="Booked via">
              <div className="flex flex-wrap gap-2">
                {STAFF_BOOKING_SOURCES.map((s) => (
                  <button key={s} type="button" aria-pressed={source === s} onClick={() => setSource(s)} className={chip(source === s)}>
                    {SOURCE_LABELS[s]}
                  </button>
                ))}
              </div>
            </Group>
          )}
        </div>

        <footer className="flex shrink-0 flex-col gap-2.5 border-t border-[#E3E7ED] bg-[#F7F9FC] px-5 pt-3 pb-5 sm:px-6">
          {error ? (
            <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F]">
              {error}
            </p>
          ) : null}
          <p className="truncate text-center text-[13px] text-[#5E6B7E]" aria-live="polite">
            {summary ?? "No time picked yet"}
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className={cn(
              "h-[52px] w-full rounded-full bg-gradient-to-r from-[#1D4E86] to-[#0E2A47] text-[15px] font-medium text-white shadow-[0_6px_16px_rgba(14,42,71,0.25)] transition-[filter] hover:brightness-110 disabled:opacity-60",
              focusRing,
            )}
          >
            {saving ? "Saving…" : moving ? "Move appointment" : "Book appointment"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

