"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Banknote, CreditCard, Landmark, Smartphone, Wallet, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PAYMENT_METHODS } from "@backend/features/billing/billing.schema";
import type { PaymentMethod } from "@backend/features/billing/billing.types";
import { cancelPlanAction, payInstallmentAction } from "@backend/features/billing/plans/plans.controller";
import type { Installment } from "@backend/features/billing/plans/plans.types";
import { METHOD_LABELS, peso } from "../format";
import { formatDue } from "./format";

type Result = { success: boolean; message?: string; error?: { message: string; fields?: Record<string, string[]> } };

const METHOD_ICONS: Record<PaymentMethod, LucideIcon> = { cash: Banknote, card: CreditCard, gcash: Smartphone, maya: Wallet, bank_transfer: Landmark };
const focusRing = "outline-none focus-visible:ring-3 focus-visible:ring-[#1D508E]/35 focus-visible:ring-offset-1";
const field =
  "h-11 w-full rounded-xl border border-[#DCE4EF] bg-white px-3.5 text-sm outline-none placeholder:text-[#94A3B8] focus-visible:border-[#1D508E] focus-visible:ring-3 focus-visible:ring-[#1D508E]/15";

const errorMessage = (result: Result) => Object.values(result.error?.fields ?? {})[0]?.[0] ?? result.error?.message ?? "Something went wrong.";

/** Runs a server action once at a time; a failed run keeps whatever the user picked. */
function useServerAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const run = (action: () => Promise<Result>, fallback: string, onDone: () => void) => {
    if (pending) return;
    startTransition(async () => {
      setError("");
      const result = await action();
      if (!result.success) {
        setError(errorMessage(result));
        return;
      }
      toast.success(result.message ?? fallback);
      onDone();
      router.refresh();
    });
  };
  return { pending, error, setError, run };
}

