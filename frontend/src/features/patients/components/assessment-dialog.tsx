"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { saveAssessmentAction } from "@backend/features/assessments/assessment.controller";
import { assessmentInputSchema, missingForCompletion, type SaveMode } from "@backend/features/assessments/assessment.schema";
import type { AssessmentDetail } from "@backend/features/assessments/assessment.types";
import { SECTIONS, asBool, asList, asText, isRequired, isWide, type AnswerKey, type Question } from "../assessment-format";
import { PhoneField } from "./phone-field";
import { callAction } from "@/lib/call-action";

type Values = Record<string, unknown>;
type Errors = Record<string, string>;

const control =
  "h-11 w-full rounded-full border border-[#D5DCE5] bg-white px-4 text-sm text-[#0E2A47] outline-none placeholder:text-[#8A97A8] focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 disabled:opacity-60 aria-invalid:border-[#B42318]";
const area = "min-h-20 w-full rounded-2xl border border-[#D5DCE5] bg-white px-4 py-2.5 text-sm text-[#0E2A47] outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 aria-invalid:border-[#B42318]";
const chip = (on: boolean) => cn("inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1.5 text-left text-[13px]", on ? "border-[#1D5296] bg-[#E4EEFB] text-[#0E2A47]" : "border-[#D5DCE5] bg-white text-[#46566B] hover:border-[#B5C7DE]");
const DATE_WORDS = [
  { id: "unknown", label: "Unknown" },
  { id: "never", label: "Never" },
];

const fieldId = (key: string) => `aq-${key}`;

function Label({ q, htmlFor }: { q: { key: AnswerKey; label: string }; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="text-[13px] leading-[1.4] text-[#46566B]">
      {q.label}
      {isRequired(q.key) ? (
        <span className="text-[#B42318]" aria-hidden>
          {" "}
          *
        </span>
      ) : null}
    </label>
  );
}

function ErrorText({ k, errors }: { k: string; errors: Errors }) {
  return errors[k] ? (
    <span id={`${fieldId(k)}-error`} role="alert" className="text-xs text-[#B42318]">
      {errors[k]}
    </span>
  ) : null;
}

/** A follow-up text box that appears when its question calls for it. */
function DetailField({ k, label, values, errors, set }: { k: AnswerKey; label: string; values: Values; errors: Errors; set: (k: string, v: unknown) => void }) {
  return (
    <div className="flex flex-col gap-1.5 border-l-2 border-[#CFE0F5] pl-3">
      <label htmlFor={fieldId(k)} className="text-xs text-[#5E6B7E]">
        {label}
      </label>
      <textarea id={fieldId(k)} rows={2} value={asText(values[k])} aria-invalid={!!errors[k] || undefined} onChange={(e) => set(k, e.target.value)} className={area} />
      <ErrorText k={k} errors={errors} />
    </div>
  );
}

