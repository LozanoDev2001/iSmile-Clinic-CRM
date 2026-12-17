"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { assessmentInputSchema, missingForCompletion, type AssessmentForm, type SaveMode } from "@backend/features/assessments/assessment.schema";
import { asBool, asList, asText, isRequired, isWide, questionKeys, sectionsFor, type AnswerKey, type Question } from "../assessment-format";
import { PhoneField } from "./phone-field";

export type Values = Record<string, unknown>;
export type Errors = Record<string, string>;

/** Visual styling for the question fields, so the CRM and the clinic website can each match their own design. */
export interface QuestionTheme {
  control: string;
  area: string;
  chip: (on: boolean) => string;
  box: (on: boolean) => string;
  label: string;
  detailLabel: string;
  detailRail: string;
  error: string;
  checkbox: string;
  /** "select" shows Yes/No as a dropdown; "buttons" as two radio buttons. */
  yesNo: "select" | "buttons";
}

export const CRM_THEME: QuestionTheme = {
  control:
    "h-11 w-full rounded-full border border-[#D5DCE5] bg-white px-4 text-sm text-[#0E2A47] outline-none placeholder:text-[#8A97A8] focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 disabled:opacity-60 aria-invalid:border-[#B42318]",
  area: "min-h-20 w-full rounded-2xl border border-[#D5DCE5] bg-white px-4 py-2.5 text-sm text-[#0E2A47] outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 aria-invalid:border-[#B42318]",
  chip: (on) => cn("inline-flex min-h-9 items-center gap-2 rounded-full border px-3 py-1.5 text-left text-[13px]", on ? "border-[#1D5296] bg-[#E4EEFB] text-[#0E2A47]" : "border-[#D5DCE5] bg-white text-[#46566B] hover:border-[#B5C7DE]"),
  box: (on) => cn("grid size-4 shrink-0 place-items-center rounded border text-[10px]", on ? "border-[#1D5296] bg-[#1D5296] text-white" : "border-[#B5BFCC] bg-white"),
  label: "text-[13px] leading-[1.4] text-[#46566B]",
  detailLabel: "text-xs text-[#5E6B7E]",
  detailRail: "border-l-2 border-[#CFE0F5] pl-3",
  error: "text-xs text-[#B42318]",
  checkbox: "flex items-center gap-2 text-xs text-[#46566B] [&_input]:size-4 [&_input]:accent-[#1D5296]",
  yesNo: "select",
};

const DATE_WORDS = [
  { id: "unknown", label: "Unknown" },
  { id: "never", label: "Never" },
];
const YES_NO = [
  { id: "yes", label: "Yes", value: true },
  { id: "no", label: "No", value: false },
];

export const fieldId = (key: string) => `aq-${key}`;

function Label({ q, htmlFor, theme }: { q: { key: AnswerKey; label: string }; htmlFor?: string; theme: QuestionTheme }) {
  const Tag = htmlFor ? "label" : "span";
  return (
    <Tag htmlFor={htmlFor} className={theme.label}>
      {q.label}
      {isRequired(q.key) ? (
        <span className="text-[#B42318]" aria-hidden>
          {" "}
          *
        </span>
      ) : null}
    </Tag>
  );
}

function ErrorText({ k, errors, theme }: { k: string; errors: Errors; theme: QuestionTheme }) {
  return errors[k] ? (
    <span id={`${fieldId(k)}-error`} role="alert" className={theme.error}>
      {errors[k]}
    </span>
  ) : null;
}

/** A follow-up text box that appears when its question calls for it. */
function DetailField({ k, label, values, errors, set, theme }: { k: AnswerKey; label: string; values: Values; errors: Errors; set: (k: string, v: unknown) => void; theme: QuestionTheme }) {
  return (
    <div className={cn("flex flex-col gap-1.5", theme.detailRail)}>
      <label htmlFor={fieldId(k)} className={theme.detailLabel}>
        {label}
      </label>
      <textarea id={fieldId(k)} rows={2} value={asText(values[k])} aria-invalid={!!errors[k] || undefined} onChange={(e) => set(k, e.target.value)} className={theme.area} />
      <ErrorText k={k} errors={errors} theme={theme} />
    </div>
  );
}

