"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPlus, History, ImageIcon, ListChecks, Stethoscope, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { endFindingAction, recordFindingAction } from "@backend/features/dental-chart/dental-chart.controller";
import { OBSERVED_CONDITIONS, SURFACE_CONDITIONS, type Condition, type EndReason, type FindingStatus } from "@backend/features/dental-chart/dental-chart.schema";
import type { ToothDetail, ToothFindingEntry, ToothMark } from "@backend/features/dental-chart/dental-chart.types";
import { isPatientRight, isPrimary, isUpper, quadrantName, surfacesFor, toothName, type Surface } from "@backend/features/dental-chart/teeth";
import { CONDITION_CODE, CONDITION_LABEL, END_REASON_LABEL, STATE_STYLE, STATUS_LABEL, SURFACE_CODE, SURFACE_LABEL } from "../dental-format";
import { formatDateTime } from "../format";
import { ToothShape } from "./tooth-shape";
import { callAction, firstErrorMessage } from "@/lib/call-action";

const card = "glass-card flex flex-col gap-3 rounded-[22px] px-[18px] py-4";
const label = "flex min-w-0 flex-col gap-1.5 text-xs text-[#46566B]";
const field = "h-11 w-full rounded-xl border-[1.5px] border-[#D5DCE5] bg-white px-2.5 text-sm text-[#0E2A47] outline-none focus:border-[#0E2A47]";
const chip = (on: boolean) => cn("h-9 rounded-full border px-3 text-[13px]", on ? "border-[#0E2A47] bg-[#0E2A47] text-white" : "border-[#D5DCE5] bg-white text-[#0E2A47]");
const pillButton = "h-8 rounded-full border border-[#D5DCE5] bg-white px-3 text-xs text-[#0E2A47] hover:border-[#B5C7DE] disabled:opacity-60";

const FOUND: Condition[] = ["caries", "fracture", "missing"];
const TREATMENTS: Condition[] = ["filling", "root_canal", "crown", "implant", "extracted"];

const STATUS_TONE: Record<FindingStatus, string> = {
  existing: "bg-[#EEF1F5] text-[#46566B]",
  planned: "bg-[#EFE7FB] text-[#5B3A9A]",
  completed: "bg-[#D9E7F8] text-[#1D5296]",
};

/** Fill for a surface that carries a mark: problems red, planned purple, done blue. */
function surfaceTone(marks: ToothMark[], surface: Surface) {
  const on = marks.filter((m) => m.surfaces.includes(surface));
  if (on.some((m) => m.condition === "caries" || m.condition === "fracture")) return "bg-[#FBD9D4] text-[#A1301F]";
  if (on.some((m) => m.status === "planned")) return "bg-[#EFE7FB] text-[#5B3A9A]";
  if (on.length) return "bg-[#D9E7F8] text-[#1D5296]";
  return "bg-white text-[#5E6B7E]";
}

// Odontogram segments: four trapezoids around a centre square; clip-path also limits each button's hit area.
const SEGMENT = {
  top: { clip: "polygon(4% 0, 96% 0, 68% 28%, 32% 28%)", align: "items-start pt-[6%]" },
  left: { clip: "polygon(0 4%, 28% 32%, 28% 68%, 0 96%)", align: "justify-start pl-[7%]" },
  centre: { clip: "polygon(32% 32%, 68% 32%, 68% 68%, 32% 68%)", align: "" },
  right: { clip: "polygon(100% 4%, 100% 96%, 72% 68%, 72% 32%)", align: "justify-end pr-[7%]" },
  bottom: { clip: "polygon(4% 100%, 32% 72%, 68% 72%, 96% 100%)", align: "items-end pb-[6%]" },
};

