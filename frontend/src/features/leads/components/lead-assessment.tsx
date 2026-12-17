"use client";

import { useState, useTransition } from "react";
import { answerText, sectionsFor } from "@/features/patients/assessment-format";
import type { LeadAssessmentDetail } from "@backend/features/assessments/assessment.types";
import { callAction, firstErrorMessage } from "@/lib/call-action";
import { getLeadAssessmentAction } from "@backend/features/assessments/assessment.controller";

/** The Initial Assessment a lead sent from the website, read only and loaded on request: it is health information. */
export function LeadAssessmentAnswers({ leadId }: { leadId: string }) {
  const [submitted, setSubmitted] = useState<LeadAssessmentDetail | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function load() {
    setError("");
    startTransition(async () => {
      const result = await callAction(() => getLeadAssessmentAction(leadId));
      if (!result.success) return setError(firstErrorMessage(result));
      if (!result.data) return setError("This assessment is no longer on the lead.");
      setSubmitted(result.data);
    });
  }

  if (!submitted) {
    return (
      <div className="flex flex-col gap-1.5">
        <button type="button" onClick={load} disabled={pending} className="self-start text-sm font-medium text-[#1D5296] hover:underline disabled:opacity-60">
          {pending ? "Loading answers…" : "Show answers"}
        </button>
        {error ? <p className="text-xs text-[#B42318]">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-[#5E6B7E]">{submitted.form === "child" ? "Child form (0–18 years old)" : "Adult form (19 years old and above)"}</p>
      {sectionsFor(submitted.form).map((section) => (
        <div key={section.id} className="flex flex-col gap-1.5">
          <h4 className="text-[13px] font-medium">{section.title}</h4>
          <dl className="flex flex-col text-[13px]">
            {section.groups
              .flatMap((g) => g.questions)
              .map((q) => (
                <div key={q.key} className="grid gap-0.5 border-b border-[#E6EAF0] py-1.5 last:border-0">
                  <dt className="text-[#5E6B7E]">{q.label}</dt>
                  <dd className="whitespace-pre-line">{answerText(q, submitted.values) ?? "Not answered"}</dd>
                </div>
              ))}
          </dl>
        </div>
      ))}
      <button type="button" onClick={() => setSubmitted(null)} className="self-start text-sm font-medium text-[#1D5296] hover:underline">
        Hide answers
      </button>
    </div>
  );
}
