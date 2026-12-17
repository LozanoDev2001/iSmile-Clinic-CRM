"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, FileText, MessageCircle, Phone, PhoneMissed, UserCheck, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { addDays, clinicDateOf, clinicInstant, clinicMinutesOf, clinicToday, formatMinutes, minutesToTime, timeToMinutes } from "@/config/clinic";
import { cn } from "@/lib/utils";
import { CHANNEL_LABELS, labelOf } from "@/features/patients/format";
import { getOpenSlotsAction } from "@backend/features/appointments/appointments.controller";
import { searchLeadTreatmentsAction, updateLeadAction } from "@backend/features/leads/leads.controller";
import { CALL_RESULTS, FOLLOW_UP_REASONS, LOST_REASONS, MAX_LEAD_TREATMENTS } from "@backend/features/leads/lead.schema";
import type { LeadActionInput, LeadDetail, LeadOptions, LeadStage, LeadTreatment } from "@backend/features/leads/leads.types";
import { Avatar } from "@/components/shared/avatar";
import { CALL_RESULT_LABELS, formatLeadTime, nextStep, sourceColor, treatmentNames, whenLabel } from "../format";
import { TreatmentSelector } from "@/components/shared/treatment-selector";
import { BILLING_ENABLED } from "@backend/config/features";
import { callAction, firstErrorMessage } from "@/lib/call-action";
import { LeadAssessmentAnswers } from "./lead-assessment";

// Pipeline moves offered in "Move this lead to"; the treatment is changed from Lead information instead.
type ActionType = Exclude<LeadActionInput["type"], "set_services">;

const ACTION_LABELS: Record<ActionType, string> = {
  assign: "Assigned · to call",
  retry: "Stay in Assigned · no answer, try again",
  follow_up: "Follow-up · spoke to them, call back",
  book_consult: "Consult booked · book it on the calendar",
  plan_sent: "Plan sent · waiting on their decision",
  won: "Won · convert to patient",
  lost: "Terminate · not going ahead",
  reopen: "Reopen this lead",
  note: "Just add a note",
};

/** Next steps offered from each stage, following the clinic's pipeline. */
const MOVES: Record<LeadStage, ActionType[]> = {
  new: ["assign", "follow_up", "book_consult", "lost", "note"],
  assigned: ["retry", "follow_up", "book_consult", "lost", "note"],
  follow_up: ["follow_up", "book_consult", "plan_sent", "lost", "note"],
  consult_booked: ["plan_sent", "won", "lost", "note"],
  plan_sent: ["follow_up", "won", "lost", "note"],
};

// One-tap buttons for the forward pipeline steps; terminating and notes stay in "Move this lead to".
type QuickMove = Extract<ActionType, "assign" | "retry" | "follow_up" | "book_consult" | "plan_sent" | "won">;
const QUICK_MOVES: Record<QuickMove, { label: string; icon: LucideIcon }> = {
  assign: { label: "Assigned · to call", icon: Phone },
  retry: { label: "No answer · call again", icon: PhoneMissed },
  follow_up: { label: "For follow-up", icon: MessageCircle },
  book_consult: { label: "Consult booked", icon: CalendarCheck },
  plan_sent: { label: "Plan sent", icon: FileText },
  won: { label: "Won · convert to patient", icon: UserCheck },
};
const isQuickMove = (m: ActionType): m is QuickMove => m in QUICK_MOVES;

const STAGE_QUESTION: Record<LeadStage, string> = {
  new: "New enquiry. Who's calling them?",
  assigned: "Did you reach them?",
  follow_up: "What did they decide?",
  consult_booked: "How did the consult go?",
  plan_sent: "Did they accept the plan?",
};

const JOURNEY:{ stage: LeadStage | "won"; label: string }[] = [
  { stage: "new", label: "Enquiry" },
  { stage: "assigned", label: "Assigned" },
  { stage: "follow_up", label: "Spoke to them" },
  { stage: "consult_booked", label: "Consult booked" },
  { stage: "plan_sent", label: "Plan sent" },
  { stage: "won", label: "Won" },
];

