"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@backend/lib/api/response";
import { matchDepositAction, unmatchDepositAction } from "@backend/features/billing/bank/bank.controller";
import { callAction, firstErrorMessage } from "@/lib/call-action";

const field = "h-10 min-w-0 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm outline-none placeholder:text-[#8A97A8] focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15";
const secondary = "h-9 rounded-full border border-[#D5DCE5] bg-white px-3.5 text-[13px] text-[#0E2A47] hover:bg-[#F4F6F9] disabled:opacity-60";

/** Runs a server action, then toasts and refreshes; returns the first error so the form can show it. */
function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const run = (action: () => Promise<ActionResult<unknown>>, onDone?: () => void) => {
    setError("");
    startTransition(async () => {
      const result = await callAction(() => action());
      if (!result.success) {
        setError(firstErrorMessage(result));
        return;
      }
      toast.success(result.message ?? "Saved.");
      onDone?.();
      router.refresh();
    });
  };
  return { pending, error, run };
}

export interface PaymentOption {
  id: string;
  label: string;
}

export function MatchControl({ transactionId, suggestions, others }: { transactionId: string; suggestions: PaymentOption[]; others: PaymentOption[] }) {
  const { pending, error, run } = useAction();
  const [paymentId, setPaymentId] = useState(suggestions[0]?.id ?? "");
  if (!suggestions.length && !others.length) return <span className="text-xs text-[#5E6B7E]">No payments to match</span>;
  return (
    <span className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1.5">
        <select value={paymentId} onChange={(e) => setPaymentId(e.target.value)} aria-label="Payment to match" className={cn(field, "h-9 max-w-[240px] px-3 text-[13px]")}>
          <option value="">Choose a payment…</option>
          {suggestions.length ? (
            <optgroup label="Same amount, within a week">
              {suggestions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </optgroup>
          ) : null}
          {others.length ? (
            <optgroup label="Other payments not yet in the bank">
              {others.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
        <button type="button" disabled={pending || !paymentId} onClick={() => run(() => matchDepositAction({ transactionId, paymentId }))} className={secondary}>
          Match
        </button>
      </span>
      {error ? (
        <span role="alert" className="text-xs text-[#A1301F]">
          {error}
        </span>
      ) : null}
    </span>
  );
}

export function UnmatchButton({ transactionId }: { transactionId: string }) {
  const { pending, error, run } = useAction();
  return (
    <span className="flex flex-col gap-1">
      <button type="button" disabled={pending} onClick={() => run(() => unmatchDepositAction(transactionId))} className="self-start text-[13px] text-[#1D5296] underline underline-offset-3 disabled:opacity-60">
        Unmatch
      </button>
      {error ? (
        <span role="alert" className="text-xs text-[#A1301F]">
          {error}
        </span>
      ) : null}
    </span>
  );
}
