"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { selectClass } from "@/components/forms/styles";
import type { InvoiceSummary } from "@backend/features/billing/billing.types";
import { addMonths, splitInstallments } from "@backend/features/billing/plans/plans.calc";
import { createPlanAction } from "@backend/features/billing/plans/plans.controller";
import { MAX_INSTALLMENTS, MIN_INSTALLMENTS } from "@backend/features/billing/plans/plans.schema";
import { billingHref } from "../billing-tabs";
import { peso } from "../format";
import { formatDue } from "./format";
import { callAction, firstErrorMessage } from "@/lib/call-action";

const MONTH_OPTIONS = Array.from({ length: MAX_INSTALLMENTS - MIN_INSTALLMENTS + 1 }, (_, i) => MIN_INSTALLMENTS + i);
const DEFAULT_MONTHS = 6;
const focusRing = "outline-none focus-visible:ring-3 focus-visible:ring-[#1D5296]/35 focus-visible:ring-offset-1";
const fieldLabel = "flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-[#46566B]";

function Stat({ label, value, note, strong }: { label: string; value: string; note?: string; strong?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 bg-white px-4 py-3">
      <dt className="text-xs text-[#5E6B7E]">{label}</dt>
      <dd className={strong ? "text-lg font-semibold text-[#1D5296] tabular-nums" : "text-[15px] font-medium tabular-nums"}>{value}</dd>
      {note ? <dd className="truncate text-xs text-[#5E6B7E]">{note}</dd> : null}
    </div>
  );
}

/** Splits an unpaid invoice's balance into monthly installments. */
export function NewPlanForm({ invoices, today }: { invoices: InvoiceSummary[]; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [invoiceId, setInvoiceId] = useState("");
  const [months, setMonths] = useState(DEFAULT_MONTHS);
  const [firstDueOn, setFirstDueOn] = useState(today);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const invoice = invoices.find((i) => i.id === invoiceId);
  const split = invoice ? splitInstallments(invoice.balance, months) : null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`ml-auto inline-flex h-10 items-center gap-2 rounded-full bg-[#1D5296] px-4 text-sm font-medium text-white transition-[filter] hover:brightness-110 ${focusRing}`}
      >
        <Plus className="size-4" aria-hidden />
        New payment plan
      </button>
    );
  }

  const save = () => {
    setError("");
    if (!invoiceId) return setError("Choose an unpaid invoice.");
    startTransition(async () => {
      const result = await callAction(() => createPlanAction({ invoiceId, installments: months, firstDueOn }));
      if (!result.success) {
        setError(firstErrorMessage(result));
        return;
      }
      toast.success(result.message ?? "Payment plan created.");
      setOpen(false);
      setInvoiceId("");
      router.push(billingHref("plans", { plan: result.data.id }), { scroll: false });
      router.refresh();
    });
  };

  return (
    <section aria-labelledby="new-plan-title" className="glass-card flex basis-full flex-col gap-5 rounded-[26px] px-6 py-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#E4EEFB] text-[#1D5296]">
            <CalendarClock className="size-5" aria-hidden />
          </span>
          <div className="flex flex-col gap-0.5">
            <h2 id="new-plan-title" className="text-xl font-normal">
              New payment plan
            </h2>
            <p className="text-[13px] text-[#5E6B7E]">Split an unpaid invoice&apos;s balance into monthly payments.</p>
          </div>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className={`grid size-10 shrink-0 place-items-center rounded-full hover:bg-[#F4F6F9] ${focusRing}`}>
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {invoices.length === 0 ? (
        <p className="text-sm text-[#5E6B7E]">No unpaid invoices without a plan. Issue an invoice first, or finish an existing plan.</p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_160px_200px]">
            <label className={fieldLabel}>
              Unpaid invoice
              <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className={selectClass}>
                <option value="">Choose…</option>
                {invoices.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.number} · {i.patient.name} · {peso(i.balance)} due
                  </option>
                ))}
              </select>
            </label>
            <label className={fieldLabel}>
              Months
              <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className={selectClass}>
                {MONTH_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m} months
                  </option>
                ))}
              </select>
            </label>
            <label className={fieldLabel}>
              First payment due
              <input type="date" value={firstDueOn} min={today} onChange={(e) => e.target.value && setFirstDueOn(e.target.value)} className={selectClass} />
            </label>
          </div>
          {invoice && split ? (
            <dl aria-label="Plan preview" aria-live="polite" className="grid gap-px overflow-hidden rounded-2xl bg-[#E3E7ED] sm:grid-cols-4">
              <Stat label="Monthly payment" value={peso(split[0])} note={split[months - 1] !== split[0] ? `Last one ${peso(split[months - 1])}` : undefined} strong />
              <Stat label="Payments" value={`${months}`} note="0% interest" />
              <Stat label="Schedule" value={`${formatDue(firstDueOn)} to ${formatDue(addMonths(firstDueOn, months - 1))}`} />
              <Stat label="Total" value={peso(invoice.balance)} note={`${invoice.number} · ${invoice.patient.name}`} />
            </dl>
          ) : null}
          {invoice && !split ? <p className="rounded-2xl bg-[#FFF4DE] px-4 py-3 text-sm text-[#6B4400]">The balance is too small to split into that many payments.</p> : null}
          {!invoice ? <p className="rounded-2xl border border-dashed border-[#D5DCE5] px-4 py-3 text-[13px] text-[#5E6B7E]">Choose an invoice to preview the monthly payments.</p> : null}
          {error ? (
            <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F]">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#EDF0F4] pt-4">
            <button type="button" onClick={() => setOpen(false)} className={`h-11 rounded-full border border-[#D5DCE5] bg-white px-5 text-sm hover:bg-[#F4F6F9] ${focusRing}`}>
              Cancel
            </button>
            <button
              type="button"
              disabled={pending || !split}
              onClick={save}
              className={`fill-orange h-11 rounded-full px-6 text-sm font-medium text-[#0E2A47] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
            >
              {pending ? "Creating…" : "Create payment plan"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
