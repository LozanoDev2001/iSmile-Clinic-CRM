"use client";

import { selectClass } from "@/components/forms/styles";
import { cn } from "@/lib/utils";
import { round2 } from "@backend/features/billing/billing.calc";
import { PAYMENT_METHODS } from "@backend/features/billing/billing.schema";
import type { PaymentMethod } from "@backend/features/billing/billing.types";
import { METHOD_LABELS, peso } from "../format";

export interface PaymentDraft {
  method: PaymentMethod;
  amount: string;
  reference: string;
  /** Cash handed over, only to work out change. */
  tendered: string;
}

export const emptyPayment = (amount: number): PaymentDraft => ({ method: "cash", amount: amount > 0 ? amount.toFixed(2) : "", reference: "", tendered: "" });

const chip = (on: boolean) => cn("h-9 rounded-full border px-3 text-[13px]", on ? "border-[#1F7A4D] bg-[#1F7A4D] text-white" : "border-[#D5DCE5] bg-white hover:bg-[#F4F6F9]");

interface PayLater {
  active: boolean;
  onChange: (active: boolean) => void;
}

function ChangeToGive({ tendered, amount }: { tendered: string; amount: string }) {
  const change = round2(Number(tendered) - Number(amount));
  const short = tendered !== "" && change < 0;
  return (
    <p className={cn("flex justify-between rounded-xl bg-[#F4F6F9] px-3 py-2.5 text-sm sm:col-span-2", short && "text-[#B42318]")}>
      <span>Change to give</span>
      <span className="tabular-nums">{tendered === "" ? "—" : short ? "Less than the amount paid" : peso(change)}</span>
    </p>
  );
}

/** Method, amount, reference and (for cash) change. Shared by the sales invoice form and "Record payment". */
export function PaymentFields({ value, onChange, idPrefix, payLater }: { value: PaymentDraft; onChange: (next: PaymentDraft) => void; idPrefix: string; payLater?: PayLater }) {
  const set = (patch: Partial<PaymentDraft>) => onChange({ ...value, ...patch });
  const later = payLater?.active ?? false;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div role="group" aria-label="Mode of payment" className="flex flex-wrap gap-2 sm:col-span-2">
        {PAYMENT_METHODS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={!later && value.method === m}
            onClick={() => {
              payLater?.onChange(false);
              set({ method: m });
            }}
            className={chip(!later && value.method === m)}
          >
            {METHOD_LABELS[m]}
          </button>
        ))}
        {payLater ? (
          <button type="button" aria-pressed={later} onClick={() => payLater.onChange(true)} className={chip(later)}>
            Pay later
          </button>
        ) : null}
      </div>
      {later ? (
        <p className="text-sm text-[#5E6B7E] sm:col-span-2">The full amount stays as a balance to collect.</p>
      ) : (
        <>
          <label className="flex flex-col gap-2 text-sm text-[#46566B]" htmlFor={`${idPrefix}-amount`}>
            Amount paid now (₱)
            <input id={`${idPrefix}-amount`} inputMode="decimal" value={value.amount} onChange={(e) => set({ amount: e.target.value })} className={selectClass} />
          </label>
          {value.method === "cash" ? (
            <>
              <label className="flex flex-col gap-2 text-sm text-[#46566B]" htmlFor={`${idPrefix}-tendered`}>
                Cash received (₱)
                <input id={`${idPrefix}-tendered`} inputMode="decimal" value={value.tendered} onChange={(e) => set({ tendered: e.target.value })} className={selectClass} />
              </label>
              <ChangeToGive tendered={value.tendered} amount={value.amount} />
            </>
          ) : (
            <label className="flex flex-col gap-2 text-sm text-[#46566B]" htmlFor={`${idPrefix}-reference`}>
              Reference no.
              <input id={`${idPrefix}-reference`} value={value.reference} onChange={(e) => set({ reference: e.target.value })} placeholder="From the receipt or app" className={selectClass} />
            </label>
          )}
        </>
      )}
    </div>
  );
}
