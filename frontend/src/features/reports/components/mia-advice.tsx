"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { getConsultantAdviceAction } from "@backend/features/reports/consultant.controller";
import type { ConsultantAdvice } from "@backend/features/reports/reports.types";
import { callAction } from "@/lib/call-action";

type AdviceState = [ConsultantAdvice | null, (advice: ConsultantAdvice) => void];

const AdviceContext = createContext<AdviceState | null>(null);

/** Holds Mia's latest recommendations so the printed report can include them. */
export function AdviceProvider({ children }: { children: ReactNode }) {
  const state = useState<ConsultantAdvice | null>(null);
  return <AdviceContext value={state}>{children}</AdviceContext>;
}

export function useAdvice(): AdviceState {
  const state = useContext(AdviceContext);
  if (!state) throw new Error("useAdvice must be used inside AdviceProvider");
  return state;
}

/** Mia writes next steps on request, so a Claude call is only made when someone asks. */
export function MiaAdvice({ query, connected }: { query: Record<string, string | undefined>; connected: boolean }) {
  const [advice, setAdvice] = useAdvice();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const ask = () => {
    setError("");
    startTransition(async () => {
      const result = await callAction(() => getConsultantAdviceAction(query));
      if (!result.success) {
        setError(result.error.message);
        return;
      }
      setAdvice(result.data);
    });
  };

  if (!connected) return <p className="rounded-xl bg-[#F4F6F9] px-4 py-3 text-sm text-[#46566B]">Mia isn&apos;t connected, so she can&apos;t write recommendations yet. Add the clinic&apos;s ANTHROPIC_API_KEY to the server settings.</p>;

  return (
    <div className="flex flex-col gap-2.5">
      {advice ? (
        advice.actions.length ? (
          <ul className="flex flex-col gap-2">
            {advice.actions.map((a, i) => (
              <li key={i} className="report-fade flex gap-2.5 rounded-xl bg-[#F7F9FC] px-4 py-3">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#1D5296]" aria-hidden />
                <span className="flex flex-col gap-0.5">
                  <span className="text-[13px] font-semibold text-[#0E2A47]">{a.metric}</span>
                  <span className="text-xs text-[#46566B]">{a.action}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[#5E6B7E]">Mia had no recommendations for this period.</p>
        )
      ) : null}
      {error ? (
        <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F]">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={ask}
        disabled={pending}
        className="inline-flex h-10 w-fit items-center gap-2 rounded-full bg-[#1D5296] px-4 text-[13px] font-medium text-white hover:brightness-110 disabled:opacity-60 print:hidden"
      >
        <Sparkles className="size-4" aria-hidden />
        {pending ? "Mia is reviewing the figures…" : advice ? "Ask Mia again" : "Ask Mia for recommendations"}
      </button>
    </div>
  );
}