/** Five-surface map as drawn on the chart: facial and oral above/below, mesial toward the midline. */
function SurfaceMap({ tooth, marks, picked, onToggle }: { tooth: string; marks: ToothMark[]; picked: Surface[]; onToggle?: (s: Surface) => void }) {
  const [mesial, distal, centre, facial, oral] = surfacesFor(tooth);
  const [top, bottom] = isUpper(tooth) ? [facial, oral] : [oral, facial];
  const [left, right] = isPatientRight(tooth) ? [distal, mesial] : [mesial, distal];
  const segment = (s: Surface, place: keyof typeof SEGMENT) => (
    <button
      key={s}
      type="button"
      disabled={!onToggle}
      aria-pressed={onToggle ? picked.includes(s) : undefined}
      aria-label={SURFACE_LABEL[s]}
      title={SURFACE_LABEL[s]}
      onClick={() => onToggle?.(s)}
      style={{ clipPath: SEGMENT[place].clip }}
      className={cn(
        "absolute inset-0 flex items-center justify-center text-xs font-semibold transition-colors outline-none enabled:hover:brightness-95 focus-visible:bg-[#CFE0F5] disabled:cursor-default",
        picked.includes(s) ? "bg-[#0E2A47] text-white" : surfaceTone(marks, s),
        SEGMENT[place].align,
      )}
    >
      {SURFACE_CODE[s]}
    </button>
  );
  return (
    <div className="relative size-[136px] shrink-0 overflow-hidden rounded-[34%] bg-[#D5DCE5] outline-[1.5px] outline-[#C5CFDB] outline-solid">
      {segment(top, "top")}
      {segment(left, "left")}
      {segment(centre, "centre")}
      {segment(right, "right")}
      {segment(bottom, "bottom")}
    </div>
  );
}

function CardTitle({ icon: Icon, title, count }: { icon: LucideIcon; title: string; count?: number }) {
  return (
    <h3 className="flex items-center gap-2.5 text-[15px] font-medium">
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#E4EEFB] text-[#1D5296]">
        <Icon className="size-4" aria-hidden />
      </span>
      {title}
      {count ? <span className="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#EEF1F5] px-2 text-xs text-[#46566B] tabular-nums">{count}</span> : null}
    </h3>
  );
}