// Stage chips in "Update this lead", as in the demo.
const STAGE_CHIPS: { stage: LeadStage | "won"; label: string }[] = [
  { stage: "new", label: "New" },
  { stage: "assigned", label: "Assigned" },
  { stage: "follow_up", label: "Follow-up" },
  { stage: "consult_booked", label: "Consult booked" },
  { stage: "plan_sent", label: "Plan sent" },
  { stage: "won", label: "Won" },
];

const ACTIVITY_DOT: Record<string, string> = {
  created: "bg-[#1D5296]",
  follow_up: "bg-[#8E5BD0]",
  book_consult: "fill-orange",
  plan_sent: "bg-[#1D5296]",
  won: "bg-[#2E9E63]",
  lost: "bg-[#D9483B]",
};

const card = "glass-card flex flex-col rounded-[22px] px-[18px] py-4";
const label = "flex min-w-0 flex-col gap-1.5 text-xs text-[#46566B]";
const field = "h-11 w-full rounded-xl border-[1.5px] border-[#D5DCE5] bg-white px-2.5 text-sm text-[#0E2A47] outline-none focus:border-[#0E2A47] disabled:opacity-60";
const chip = (on: boolean) => cn("h-9 rounded-full border px-3 text-[13px]", on ? "border-[#0E2A47] bg-[#0E2A47] text-white" : "border-[#D5DCE5] bg-white");

function Info({ term, children, className }: { term: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <dt className="text-[11px] text-[#5E6B7E]">{term}</dt>
      <dd className="text-[13px] [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

const QUICK_DAYS = 7;
const CALL_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
const dayFormat = new Intl.DateTimeFormat("en-PH", { weekday: "short", day: "numeric", timeZone: "UTC" });
const pickerLabel = "text-xs text-[#46566B]";

function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  return dayFormat.format(new Date(`${date}T00:00:00Z`));
}

function DayPicker({ title, value, max, onChange }: { title: string; value: string; max?: string; onChange: (day: string) => void }) {
  const today = clinicToday();
  const days = Array.from({ length: QUICK_DAYS }, (_, i) => addDays(today, i));
  const other = !days.includes(value);
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-1.5">
      <span className={pickerLabel}>{title}</span>
      <div className="flex flex-wrap gap-2">
        {days.map((d) => (
          <button key={d} type="button" aria-pressed={value === d} onClick={() => onChange(d)} className={chip(value === d)}>
            {dayLabel(d, today)}
          </button>
        ))}
        <input type="date" aria-label="Another date" value={other ? value : ""} min={today} max={max} onChange={(e) => e.target.value && onChange(e.target.value)} className={cn(chip(other), "w-[150px]")} />
      </div>
    </div>
  );
}

