"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import { toast } from "sonner";
import { selectClass } from "@/components/forms/styles";
import { VOID_REASONS } from "@backend/features/billing/billing.schema";
import { cancelInvoiceAction, decideVoidRequestAction, recordPaymentAction } from "@backend/features/billing/billing.controller";
import type { InvoiceDetail } from "@backend/features/billing/billing.types";
import { formatWhen, peso } from "../format";
import { PaymentFields, emptyPayment, type PaymentDraft } from "./payment-fields";

interface InvoiceActionsProps {
  invoice: InvoiceDetail;
  canPay: boolean;
  canCancel: boolean;
  canApprove: boolean;
  /** Off where the page shows something other than the invoice document. */
  showPrint?: boolean;
  /** Shows "Record payment" and "Cancel invoice" as buttons that open their form. */
  compact?: boolean;
}

type ActionForm = "pay" | "cancel";

const panel = "glass-card flex flex-col gap-3 rounded-[24px] p-5 print:hidden";
const panelTitle = "text-base font-medium";
const focusRing = "outline-none focus-visible:ring-3 focus-visible:ring-[#1D5296]/35 focus-visible:ring-offset-1";
const secondary = `h-10 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm transition-colors hover:bg-[#F4F6F9] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

/** "Sales-Invoice-SI-0000001": the browser suggests the page title as the PDF file name. */
const pdfName = (number: string) => `Sales-Invoice-${number.replace(/[^A-Za-z0-9-]/g, "")}`;

function printInvoice(number: string) {
  const title = document.title;
  document.title = pdfName(number);
  window.print();
  document.title = title;
}

export function InvoiceActions({ invoice: i, canPay, canCancel, canApprove, showPrint = true, compact = false }: InvoiceActionsProps) {
  const [open, setOpen] = useState<ActionForm | null>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [payment, setPayment] = useState<PaymentDraft>(() => emptyPayment(i.balance));
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const run = (action: () => Promise<{ success: boolean; message?: string; error?: { message: string; fields?: Record<string, string[]> } }>, fallback: string, after?: () => void) =>
    startTransition(async () => {
      setError("");
      const result = await action();
      if (!result.success) {
        setError(Object.values(result.error?.fields ?? {})[0]?.[0] ?? result.error?.message ?? "Something went wrong.");
        return;
      }
      toast.success(result.message ?? fallback);
      after?.();
      router.refresh();
    });

  const active = i.status !== "void";
  const canRecord = active && canPay && i.balance > 0;
  const canRequestCancel = active && canCancel && !i.pendingVoid;
  const shown = (form: ActionForm) => !compact || open === form;
  const toggle = (form: ActionForm) => setOpen((o) => (o === form ? null : form));

  return (
    <div className="flex flex-col gap-4">
      {compact && (canRecord || canRequestCancel) ? (
        <div className="flex gap-2">
          {canRecord ? (
            <button type="button" aria-expanded={open === "pay"} onClick={() => toggle("pay")} className={`${secondary} h-12 flex-1`}>
              Record payment
            </button>
          ) : null}
          {canRequestCancel ? (
            <button type="button" aria-expanded={open === "cancel"} onClick={() => toggle("cancel")} className={`${secondary} h-12 flex-1 text-[#A1301F]`}>
              {canApprove ? "Cancel invoice" : "Request cancellation"}
            </button>
          ) : null}
        </div>
      ) : null}

      {showPrint ? (
        <section aria-label="Document" className={panel}>
          <button
            type="button"
            onClick={() => printInvoice(i.number)}
            className={`inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#0E2A47] px-5 text-[15px] font-medium text-white transition-[filter] hover:brightness-125 ${focusRing}`}
          >
            <Printer className="size-[18px]" aria-hidden />
            Print or save as PDF
          </button>
          <div className="flex flex-col gap-1 text-xs text-[#5E6B7E]">
            <p>In the print dialog, under More settings:</p>
            <ul className="list-disc pl-4">
              <li>Paper size A4, 1 page per sheet</li>
              <li>Margins and Scale: Default</li>
              <li>Headers and footers: off</li>
            </ul>
            <p>
              To download, pick “Save as PDF”; it saves as {pdfName(i.number)}.pdf.
            </p>
          </div>
        </section>
      ) : null}

      {canRecord && shown("pay") ? (
        <section aria-label="Record payment" className={panel}>
          <h2 className={panelTitle}>Record payment</h2>
          <p className="text-sm text-[#5E6B7E]">Balance {peso(i.balance)}</p>
          <PaymentFields value={payment} onChange={setPayment} idPrefix="pay" />
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              run(
                () => recordPaymentAction(i.id, { amount: payment.amount, method: payment.method, reference: payment.reference || null }),
                "Payment recorded.",
                () => setPayment(emptyPayment(0)),
              )
            }
            className={`fill-orange h-12 rounded-full text-[15px] font-medium text-[#0E2A47] disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`}
          >
            {pending ? "Saving…" : "Record payment"}
          </button>
        </section>
      ) : null}

      {active && i.pendingVoid ? (
        <section aria-label="Cancellation request" className={panel}>
          <h2 className={panelTitle}>Cancellation requested</h2>
          <p className="text-sm">
            {i.pendingVoid.requestedBy} asked to cancel this invoice on {formatWhen(i.pendingVoid.createdAt)}: “{i.pendingVoid.reason}”.
          </p>
          {canApprove ? (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => decideVoidRequestAction(i.id, true), "Invoice cancelled.")}
                className={`h-10 flex-1 rounded-full bg-[#B3261E] text-sm text-white transition-[filter] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
              >
                Approve and cancel
              </button>
              <button type="button" disabled={pending} onClick={() => run(() => decideVoidRequestAction(i.id, false), "Request declined.")} className={`${secondary} flex-1`}>
                Decline
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#5E6B7E]">Waiting for the owner or general manager.</p>
          )}
        </section>
      ) : null}

      {canRequestCancel && shown("cancel") ? (
        <section aria-label="Cancel invoice" className={`${panel} border border-[#F6D5CF]`}>
          <h2 className={`${panelTitle} text-[#8A1C12]`}>{canApprove ? "Cancel invoice" : "Request cancellation"}</h2>
          <p className="text-xs text-[#5E6B7E]">
            {canApprove
              ? "The invoice keeps its number and is marked cancelled. Any payment on it is flagged for refund."
              : "The owner or general manager approves cancellations. The invoice stays until they do."}
          </p>
          <select aria-label="Reason for cancelling" value={reason} onChange={(e) => setReason(e.target.value)} className={selectClass}>
            <option value="">Pick a reason…</option>
            {VOID_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={pending || !reason}
            onClick={() => run(() => cancelInvoiceAction(i.id, reason), canApprove ? "Invoice cancelled." : "Cancellation requested.")}
            className={`h-10 rounded-full border border-[#F6C6BE] bg-white text-sm text-[#A1301F] transition-colors hover:bg-[#FDECEA] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
          >
            {pending ? "Saving…" : canApprove ? "Cancel invoice" : "Send request"}
          </button>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F] print:hidden">
          {error}
        </p>
      ) : null}
    </div>
  );
}
