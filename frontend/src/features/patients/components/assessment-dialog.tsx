"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { toast } from "sonner";
import { saveAssessmentAction } from "@backend/features/assessments/assessment.controller";
import type { AssessmentForm, SaveMode } from "@backend/features/assessments/assessment.schema";
import type { AssessmentDetail } from "@backend/features/assessments/assessment.types";
import { sectionsFor } from "../assessment-format";
import { QuestionField, checkAssessment, fieldId, firstErrorKey, type Errors, type Values } from "./assessment-questions";
import { callAction } from "@/lib/call-action";

const FORM_LABELS: Record<AssessmentForm, string> = { adult: "Adult form (19 and above)", child: "Child form (0–18)" };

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
  // Known from the saved assessment or the date of birth; otherwise staff choose before answering.
  const [form, setForm] = useState<AssessmentForm | null>(detail.form);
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
    if (form) document.getElementById(fieldId(firstErrorKey(found, form)))?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const save = (mode: SaveMode) => {
    setSummary("");
    if (!form) return setSummary("Choose the adult or child form first.");
    const local = checkAssessment(values, mode, form);
    const count = Object.values(local).filter(Boolean).length;
    if (count) return showErrors(local, mode === "complete" ? `${count} ${count === 1 ? "answer is" : "answers are"} still needed to complete the assessment. You can save it as a draft instead.` : "Fix the highlighted answers to save.");
    startTransition(async () => {
      const result = await callAction(() => saveAssessmentAction(patientId, values, mode, detail.version, form));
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
          <span className="text-[11px] tracking-[0.08em] text-[#5E6B7E] uppercase">
            Patient&apos;s Initial Assessment{form ? ` · ${FORM_LABELS[form]}` : ""}
          </span>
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
        {!form ? (
          <fieldset className="glass-card flex flex-col gap-3 rounded-[24px] p-5">
            <legend className="sr-only">Assessment form</legend>
            <h3 className="text-[15px] font-semibold" aria-hidden>
              Which form?
            </h3>
            <p className="text-sm text-[#5E6B7E]">There&apos;s no date of birth on file, so choose the form for this patient. It can&apos;t be changed after the first save.</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(FORM_LABELS) as AssessmentForm[]).map((f) => (
                <button key={f} type="button" onClick={() => setForm(f)} className="inline-flex h-11 items-center rounded-full border border-[#1D5296] bg-white px-5 text-sm font-medium text-[#1D5296] hover:bg-[#EEF3FB]">
                  {FORM_LABELS[f]}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        {(form ? sectionsFor(form) : []).map((s) => (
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