/** A modal confirmation built on the native dialog, which traps focus and closes on Escape. */
function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  tone,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  tone: "primary" | "danger";
  pending: boolean;
  error: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="plan-confirm-title"
      onClose={onClose}
      onCancel={(e) => {
        if (pending) e.preventDefault();
      }}
      className="m-auto w-[min(420px,calc(100vw-32px))] rounded-2xl bg-white p-0 text-[#102D49] shadow-2xl backdrop:bg-[#102D49]/40"
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 id="plan-confirm-title" className="text-lg font-semibold">
          {title}
        </h2>
        {children}
        {error ? (
          <p role="alert" className="rounded-xl bg-[#FEF2F2] px-3 py-2 text-sm text-[#B91C1C]">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={pending} onClick={onClose} className={cn("h-11 rounded-xl border border-[#DCE4EF] bg-white px-4 text-sm hover:bg-[#F8FAFC] disabled:opacity-50", focusRing)}>
            Go back
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className={cn(
              "h-11 rounded-xl px-5 text-sm font-semibold text-white transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60",
              tone === "danger" ? "bg-[#DC2626]" : "bg-[#1D508E]",
              focusRing,
            )}
          >
            {pending ? "Saving…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function Summary({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="flex flex-col divide-y divide-[#EEF2F7] rounded-xl bg-[#F8FAFC] px-4 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2">
          <dt className="text-[#64748B]">{label}</dt>
          <dd className="text-right font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function PaymentMethodSelector({ value, onChange }: { value: PaymentMethod; onChange: (m: PaymentMethod) => void }) {
  return (
    <div role="group" aria-label="Payment method" className="grid grid-cols-3 gap-2">
      {PAYMENT_METHODS.map((m) => {
        const Icon = METHOD_ICONS[m];
        const selected = value === m;
        return (
          <button
            key={m}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(m)}
            className={cn(
              "flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-medium transition-colors",
              selected ? "border-[#1D508E] bg-[#EDF3FC] text-[#1D508E]" : "border-[#DCE4EF] bg-white text-[#334155] hover:border-[#B9C7DA] hover:bg-[#F8FAFC]",
              focusRing,
            )}
          >
            <Icon className="size-5" strokeWidth={1.75} aria-hidden />
            {METHOD_LABELS[m]}
          </button>
        );
      })}
    </div>
  );
}

interface PaymentFooterProps {
  patientName: string;
  invoiceNumber: string | null;
  next: Installment;
  number: number;
  of: number;
}

/** "Record installment payment": method, optional reference, then a confirmation before anything is saved. */
export function PaymentActionFooter({ patientName, invoiceNumber, next, number, of }: PaymentFooterProps) {
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [confirming, setConfirming] = useState(false);
  const { pending, error, setError, run } = useServerAction();

  const record = () =>
    run(() => payInstallmentAction({ installmentId: next.id, method, reference: reference || null }), "Installment payment recorded.", () => {
      setReference("");
      setConfirming(false);
    });

  return (
    <section aria-labelledby="plan-pay-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="plan-pay-title" className="text-sm font-semibold">
          Record installment payment
        </h3>
        <span className="text-xs text-[#64748B] tabular-nums">
          {number} of {of}
        </span>
      </div>
      <p className="text-xs text-[#64748B]">
        <span className="font-semibold text-[#102D49] tabular-nums">{peso(next.amount)}</span> due {formatDue(next.dueOn)}
      </p>
      <PaymentMethodSelector value={method} onChange={setMethod} />
      {method === "cash" ? null : (
        <label className="flex flex-col gap-1.5 text-xs font-medium text-[#334155]">
          Reference no.
          <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="From the receipt or app" className={field} />
        </label>
      )}
      {error && !confirming ? (
        <p role="alert" className="rounded-xl bg-[#FEF2F2] px-3 py-2 text-sm text-[#B91C1C]">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError("");
          setConfirming(true);
        }}
        className={cn("h-12 w-full rounded-xl bg-[#1D508E] text-[15px] font-semibold text-white transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60", focusRing)}
      >
        {pending ? "Recording…" : `Record ${peso(next.amount)} payment`}
      </button>

      <ConfirmDialog
        open={confirming}
        title="Record this payment?"
        confirmLabel={`Record ${peso(next.amount)}`}
        tone="primary"
        pending={pending}
        error={error}
        onConfirm={record}
        onClose={() => !pending && setConfirming(false)}
      >
        <Summary
          rows={[
            ["Patient", patientName],
            ...(invoiceNumber ? ([["Invoice", invoiceNumber]] as [string, string][]) : []),
            ["Installment", `${number} of ${of}`],
            ["Amount", peso(next.amount)],
            ["Method", `${METHOD_LABELS[method]}${reference ? ` · ${reference}` : ""}`],
          ]}
        />
      </ConfirmDialog>
    </section>
  );
}

/** A quiet "Cancel payment plan" link that confirms first, showing what stays and what goes. */
export function CancelPlanAction({ planId, outstanding, unpaidCount }: { planId: string; outstanding: number; unpaidCount: number }) {
  const [confirming, setConfirming] = useState(false);
  const { pending, error, run } = useServerAction();

  return (
    <>
      <button type="button" onClick={() => setConfirming(true)} className={cn("self-center rounded-md px-2 py-1 text-[13px] font-medium text-[#DC2626] hover:underline", focusRing)}>
        Cancel payment plan
      </button>
      <ConfirmDialog
        open={confirming}
        title="Cancel this payment plan?"
        confirmLabel="Cancel plan"
        tone="danger"
        pending={pending}
        error={error}
        onConfirm={() => run(() => cancelPlanAction(planId), "Payment plan cancelled.", () => setConfirming(false))}
        onClose={() => !pending && setConfirming(false)}
      >
        <Summary
          rows={[
            ["Remaining balance", peso(outstanding)],
            ["Unpaid installments", String(unpaidCount)],
          ]}
        />
        <p className="text-sm text-[#475569]">Unpaid installments are cancelled. Paid ones and the invoice balance stay as they are, and no payment records are deleted.</p>
      </ConfirmDialog>
    </>
  );
}