function TimePicker({ day, value, onChange }: { day: string; value: string; onChange: (time: string) => void }) {
  const cutoff = day === clinicToday() ? clinicMinutesOf(new Date()) : -1;
  return (
    <div role="group" aria-label="Time" className="flex flex-col gap-1.5">
      <span className={pickerLabel}>At</span>
      <div className="flex flex-wrap gap-2">
        {CALL_HOURS.map((h) => {
          const t = minutesToTime(h * 60);
          return (
            <button key={h} type="button" aria-pressed={value === t} disabled={h * 60 <= cutoff} onClick={() => onChange(t)} className={cn(chip(value === t), "disabled:opacity-40")}>
              {formatMinutes(h * 60)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function useSlots(dentistId: string, date: string, duration: number) {
  const key = `${dentistId}|${date}|${duration}`;
  const [fetched, setFetched] = useState<{ key: string; slots: number[] } | null>(null);
  useEffect(() => {
    if (!dentistId || !date) return;
    let current = true;
    getOpenSlotsAction({ dentistId, date, durationMinutes: duration }).then((r) => current && setFetched({ key: `${dentistId}|${date}|${duration}`, slots: r.success ? r.data : [] }));
    return () => {
      current = false;
    };
  }, [dentistId, date, duration]);
  return fetched?.key === key ? fetched.slots : null;
}

interface LeadPanelProps {
  lead: LeadDetail;
  options: LeadOptions;
  canUpdate: boolean;
  /** May open patient records, so a won lead can continue there. */
  canOpenPatients: boolean;
  canBook: boolean;
  /** May read health information, including an assessment sent from the website. */
  canReadMedical: boolean;
  closeHref: string;
}

export function LeadPanel({ lead: l, options, canUpdate, canOpenPatients, canBook, canReadMedical, closeHref }: LeadPanelProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pending, startTransition] = useTransition();
  const moves = l.status === "open" ? MOVES[l.stage].filter((m) => m !== "book_consult" || canBook) : l.status === "lost" ? (["reopen", "note"] as ActionType[]) : (["note"] as ActionType[]);
  const quickMoves = l.status === "open" ? moves.filter(isQuickMove) : [];
  const [type, setType] = useState<ActionType | "">("");
  const [assigneeId, setAssigneeId] = useState(l.assignee?.id ?? "");
  const [day, setDay] = useState(clinicToday());
  const [time, setTime] = useState("");
  const [choice, setChoice] = useState("");
  const [serviceId, setServiceId] = useState(l.interest?.id ?? "");
  const [dentistId, setDentistId] = useState(options.dentists[0]?.id ?? "");
  const [slot, setSlot] = useState<{ key: string; minutes: number } | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const duration = options.services.find((s) => s.id === serviceId)?.durationMinutes ?? 30;
  const slotKey = `${dentistId}|${day}|${duration}`;
  const slots = useSlots(type === "book_consult" ? dentistId : "", day, duration);
  const picked = slot?.key === slotKey ? slot.minutes : null;

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const selectMove = (next: ActionType | "") => {
    setType(next);
    // Winning needs a deliberate choice of attending dentist; booking starts from the first dentist.
    setDentistId(next === "won" ? "" : dentistId || (options.dentists[0]?.id ?? ""));
    setChoice("");
    setError("");
  };

  const pickDay = (next: string) => {
    setDay(next);
    if (time && next === clinicToday() && timeToMinutes(time) <= clinicMinutesOf(new Date())) setTime("");
  };

  const needsTime =type === "assign" || type === "retry" || type === "follow_up" || type === "plan_sent" || type === "reopen";
  const nextAt = () => (time ? clinicInstant(day, timeToMinutes(time)).toISOString() : "");

  const buildAction = (): LeadActionInput | string => {
    if (!type) return "Choose the next step.";
    if (type === "note") return note.trim().length >= 2 ? { type, note } : "Write the note.";
    if (!assigneeId) return "Choose who is handling this lead.";
    if (needsTime && !time) return "Pick the time for the next call.";
    const common = { assigneeId, note: note || null };
    switch (type) {
      case "assign":
      case "reopen":
        return { type, ...common, nextAt: nextAt() };
      case "retry":
        return { type, ...common, result: (choice || "no_answer") as (typeof CALL_RESULTS)[number], nextAt: nextAt() };
      case "follow_up":
        return choice ? { type, ...common, reason: choice as (typeof FOLLOW_UP_REASONS)[number], nextAt: nextAt() } : "Choose what they said.";
      case "plan_sent":
        return serviceId ? { type, ...common, serviceId, nextAt: nextAt() } : "Choose the treatment in the plan.";
      case "won":
        if (!l.interests.length) return "Add the treatments they want under Interested in first.";
        return dentistId ? { type, ...common, dentistId } : "Choose the attending dentist.";
      case "lost":
        return choice ? { type, ...common, reason: choice as (typeof LOST_REASONS)[number] } : "Pick a reason.";
      case "book_consult":
        return picked !== null ? { type, ...common, serviceId: serviceId || null, dentistId, date: day, startMinutes: picked, durationMinutes: duration } : "Pick an open time.";
    }
  };

  const save = () => {
    setError("");
    const action = buildAction();
    if (typeof action === "string") return setError(action);
    startTransition(async () => {
      const result = await callAction(() => updateLeadAction(l.id, action));
      if (!result.success) {
        setError(firstErrorMessage(result));
        return;
      }
      toast.success(result.message ?? "Lead updated.");
      setNote("");
      // A won lead is now a patient: continue in their record, where the chosen treatments show.
      if (action.type === "won" && result.data.patient && canOpenPatients) return router.push(`/patients/${result.data.patient.id}`);
      router.refresh();
    });
  };

  // The lead stays at its stage and keeps its caller and reminders; the server refuses if someone else changed the list meanwhile.
  const saveTreatments = async (next: LeadTreatment[]) => {
    const result = await callAction(() => updateLeadAction(l.id, { type: "set_services", serviceIds: next.map((t) => t.id), expectedServiceIds: l.interests.map((t) => t.id) }));
    if (!result.success) {
      toast.error(result.error.message);
      return false;
    }
    if (next[0] && !serviceId) setServiceId(next[0].id);
    toast.success("Treatments saved.");
    router.refresh();
    return true;
  };

  const reached = l.status === "won" ? JOURNEY.length : JOURNEY.findIndex((j) => j.stage === l.stage) + 1;
  const current = l.status === "won" ? "won" : l.stage;
  const next = nextStep(l);
  const source = l.source?.name ?? "Unknown platform";
  const channel = labelOf(CHANNEL_LABELS, l.preferredChannel);

  return (
    <dialog
      ref={dialogRef}
      aria-label={l.name}
      onClose={() => router.push(closeHref, { scroll: false })}
      onClick={(e) => {
        // Backdrop clicks land on the dialog itself; close only when the point is outside the drawer.
        const box = e.currentTarget.getBoundingClientRect();
        if (e.target === e.currentTarget && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)) e.currentTarget.close();
      }}
      className="m-0 ml-auto h-dvh max-h-dvh w-[min(640px,100vw)] max-w-none overflow-y-auto bg-[#EEF1F5] p-0 text-[#0E2A47] shadow-[-20px_0_60px_rgba(14,42,71,0.2)] backdrop:bg-[rgba(14,42,71,0.38)]"
    >
      <header className="sticky top-0 z-[2] flex items-start gap-3 border-b border-[#E3E7ED] bg-white px-5 py-4">
        <Avatar name={l.name} letters={2} className="size-[52px] text-[22px]" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[11px] tracking-[0.08em] text-[#5E6B7E] uppercase">{source}</span>
          <span className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-medium">{l.name}</h2>
            <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs", l.status === "won" ? "bg-[#E3F4EA] text-[#1F7A4D]" : l.status === "lost" ? "bg-[#EEF1F5] text-[#5E6B7E]" : "bg-[#E4EEFB] text-[#1D5296]")}>
              {l.status === "open" ? STAGE_CHIPS.find((s) => s.stage === l.stage)?.label : l.status === "won" ? "Won" : `Terminated · ${l.closedReason}`}
            </span>
            {l.hot ? <span className="rounded-md bg-[#FDECEA] px-[7px] py-[3px] text-[10px] font-semibold text-[#B42318]">HOT</span> : null}
          </span>
          <span className="text-[13px] text-[#46566B]">
            {treatmentNames(l, "Treatment not set")} · came in {whenLabel(l.createdAt)}
          </span>
        </div>
        <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close lead" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#EEF1F5] hover:bg-[#E3E7ED]">
          <X className="size-[18px]" aria-hidden />
        </button>
      </header>

      <div className="flex flex-col gap-3 p-4">
        <section aria-label="Patient journey" className={cn(card, "gap-2.5")}>
          <h3 className="text-[15px] font-medium">Patient journey</h3>
          <ol className="flex flex-wrap gap-1">
            {JOURNEY.map((j, i) => (
              <li key={j.stage} className={cn("inline-flex h-7 items-center rounded-full px-2.5 text-xs", i < reached ? "bg-[#D7F2E5] text-[#0B3D26]" : "bg-[#EEF1F5] text-[#5E6B7E]")}>
                {i < reached ? "✓ " : ""}
                {j.label}
                <span className="sr-only">{i < reached ? " (done)" : ""}</span>
              </li>
            ))}
          </ol>
          {l.appointment ? (
            <Link href={`/calendar?date=${clinicDateOf(l.appointment.startsAt)}&appt=${l.appointment.id}`} className="text-xs leading-normal text-[#1D5296] underline">
              Consult on {formatLeadTime(l.appointment.startsAt)} · open in Calendar
            </Link>
          ) : (
            <span className="text-xs leading-[1.5] text-[#5E6B7E]">Booking a consultation from the call puts the visit on the Calendar automatically.</span>
          )}
        </section>

        {canUpdate ? (
          <section aria-label="Update this lead" className={cn(card, "gap-3 border-2 border-[#CFE0F5]")}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-medium">Update this lead</h3>
              <span className="text-xs text-[#5E6B7E]">{l.attempts ? `${l.attempts} call ${l.attempts === 1 ? "attempt" : "attempts"}` : "Not called yet"}</span>
            </div>
            <ol aria-label="Stage" className="flex flex-wrap gap-1">
              {STAGE_CHIPS.map((s) => (
                <li key={s.stage} aria-current={s.stage === current ? "step" : undefined} className={cn("inline-flex h-[26px] items-center rounded-full px-2.5 text-xs", s.stage === current ? "bg-[#1D5296] text-white" : "bg-[#F4F6F9] text-[#7A8BA3]")}>
                  {s.label}
                </li>
              ))}
            </ol>
            {quickMoves.length ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-[#E3F4EA] px-3.5 py-2.5">
                <span className="text-[13px] text-[#0B3D26]">{STAGE_QUESTION[l.stage]}</span>
                <div role="group" aria-label="Next step" className="flex flex-wrap gap-2">
                  {quickMoves.map((m) => {
                    const { label, icon: Icon } = QUICK_MOVES[m];
                    return (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={type === m}
                        onClick={() => selectMove(m)}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F7A4D]",
                          type === m ? "bg-[#1F7A4D] text-white" : "border border-[#1F7A4D] bg-white text-[#1F7A4D] hover:bg-[#F2FAF5]",
                        )}
                      >
                        <Icon className="size-4" aria-hidden />
                        {m === "won" && l.patient ? "Won" : label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-3 gap-y-2.5">
              {type !== "note" ? (
                <label className={label}>
                  Receptionist calling
                  <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className={cn(field, !assigneeId && "border-[#F39A1E]")}>
                    <option value="">Choose a receptionist</option>
                    {options.staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {l.hot && !l.assignee ? <span className="text-[11px] leading-[1.4] text-[#5E6B7E]">Hot lead · call within 1 hour</span> : null}
                </label>
              ) : null}
              <label className={label}>
                Move this lead to
                <select value={type} onChange={(e) => selectMove(e.target.value as ActionType | "")} className={cn(field, !type && "border-[#F39A1E]")}>
                  <option value="">Choose the next step</option>
                  {moves.map((m) => (
                    <option key={m} value={m}>
                      {ACTION_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>
              {type === "retry" ? (
                <label className={label}>
                  Call result
                  <select value={choice || "no_answer"} onChange={(e) => setChoice(e.target.value)} className={field}>
                    {CALL_RESULTS.map((r) => (
                      <option key={r} value={r}>
                        {CALL_RESULT_LABELS[r]}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] leading-[1.4] text-[#5E6B7E]">This is call attempt {l.attempts + 1}{l.attempts + 1 >= 3 ? ". After 3 tries, consider terminating it." : "."}</span>
                </label>
              ) : null}
              {type === "follow_up" || type === "lost" ? (
                <label className={label}>
                  {type === "lost" ? "Reason" : "What they said"}
                  <select value={choice} onChange={(e) => setChoice(e.target.value)} className={cn(field, !choice && "border-[#F39A1E]")}>
                    <option value="">Choose…</option>
                    {(type === "lost" ? LOST_REASONS : FOLLOW_UP_REASONS).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {type === "plan_sent" || type === "book_consult" ? (
                <label className={label}>
                  {type === "plan_sent" ? "Treatment in the plan" : "Service"}
                  <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={field}>
                    <option value="">{type === "book_consult" ? "Not set yet" : "Choose…"}</option>
                    {options.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {type === "book_consult" || !BILLING_ENABLED ? ` · ${s.durationMinutes ?? 30} min` : ` · ₱${s.price.toLocaleString("en-PH")}`}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            {needsTime ? (
              <>
                <DayPicker title={type === "assign" ? "First call on" : type === "plan_sent" ? "Decision follow-up on" : "Call again on"} value={day} onChange={pickDay} />
                <TimePicker day={day} value={time} onChange={setTime} />
              </>
            ) : null}
            {type === "book_consult" ? (
              <>
                <DayPicker title="Day" value={day} max={addDays(clinicToday(), 90)} onChange={setDay} />
                <div role="group" aria-label="Dentist" className="flex flex-wrap gap-2">
                  {options.dentists.map((d) => (
                    <button key={d.id} type="button" aria-pressed={dentistId === d.id} onClick={() => setDentistId(d.id)} className={chip(dentistId === d.id)}>
                      {d.name}
                    </button>
                  ))}
                </div>
                <div role="group" aria-label="Open times" className="flex flex-wrap gap-2">
                  {slots === null ? <span className="text-sm text-[#5E6B7E]">Checking the schedule…</span> : null}
                  {slots?.map((m) => (
                    <button key={m} type="button" aria-pressed={picked === m} onClick={() => setSlot({ key: slotKey, minutes: m })} className={chip(picked === m)}>
                      {formatMinutes(m)}
                    </button>
                  ))}
                  {slots?.length === 0 ? <span className="text-sm text-[#5E6B7E]">No open times that day. Pick another day.</span> : null}
                </div>
                {l.patient ? null : <p className="text-xs text-[#5E6B7E]">Booking adds {l.name.split(" ")[0]} to Patients so the visit can go on the Calendar.</p>}
              </>
            ) : null}
            {type === "won" ? (
              <div role="group" aria-label="Attending dentist" className="flex flex-col gap-1.5">
                <span className={cn("text-xs", dentistId ? "text-[#46566B]" : "text-[#B4610B]")}>Attending dentist</span>
                <div className="flex flex-wrap gap-2">
                  {options.dentists.map((d) => (
                    <button key={d.id} type="button" aria-pressed={dentistId === d.id} onClick={() => setDentistId(d.id)} className={chip(dentistId === d.id)}>
                      {d.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {type ? (
              <label className={label}>
                {type === "note" ? "Note" : "Note (optional)"}
                <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className="rounded-xl border-[1.5px] border-[#D5DCE5] bg-white px-2.5 py-2 text-sm text-[#0E2A47] outline-none focus:border-[#0E2A47]" />
              </label>
            ) : null}
            {error ? (
              <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F]">
                {error}
              </p>
            ) : null}
            {type === "won" && (BILLING_ENABLED || !l.patient) ? (
              <p className="text-xs text-[#5E6B7E]">
                {!BILLING_ENABLED ? null : l.interests.length ? `Won value: the total price of ${treatmentNames(l)}.` : "Add the treatments they want under Interested in first; the won value is their total price."}
                {l.patient ? "" : `${BILLING_ENABLED ? " " : ""}Marking this lead won adds ${l.name.split(" ")[0]} to Patients, with the lead's contact details.`}
              </p>
            ) : null}
            <button
              type="button"
              disabled={pending || !type}
              onClick={save}
              className={cn("h-[46px] rounded-full text-sm text-white disabled:opacity-55", type === "won" ? "bg-[#1F7A4D] hover:brightness-110" : "btn-navy")}
            >
              {pending ? "Saving…" : type === "won" ? (l.patient ? "Mark as won" : "Mark as won and add to Patients") : "Save"}
            </button>
          </section>
        ) : null}

        <section aria-label="Lead information" className={cn(card, "gap-3")}>
          <h3 className="text-[15px] font-medium">Lead information</h3>
          <dl className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-x-3.5 gap-y-2.5">
            <Info term="Mobile">{l.phone ?? "—"}</Info>
            <Info term="Email">{l.email ?? "—"}</Info>
            <Info term="Preferred app">{channel ?? "—"}</Info>
            <Info term="Interested in" className="col-span-full">
              {canUpdate && l.status === "open" ? (
                <div className="mt-1">
                  <TreatmentSelector
                    key={l.id}
                    value={l.interests}
                    categories={options.treatmentCategories}
                    search={searchLeadTreatmentsAction}
                    max={MAX_LEAD_TREATMENTS}
                    noun="treatment"
                    highlightFirst
                    onConfirm={saveTreatments}
                    disabled={pending}
                  />
                </div>
              ) : (
                treatmentNames(l)
              )}
            </Info>
            <Info term="Platform">{source}</Info>
            <Info term="Came in">{formatLeadTime(l.createdAt)}</Info>
            <Info term="Receptionist calling">{l.assignee?.name ?? "Not assigned yet"}</Info>
            <Info term="Next step">{l.status === "open" && l.assignee ? next.text : "Not set"}</Info>
            {l.patient ? (
              <Info term="Patient">
                <Link href={`/patients/${l.patient.id}`} className="text-[#1D5296] underline">
                  {l.patient.patientNo}
                </Link>
              </Info>
            ) : null}
          </dl>
          {l.phone ? (
            <div className="flex flex-wrap gap-2">
              <a href={`tel:${l.phone.replace(/[^\d+]/g, "")}`} className="btn-navy inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] text-white">
                <Phone className="size-3.5" aria-hidden />
                Call {l.phone}
              </a>
            </div>
          ) : null}
        </section>

        {l.message ? (
          <section aria-label={`What came in from ${source}`} className={cn(card, "gap-2.5")}>
            <h3 className="text-[15px] font-medium">What came in from {source}</h3>
            <span className="text-xs text-[#5E6B7E]">{treatmentNames(l, "Treatment not set")}</span>
            <blockquote className="rounded-r-[14px] border-l-[3px] bg-[#F4F6F9] px-3.5 py-2.5 text-sm leading-[1.5] whitespace-pre-line" style={{ borderLeftColor: sourceColor(l.source?.name) }}>
              “{l.message}”
            </blockquote>
          </section>
        ) : null}

        {l.assessmentSubmittedAt ? (
          <section aria-label="Initial assessment" className={cn(card, "gap-2.5")}>
            <h3 className="text-[15px] font-medium">Initial assessment</h3>
            <span className="text-xs text-[#5E6B7E]">
              Sent from the website {whenLabel(l.assessmentSubmittedAt)} · becomes the patient&apos;s Initial Assessment when they are booked or won
            </span>
            {canReadMedical ? <LeadAssessmentAnswers leadId={l.id} /> : <p className="text-sm text-[#5E6B7E]">Only staff with access to medical details can read the answers.</p>}
          </section>
        ) : null}

        <section aria-label="Activity" className={cn(card, "gap-1")}>
          <h3 className="mb-1.5 text-[15px] font-medium">Activity</h3>
          <ol className="flex flex-col">
            {l.activities.map((a) => (
              <li key={a.id} className="flex gap-2.5 border-b border-[#EDF0F4] py-[7px] last:border-b-0">
                <span className={cn("mt-[5px] size-[9px] shrink-0 rounded-full", ACTIVITY_DOT[a.type] ?? "bg-[#7A8BA3]")} aria-hidden />
                <span className="flex flex-col gap-0.5">
                  <span className="text-[13px] leading-[1.45] whitespace-pre-line">{a.content}</span>
                  <span className="text-[11px] text-[#5E6B7E]">
                    {whenLabel(a.occurredAt)}
                    {a.actorName ? ` · ${a.actorName}` : ""}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </dialog>
  );
}