function QuestionField({ q, values, errors, set }: { q: Question; values: Values; errors: Errors; set: (k: string, v: unknown) => void }) {
  const id = fieldId(q.key);
  const invalid = !!errors[q.key] || undefined;
  const describedBy = errors[q.key] ? `${id}-error` : undefined;
  let input: ReactNode;
  switch (q.kind) {
    case "yesno": {
      const b = asBool(values[q.key]);
      const choice = q.choice;
      input = (
        <>
          <select id={id} value={b === null ? "" : b ? "yes" : "no"} aria-invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(q.key, e.target.value === "" ? null : e.target.value === "yes")} className={control}>
            <option value="">Select an answer</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
          {b && choice ? (
            <div role="group" aria-label={choice.label} className="flex flex-wrap gap-1.5 border-l-2 border-[#CFE0F5] pl-3">
              {choice.options.map((o) => {
                const on = values[choice.key] === o.id;
                return (
                  <button key={o.id} type="button" aria-pressed={on} onClick={() => set(choice.key, o.id)} className={chip(on)}>
                    {o.label}
                  </button>
                );
              })}
              <ErrorText k={choice.key} errors={errors} />
            </div>
          ) : null}
          {b && q.detail ? <DetailField k={q.detail.key} label={q.detail.label} values={values} errors={errors} set={set} /> : null}
        </>
      );
      break;
    }
    case "date": {
      const v = asText(values[q.key]);
      const word = DATE_WORDS.some((w) => w.id === v);
      input = (
        <div className="flex flex-wrap gap-1.5">
          <input id={id} type="date" value={word ? "" : v} max={new Date().toISOString().slice(0, 10)} aria-invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(q.key, e.target.value || null)} className={cn(control, "min-w-0 flex-1 basis-40")} />
          {DATE_WORDS.map((w) => (
            <button key={w.id} type="button" aria-pressed={v === w.id} onClick={() => set(q.key, v === w.id ? null : w.id)} className={chip(v === w.id)}>
              {w.label}
            </button>
          ))}
        </div>
      );
      break;
    }
    case "multi": {
      const list = asList(values[q.key]) ?? [];
      const toggle = (option: string) => {
        if (list.includes(option)) return set(q.key, list.length > 1 ? list.filter((x) => x !== option) : null);
        // "None" stands alone: picking it clears the rest, picking anything else clears it.
        set(q.key, option === "none" ? ["none"] : [...list.filter((x) => x !== "none"), option]);
      };
      input = (
        <>
          <div role="group" aria-labelledby={`${id}-label`} aria-describedby={describedBy} className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))] gap-1.5">
            {q.options.map((o) => {
              const on = list.includes(o.id);
              return (
                <button key={o.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(o.id)} className={chip(on)}>
                  <span className={cn("grid size-4 shrink-0 place-items-center rounded border text-[10px]", on ? "border-[#1D5296] bg-[#1D5296] text-white" : "border-[#B5BFCC] bg-white")} aria-hidden>
                    {on ? "✓" : ""}
                  </span>
                  {o.label}
                </button>
              );
            })}
          </div>
          {q.other && list.includes("other") ? <DetailField k={q.other.key} label={q.other.label} values={values} errors={errors} set={set} /> : null}
        </>
      );
      break;
    }
    case "phone": {
      const naKey = q.notApplicableKey;
      const na = naKey ? values[naKey] === true : false;
      input = (
        <>
          <PhoneField id={id} value={na ? null : asText(values[q.key]) || null} onChange={(v) => set(q.key, v)} invalid={invalid} disabled={na} describedBy={describedBy} fieldClass={control} />
          {naKey ? (
            <label className="flex items-center gap-2 text-xs text-[#46566B]">
              <input type="checkbox" checked={na} onChange={(e) => set(naKey, e.target.checked)} className="size-4 accent-[#1D5296]" />
              No landline (not applicable)
            </label>
          ) : null}
        </>
      );
      break;
    }
    case "textarea":
      input = <textarea id={id} rows={3} value={asText(values[q.key])} aria-invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(q.key, e.target.value)} className={area} />;
      break;
    default:
      input = <input id={id} type="text" value={asText(values[q.key])} placeholder={q.placeholder} aria-invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(q.key, e.target.value)} className={control} />;
  }
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", isWide(q) && "col-span-full")}>
      <span id={`${id}-label`}>
        <Label q={q} htmlFor={q.kind === "multi" ? undefined : id} />
      </span>
      {input}
      <ErrorText k={q.key} errors={errors} />
    </div>
  );
}

/** Client-side check before sending; the server repeats it. */
function checkLocally(values: Values, mode: SaveMode): Errors {
  const parsed = assessmentInputSchema.safeParse(values);
  if (!parsed.success) return Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
  if (mode === "draft") return {};
  return Object.fromEntries(Object.entries(missingForCompletion(parsed.data)).map(([k, m]) => [k, m[0]]));
}

interface AssessmentDialogProps {
  patientId: string;
  patientName: string;
  detail: AssessmentDetail;
  closeHref: string;
}

