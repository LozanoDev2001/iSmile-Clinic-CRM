"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowRight, Check, GraduationCap, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { answerAcademyQuestionAction } from "@backend/features/academy/academy.controller";
import type { AcademyResult, AcademySummary } from "@backend/features/academy/academy.types";
import { callAction } from "@/lib/call-action";

const card = "glass-card flex min-w-0 flex-col gap-3 rounded-[22px] px-5 py-[18px] max-[720px]:rounded-[20px] max-[720px]:p-4";

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-2xl bg-[#F4F6F9] px-3.5 py-2.5">
      <span className="text-[11px] text-[#5E6B7E]">{label}</span>
      <span className="text-xl tabular-nums">{value}</span>
    </div>
  );
}

/** Front Desk Academy: five questions a day, with the streak and this week's XP. */
export function AcademyCard({ summary, className }: { summary: AcademySummary; className?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [results, setResults] = useState<AcademyResult[]>(summary.results);
  const [index, setIndex] = useState(0);
  const [saving, startSaving] = useTransition();
  const done = results.length;
  const finished = done >= summary.drillSize;
  const question = summary.questions[index];
  const result = results.find((r) => r.questionId === question?.id);
  const correctCount = results.filter((r) => r.correct).length;
  const days = summary.streak === 1 ? "day" : "days";

  const open = () => {
    const firstOpen = summary.questions.findIndex((q) => !results.some((r) => r.questionId === q.id));
    setIndex(firstOpen === -1 ? 0 : firstOpen);
    dialogRef.current?.showModal();
  };

  const answer = (choice: number) =>
    startSaving(async () => {
      const response = await callAction(() => answerAcademyQuestionAction({ questionId: question.id, choice }));
      if (!response.success) {
        toast.error(response.error.message);
        return;
      }
      setResults((prev) => [...prev.filter((r) => r.questionId !== response.data.questionId), response.data]);
    });

  return (
    <section aria-label="Front Desk Academy" className={cn(card, className)}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#E6E0FA] text-[#5B3FB0]">
          <GraduationCap className="size-5" aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="text-lg font-medium max-[720px]:text-base">Front Desk Academy</h2>
          <span className="text-xs text-[#5E6B7E]">
            {summary.streak}-day streak
            {summary.accuracy === null ? "" : ` · ${summary.accuracy}% accuracy`} · {summary.drillSize} questions a day
          </span>
        </div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium", finished ? "bg-[#D7F2E5] text-[#0B3D26]" : "bg-[#FDE3BD] text-[#7A4300]")}>
          {finished ? "Done today" : "Due today"}
        </span>
      </div>
      <div className="flex gap-2.5">
        <Figure label="Streak" value={`${summary.streak} ${days}`} />
        <Figure label="XP this week" value={String(summary.xpThisWeek)} />
        <Figure label="Today" value={`${done}/${summary.drillSize}`} />
      </div>
      <button
        type="button"
        onClick={open}
        className="inline-flex h-10 items-center gap-1.5 self-start rounded-full bg-[#5B3FB0] px-4 text-[13px] font-medium text-white hover:bg-[#4A3291]"
      >
        {finished ? "Review today's drill" : done ? "Continue today's drill" : "Start today's drill"}
        <ArrowRight className="size-4" aria-hidden />
      </button>

      <dialog
        ref={dialogRef}
        aria-label="Today's drill"
        className="m-auto w-[min(560px,calc(100vw-32px))] rounded-[28px] bg-[#F7F9FC] p-0 text-[#0E2A47] shadow-2xl backdrop:bg-[#0E2A47]/40"
      >
        {question ? (
          <div className="flex flex-col gap-4 p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-medium tracking-[0.08em] text-[#5B3FB0] uppercase">
                  Question {index + 1} of {summary.questions.length} · {question.topic}
                </span>
                <h2 className="text-lg leading-snug">{question.question}</h2>
              </div>
              <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-white">
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <ul className="flex flex-col gap-2">
              {question.options.map((option, i) => {
                const isAnswer = result?.answer === i;
                const isWrongPick = result && result.choice === i && !result.correct;
                return (
                  <li key={option}>
                    <button
                      type="button"
                      disabled={!!result || saving}
                      onClick={() => answer(i)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left text-sm",
                        isAnswer ? "border-[#2E9E63] bg-[#E3F4EA]" : isWrongPick ? "border-[#E5604F] bg-[#FBE4E0]" : "border-[#D5DCE5] bg-white",
                        !result && "hover:border-[#5B3FB0]",
                      )}
                    >
                      <span className="flex-1">{option}</span>
                      {isAnswer ? <Check className="size-4 text-[#2E9E63]" aria-label="Right answer" /> : null}
                      {isWrongPick ? <X className="size-4 text-[#A1301F]" aria-label="Your answer" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
            {result ? (
              <p className={cn("rounded-2xl px-3.5 py-2.5 text-[13px]", result.correct ? "bg-[#E3F4EA] text-[#0B3D26]" : "bg-[#FDF1E2] text-[#7A4300]")}>
                <strong>{result.correct ? "Right. " : "Not quite. "}</strong>
                {result.why}
              </p>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#5E6B7E]">
                {done} of {summary.drillSize} answered · {correctCount} right
              </span>
              {index < summary.questions.length - 1 ? (
                <button
                  type="button"
                  disabled={!result}
                  onClick={() => setIndex((i) => i + 1)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0E2A47] px-4 text-[13px] text-white disabled:opacity-40"
                >
                  Next question
                  <ArrowRight className="size-4" aria-hidden />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!result}
                  onClick={() => dialogRef.current?.close()}
                  className="inline-flex h-10 items-center rounded-full bg-[#0E2A47] px-4 text-[13px] text-white disabled:opacity-40"
                >
                  Finish
                </button>
              )}
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