function ConditionChoices({ title, options, value, onPick }: { title: string; options: Condition[]; value: Condition | ""; onPick: (c: Condition | "") => void }) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-1.5">
      <span className="text-[11px] tracking-[0.06em] text-[#5E6B7E] uppercase">{title}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((c) => {
          const on = value === c;
          return (
            <button
              key={c}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(on ? "" : c)}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full border pr-3.5 pl-1.5 text-[13px] transition-colors",
                on ? "border-[#0E2A47] bg-[#0E2A47] text-white" : "border-[#D5DCE5] bg-white text-[#0E2A47] hover:border-[#B5C7DE]",
              )}
            >
              <span className={cn("inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold", on ? "bg-white/15" : "bg-[#EEF1F5] text-[#46566B]")}>{CONDITION_CODE[c]}</span>
              {CONDITION_LABEL[c]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RecordForm({ patientId, detail, onSaved }: { patientId: string; detail: ToothDetail; onSaved: () => void }) {
  const [pending, startTransition] = useTransition();
  const [condition, setCondition] = useState<Condition | "">("");
  const [status, setStatus] = useState<FindingStatus>("planned");
  const [surfaces, setSurfaces] = useState<Surface[]>([]);
  const [diagnosis, setDiagnosis] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const observed = condition !== "" && OBSERVED_CONDITIONS.includes(condition);
  const bySurface = condition !== "" && SURFACE_CONDITIONS.includes(condition);
  const treatments = TREATMENTS.filter((c) => c !== "implant" || !isPrimary(detail.tooth));

  const pickCondition = (next: Condition | "") => {
    setCondition(next);
    setError("");
    if (next && OBSERVED_CONDITIONS.includes(next)) setStatus("existing");
    else if (status === "existing" && observed) setStatus("planned");
    if (!next || !SURFACE_CONDITIONS.includes(next)) setSurfaces([]);
  };

  const toggle = (s: Surface) => setSurfaces((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const save = () => {
    if (!condition) return setError("Choose the condition or treatment.");
    if (bySurface && !surfaces.length) return setError("Tap the affected surfaces on the tooth map.");
    setError("");
    startTransition(async () => {
      const result = await callAction(() => recordFindingAction(patientId, {
        tooth: detail.tooth,
        condition,
        status,
        surfaces,
        diagnosis,
        notes,
      }));
      if (!result.success) return setError(firstErrorMessage(result));
      toast.success(result.message ?? "Saved.");
      setCondition("");
      setSurfaces([]);
      setDiagnosis("");
      setNotes("");
      onSaved();
    });
  };

  return (
    <section aria-label="Record on this tooth" className={cn(card, "border-2 border-[#CFE0F5]")}>
      <CardTitle icon={ClipboardPlus} title="Record on this tooth" />
      <div className="flex flex-wrap items-start gap-5 max-sm:justify-center">
        <div className="flex flex-col items-center gap-2">
          <SurfaceMap tooth={detail.tooth} marks={detail.summary.marks} picked={surfaces} onToggle={bySurface ? toggle : undefined} />
          <span className={cn("max-w-[136px] text-center text-[11px] leading-[1.4]", bySurface ? "font-medium text-[#1D5296]" : "text-[#5E6B7E]")}>
            {bySurface ? `Tap the affected surfaces${surfaces.length ? ` · ${surfaces.length} picked` : ""}` : condition ? "Whole tooth" : "Coloured surfaces have findings"}
          </span>
        </div>
        <div className="flex min-w-[240px] flex-1 flex-col gap-3">
          <ConditionChoices title="Found on examination" options={FOUND} value={condition} onPick={pickCondition} />
          <ConditionChoices title="Treatment" options={treatments} value={condition} onPick={pickCondition} />
          {condition && !observed ? (
            <div role="group" aria-label="Status" className="flex flex-wrap gap-2 border-t border-[#E3E7ED] pt-3">
              {(["planned", "completed", "existing"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={chip(status === s)}>
                  {s === "existing" ? "Already there (from before)" : STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <label className={label}>
        Diagnosis
        <input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} maxLength={300} placeholder="e.g. Deep occlusal caries, reversible pulpitis" className={field} />
      </label>
      <label className={label}>
        Clinical notes
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          maxLength={2000}
          className="rounded-xl border-[1.5px] border-[#D5DCE5] bg-white px-2.5 py-2 text-sm text-[#0E2A47] outline-none focus:border-[#0E2A47]"
        />
      </label>
      {error ? (
        <p role="alert" className="text-xs text-[#B42318]">
          {error}
        </p>
      ) : null}
      <button type="button" onClick={save} disabled={pending || !condition} className="btn-navy h-[46px] rounded-full text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Saving…" : "Save to chart"}
      </button>
    </section>
  );
}

function FindingRow({ f, patientId, canUpdate, onSaved }: { f: ToothFindingEntry; patientId: string; canUpdate: boolean; onSaved: () => void }) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const close = (reason: EndReason) =>
    startTransition(async () => {
      const result = await callAction(() => endFindingAction(patientId, f.id, reason));
      if (!result.success) return void toast.error(result.error.message);
      toast.success(result.message ?? "Updated.");
      onSaved();
    });
  return (
    <li className="flex flex-col gap-1.5 rounded-2xl bg-[#F4F6F9] px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">
          {CONDITION_LABEL[f.condition]}
          {f.surfaces.length ? ` · ${f.surfaces.map((s) => SURFACE_LABEL[s]).join(", ")}` : ""}
        </span>
        <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs", STATUS_TONE[f.status])}>{STATUS_LABEL[f.status]}</span>
      </div>
      {f.diagnosis ? <p className="text-[13px]">{f.diagnosis}</p> : null}
      {f.notes ? <p className="text-[13px] leading-[1.45] whitespace-pre-line text-[#46566B]">{f.notes}</p> : null}
      <span className="text-[11px] text-[#5E6B7E]">
        {f.recordedBy ?? "Unknown"} · {formatDateTime(f.recordedAt)}
      </span>
      {canUpdate ? (
        <div className="flex flex-wrap gap-1.5">
          {f.status === "planned" ? (
            <button type="button" disabled={pending} onClick={() => close("completed")} className={pillButton}>
              Mark done
            </button>
          ) : (
            <button type="button" disabled={pending} onClick={() => close("resolved")} className={pillButton}>
              Resolved
            </button>
          )}
          {confirming ? (
            <>
              <button type="button" disabled={pending} onClick={() => close("error")} className="h-8 rounded-full bg-[#B42318] px-3 text-xs text-white disabled:opacity-60">
                Remove as error
              </button>
              <button type="button" onClick={() => setConfirming(false)} className={pillButton}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className={cn(pillButton, "text-[#B42318]")}>
              Entered in error
            </button>
          )}
        </div>
      ) : null}
    </li>
  );
}

/** Every recording and closing, newest first. Nothing is ever deleted, so this is the tooth's audit trail. */
function historyOf(findings: ToothFindingEntry[]) {
  const events = findings.flatMap((f) => {
    const what = `${CONDITION_LABEL[f.condition]}${f.surfaces.length ? ` (${f.surfaces.map((s) => SURFACE_CODE[s]).join(", ")})` : ""}`;
    const recorded = {
      key: `${f.id}-r`,
      at: f.recordedAt,
      who: f.recordedBy,
      text: `Recorded ${what} · ${STATUS_LABEL[f.status].toLowerCase()}`,
      error: f.endReason === "error",
    };
    if (!f.endedAt || !f.endReason) return [recorded];
    return [
      recorded,
      {
        key: `${f.id}-e`,
        at: f.endedAt,
        who: f.endedBy,
        text: `${END_REASON_LABEL[f.endReason]}: ${what}`,
        error: false,
      },
    ];
  });
  return events.sort((a, b) => b.at.getTime() - a.at.getTime());
}

interface ToothPanelProps {
  patientId: string;
  patientName: string;
  detail: ToothDetail;
  canUpdate: boolean;
  closeHref: string;
}

export function ToothPanel({ patientId, patientName, detail: d, canUpdate, closeHref }: ToothPanelProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const style = STATE_STYLE[d.summary.state];
  const open = d.findings.filter((f) => !f.endedAt);
  const history = historyOf(d.findings);
  const refresh = () => router.refresh();

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Tooth ${d.tooth}`}
      onClose={() => router.push(closeHref, { scroll: false })}
      onClick={(e) => {
        // Backdrop clicks land on the dialog itself; close only when the point is outside the drawer.
        const box = e.currentTarget.getBoundingClientRect();
        if (e.target === e.currentTarget && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)) e.currentTarget.close();
      }}
      className="m-0 ml-auto h-dvh max-h-dvh w-[min(640px,100vw)] max-w-none overflow-y-auto bg-[#EEF1F5] p-0 text-[#0E2A47] shadow-[-20px_0_60px_rgba(14,42,71,0.2)] backdrop:bg-[rgba(14,42,71,0.38)]"
    >
      <header className="sticky top-0 z-[2] flex items-center gap-4 border-b border-[#E3E7ED] bg-white px-5 py-4">
        <span className="grid h-[104px] w-[76px] shrink-0 place-items-center rounded-[22px] bg-[radial-gradient(circle_at_50%_40%,#FFFFFF_0%,#E6ECF4_100%)] ring-1 ring-[#E3E7ED] [--tooth-scale:0.75]">
          <ToothShape tooth={d.tooth} state={d.summary.state} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[11px] tracking-[0.08em] text-[#5E6B7E] uppercase">
            {quadrantName(d.tooth)} · {isPrimary(d.tooth) ? "primary" : "permanent"} · {patientName}
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-medium max-sm:text-xl">
              Tooth {d.tooth} · {toothName(d.tooth)}
            </h2>
            <span
              className="inline-flex h-6 items-center rounded-full border px-2.5 text-xs"
              style={{
                background: style.fill,
                borderColor: style.stroke,
                color: style.text,
              }}
            >
              {style.label}
            </span>
          </span>
        </div>
        <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close tooth record" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#EEF1F5] hover:bg-[#E3E7ED]">
          <X className="size-[18px]" aria-hidden />
        </button>
      </header>

      <div className="flex flex-col gap-3 p-4">
        {canUpdate ? (
          <RecordForm key={d.tooth} patientId={patientId} detail={d} onSaved={refresh} />
        ) : (
          <section aria-label="Surfaces" className={cn(card, "flex-row items-center")}>
            <SurfaceMap tooth={d.tooth} marks={d.summary.marks} picked={[]} />
            <span className="text-xs leading-[1.5] text-[#5E6B7E]">Coloured surfaces carry a finding. Only dental staff with full Visit history access can update the chart.</span>
          </section>
        )}

        <section aria-label="Current findings" className={card}>
          <CardTitle icon={Stethoscope} title="Conditions and diagnoses" count={open.length} />
          {open.length ? (
            <ul className="flex flex-col gap-2">
              {open.map((f) => (
                <FindingRow key={f.id} f={f} patientId={patientId} canUpdate={canUpdate} onSaved={refresh} />
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[#5E6B7E]">Nothing recorded on this tooth.</p>
          )}
        </section>

        <section aria-label="Treatment plan" className={card}>
          <CardTitle icon={ListChecks} title="Treatment plan and history" count={d.treatments.length} />
          {d.treatments.length ? (
            <ul className="flex flex-col gap-2">
              {d.treatments.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                  <span>{t.service}</span>
                  <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs", t.done ? STATUS_TONE.completed : STATUS_TONE.planned)}>
                    {t.done ? `Done${t.doneAt ? ` · ${formatDateTime(t.doneAt)}` : ""}${t.dentist ? ` · ${t.dentist}` : ""}` : "Planned"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[#5E6B7E]">No treatment-plan items for this tooth.</p>
          )}
        </section>

        <section aria-label="Images" className={card}>
          <CardTitle icon={ImageIcon} title="Images" count={d.files.length} />
          {d.files.length ? (
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {d.files.map((f) => (
                <li key={f.id} className="flex flex-wrap justify-between gap-2">
                  <span className="[overflow-wrap:anywhere]">{f.filename}</span>
                  <span className="text-xs text-[#5E6B7E]">{[formatDateTime(f.uploadedAt), f.uploadedBy].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-[#5E6B7E]">No images linked to this tooth yet. Image upload isn&apos;t set up in iSmile yet.</p>
          )}
        </section>

        <section aria-label="Clinical history" className={card}>
          <CardTitle icon={History} title="Clinical history" count={history.length} />
          {history.length ? (
            <ol className="flex flex-col">
              {history.map((h, i) => (
                <li key={h.key} className="flex gap-3">
                  <span className="flex flex-col items-center" aria-hidden>
                    <span className="mt-1.5 size-2.5 rounded-full bg-[#1D5296]" />
                    {i < history.length - 1 ? <span className="w-px flex-1 bg-[#D5DCE5]" /> : null}
                  </span>
                  <span className="flex flex-col gap-0.5 pb-3">
                    <span className={cn("text-[13px]", h.error && "text-[#7A8BA3] line-through")}>{h.text}</span>
                    <span className="text-[11px] text-[#5E6B7E]">
                      {h.who ?? "Unknown"} · {formatDateTime(h.at)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[13px] text-[#5E6B7E]">No changes recorded yet.</p>
          )}
        </section>
      </div>
    </dialog>
  );
}