export function QuestionField({ q, values, errors, set, theme = CRM_THEME }: { q: Question; values: Values; errors: Errors; set: (k: string, v: unknown) => void; theme?: QuestionTheme }) {
  const id = fieldId(q.key);
  const invalid = !!errors[q.key] || undefined;
  const describedBy = errors[q.key] ? `${id}-error` : undefined;
  const asGroup = q.kind === "multi" || (q.kind === "yesno" && theme.yesNo === "buttons");
  let input: ReactNode;
  switch (q.kind) {
    case "yesno": {
      const b = asBool(values[q.key]);
      const choice = q.choice;
      input = (
        <>
          {theme.yesNo === "buttons" ? (
            <div role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={describedBy} className="flex flex-wrap gap-2">
              {YES_NO.map((o, i) => (
                <label key={o.id} className={cn(theme.chip(b === o.value), "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-700")}>
                  <input id={i === 0 ? id : undefined} type="radio" name={id} checked={b === o.value} onChange={() => set(q.key, o.value)} className="sr-only" />
                  {o.label}
                </label>
              ))}
            </div>
          ) : (
            <select id={id} value={b === null ? "" : b ? "yes" : "no"} aria-invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(q.key, e.target.value === "" ? null : e.target.value === "yes")} className={theme.control}>
              <option value="">Select an answer</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          )}
          {b && choice ? (
            <div role="group" aria-label={choice.label} className={cn("flex flex-wrap gap-1.5", theme.detailRail)}>
              {choice.options.map((o) => {
                const on = values[choice.key] === o.id;
                return (
                  <button key={o.id} type="button" aria-pressed={on} onClick={() => set(choice.key, o.id)} className={theme.chip(on)}>
                    {o.label}
                  </button>
                );
              })}
              <ErrorText k={choice.key} errors={errors} theme={theme} />
            </div>
          ) : null}
          {b && q.detail ? <DetailField k={q.detail.key} label={q.detail.label} values={values} errors={errors} set={set} theme={theme} /> : null}
        </>
      );
      break;
    }
    case "date": {
      const v = asText(values[q.key]);
      const word = DATE_WORDS.some((w) => w.id === v);
      input = (
        <div className="flex flex-wrap gap-1.5">
          <input id={id} type="date" value={word ? "" : v} max={new Date().toISOString().slice(0, 10)} aria-invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(q.key, e.target.value || null)} className={cn(theme.control, "min-w-0 flex-1 basis-40")} />
          {!q.exact && DATE_WORDS.map((w) => (
            <button key={w.id} type="button" aria-pressed={v === w.id} onClick={() => set(q.key, v === w.id ? null : w.id)} className={theme.chip(v === w.id)}>
              {w.label}
            </button>
          ))}
        </div>
      );
      break;
    }
    case "select":
      input = (
        <select id={id} value={asText(values[q.key])} aria-invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(q.key, e.target.value || null)} className={theme.control}>
          <option value="">Select an answer</option>
          {q.options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      );
      break;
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
            {q.options.map((o, i) => {
              const on = list.includes(o.id);
              return (
                <button key={o.id} id={i === 0 ? id : undefined} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(o.id)} className={theme.chip(on)}>
                  <span className={theme.box(on)} aria-hidden>
                    {on ? "✓" : ""}
                  </span>
                  {o.label}
                </button>
              );
            })}
          </div>
          {q.other && list.includes("other") ? <DetailField k={q.other.key} label={q.other.label} values={values} errors={errors} set={set} theme={theme} /> : null}
        </>
      );
      break;
    }
    case "phone": {
      const naKey = q.notApplicableKey;
      const na = naKey ? values[naKey] === true : false;
      input = (
        <>
          <PhoneField id={id} value={na ? null : asText(values[q.key]) || null} onChange={(v) => set(q.key, v)} invalid={invalid} disabled={na} describedBy={describedBy} fieldClass={theme.control} />
          {naKey ? (
            <label className={theme.checkbox}>
              <input type="checkbox" checked={na} onChange={(e) => set(naKey, e.target.checked)} />
              No landline (not applicable)
            </label>
          ) : null}
        </>
      );
      break;
    }
    case "textarea":
      input = <textarea id={id} rows={3} value={asText(values[q.key])} aria-invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(q.key, e.target.value)} className={theme.area} />;
      break;
    default:
      input = <input id={id} type="text" value={asText(values[q.key])} placeholder={q.placeholder} aria-invalid={invalid} aria-describedby={describedBy} onChange={(e) => set(q.key, e.target.value)} className={theme.control} />;
  }
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", isWide(q) && "col-span-full")}>
      <span id={`${id}-label`}>
        <Label q={q} htmlFor={asGroup ? undefined : id} theme={theme} />
      </span>
      {input}
      <ErrorText k={q.key} errors={errors} theme={theme} />
    </div>
  );
}

/** Client-side check before sending; the server repeats it. */
export function checkAssessment(values: Values, mode: SaveMode, form: AssessmentForm): Errors {
  const parsed = assessmentInputSchema.safeParse(values);
  if (!parsed.success) return Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
  if (mode === "draft") return {};
  return Object.fromEntries(Object.entries(missingForCompletion(parsed.data, form)).map(([k, m]) => [k, m[0]]));
}

/** The first question, in form order, that has an error. */
export function firstErrorKey(found: Errors, form: AssessmentForm): string {
  const first = sectionsFor(form)
    .flatMap((s) => s.groups.flatMap((g) => g.questions.flatMap(questionKeys)))
    .find((k) => found[k]);
  return first ?? Object.keys(found)[0];
}