export function AssessmentDialog({ patientId, patientName, detail, closeHref }: AssessmentDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pending, startTransition] = useTransition();
  const initial = useMemo(() => JSON.stringify(detail.values), [detail.values]);
  const [values, setValues] = useState<Values>(() => ({ ...detail.values }));
  const [errors, setErrors] = useState<Errors>({});
  const [summary, setSummary] = useState("");
  const [confirming, setConfirming] = useState(false);
  const dirty = JSON.stringify(values) !== initial;
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    dialogRef.current?.showModal();
    // Warn before a reload or tab close drops unsaved answers.
    const warn = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const set = (k: string, v: unknown) => {
    setValues((cur) => ({ ...cur, [k]: v }));
    setErrors((cur) => (cur[k] ? { ...cur, [k]: "" } : cur));
  };

  const requestClose = () => (dirty ? setConfirming(true) : dialogRef.current?.close());

  const showErrors = (found: Errors, message: string) => {
    setErrors(found);
    setSummary(message);
    const first = SECTIONS.flatMap((s) => s.groups.flatMap((g) => g.questions.flatMap((q) => [q.key, q.kind === "yesno" ? q.detail?.key : undefined, q.kind === "multi" ? q.other?.key : undefined]))).find((k) => k && found[k]);
    document.getElementById(fieldId(first ?? Object.keys(found)[0]))?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const save = (mode: SaveMode) => {
    setSummary("");
    const local = checkLocally(values, mode);
    const count = Object.values(local).filter(Boolean).length;
    if (count) return showErrors(local, mode === "complete" ? `${count} ${count === 1 ? "answer is" : "answers are"} still needed to complete the assessment. You can save it as a draft instead.` : "Fix the highlighted answers to save.");
    startTransition(async () => {
      const result = await callAction(() => saveAssessmentAction(patientId, values, mode, detail.version));
      if (!result.success) {
        const fields = Object.fromEntries(Object.entries(result.error.fields ?? {}).map(([k, m]) => [k, m[0] ?? ""]));
        return showErrors(fields, result.error.message);
      }
      toast.success(result.message ?? "Assessment saved.");
      dirtyRef.current = false;
      dialogRef.current?.close();
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Initial assessment for ${patientName}`}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClose={() => router.push(closeHref, { scroll: false })}
      className="m-auto max-h-[92dvh] w-[min(1000px,calc(100vw-24px))] max-w-none overflow-y-auto rounded-[28px] bg-[#EEF1F5] p-0 text-[#0E2A47] shadow-[0_30px_80px_rgba(14,42,71,0.3)] backdrop:bg-[rgba(14,42,71,0.38)]"
    >
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-[#E3E7ED] bg-white px-5 py-4">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[11px] tracking-[0.08em] text-[#5E6B7E] uppercase">Patient&apos;s Initial Assessment</span>
          <h2 className="truncate text-[22px] font-medium">{patientName}</h2>
        </div>
        <button type="button" onClick={requestClose} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#EEF1F5] hover:bg-[#E3E7ED]">
          <X className="size-[18px]" aria-hidden />
        </button>
      </header>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save("complete");
        }}
        className="flex flex-col gap-4 p-5"
      >
        <p className="text-xs text-[#5E6B7E]">
          <span className="text-[#B42318]">*</span> Required to complete the assessment. Drafts can be saved at any point.
        </p>
        {SECTIONS.map((s) => (
          <fieldset key={s.id} className="glass-card flex min-w-0 flex-col gap-4 rounded-[24px] p-5">
            <legend className="sr-only">{s.title}</legend>
            <h3 className="text-[15px] font-semibold" aria-hidden>
              {s.title}
            </h3>
            {s.groups.map((g, i) => (
              <div key={g.title ?? i} className="flex flex-col gap-3">
                {g.title ? <h4 className="text-[11px] tracking-[0.08em] text-[#5E6B7E] uppercase">{g.title}</h4> : null}
                {g.note ? <p className="text-xs text-[#5E6B7E]">{g.note}</p> : null}
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-x-5 gap-y-4">
                  {g.questions.map((q) => (
                    <QuestionField key={q.key} q={q} values={values} errors={errors} set={set} />
                  ))}
                </div>
              </div>
            ))}
          </fieldset>
        ))}

        <div className="sticky bottom-0 z-10 -mx-5 -mb-5 flex flex-wrap items-center justify-end gap-3 border-t border-[#E3E7ED] bg-white px-5 py-3">
          {confirming ? (
            <>
              <span className="mr-auto text-sm">Discard your unsaved changes?</span>
              <button type="button" onClick={() => setConfirming(false)} className="inline-flex h-11 items-center rounded-full border border-[#D5DCE5] bg-white px-5 text-sm">
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  dirtyRef.current = false;
                  dialogRef.current?.close();
                }}
                className="inline-flex h-11 items-center rounded-full bg-[#B42318] px-5 text-sm text-white"
              >
                Discard
              </button>
            </>
          ) : (
            <>
              {summary ? (
                <p role="alert" className="mr-auto max-w-md text-xs leading-[1.4] text-[#B42318]">
                  {summary}
                </p>
              ) : null}
              <button type="button" onClick={requestClose} className="inline-flex h-11 items-center rounded-full border border-[#D5DCE5] bg-white px-5 text-sm">
                Cancel
              </button>
              <button type="button" disabled={pending} onClick={() => save("draft")} className="inline-flex h-11 items-center rounded-full border border-[#1D5296] bg-white px-5 text-sm font-medium text-[#1D5296] disabled:opacity-60">
                Save as draft
              </button>
              <button type="submit" disabled={pending} className="fill-orange inline-flex h-11 items-center rounded-full px-6 text-sm font-medium text-[#0E2A47] hover:brightness-105 disabled:opacity-60">
                {pending ? "Saving…" : "Save assessment"}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}
