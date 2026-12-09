import Link from "next/link";
import { FileDown } from "lucide-react";
import { CLINIC_TIME_ZONE } from "@/config/clinic";
import { cn } from "@/lib/utils";
import { VAT_RATE } from "@backend/features/billing/billing.calc";
import type { InvoiceDetail, InvoiceStatus } from "@backend/features/billing/billing.types";
import { DISCOUNT_LABELS, STATUS_META, peso } from "../format";
import { InvoiceActions } from "./invoice-actions";

interface InvoicePanelProps {
  invoice: InvoiceDetail;
  canPay: boolean;
  canApprove: boolean;
}

const longDate = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "long", year: "numeric", timeZone: CLINIC_TIME_ZONE });

const STATUS_OUTLINE: Record<InvoiceStatus, string> = {
  issued: "border-[#F2A196] bg-[#FDECEA] text-[#A1301F]",
  part_paid: "border-[#F5C27A] bg-[#FFF6EA] text-[#8A5300]",
  paid: "border-[#8FD3B5] bg-[#EAF7F0] text-[#1F7A4D]",
  void: "border-[#D5DCE5] bg-[#F4F6F9] text-[#5E6B7E]",
};

const TAX_LABELS: Record<string, string> = {
  vat: `VATable · ${VAT_RATE * 100}%`,
  exempt: "VAT-exempt",
};

function Info({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="text-[#5E6B7E]">{label}</span>
      <span className="truncate text-sm">{value}</span>
    </span>
  );
}

function Amount({ label, value, minus }: { label: string; value: number; minus?: boolean }) {
  return (
    <div className="flex justify-between gap-2.5 text-[#46566B]">
      <span>{label}</span>
      <span className="tabular-nums">{minus ? `−${peso(value)}` : peso(value)}</span>
    </div>
  );
}

function payerText(i: InvoiceDetail) {
  if (i.payerName) return i.loaNo ? `${i.payerName} · ${i.loaNo}` : i.payerName;
  return i.discountType === "none" ? "Self-pay" : DISCOUNT_LABELS[i.discountType];
}

/** The selected sales invoice beside the invoice table. */
export function InvoicePanel({ invoice: i, canPay, canApprove }: InvoicePanelProps) {
  return (
    <section aria-label="Selected invoice" className="glass-card flex min-w-0 flex-[1_1_380px] flex-col gap-3.5 rounded-[26px] p-[22px]">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xs tracking-[0.08em] text-[#46566B] uppercase">Sales invoice</span>
          <span className="text-[22px] tabular-nums">{i.number}</span>
          <span className="text-[13px] text-[#5E6B7E]">{longDate.format(i.issuedAt)}</span>
        </div>
        <span className={cn("inline-flex h-[26px] items-center rounded-full border px-[11px] text-[11px] font-medium tracking-[0.06em] whitespace-nowrap uppercase", STATUS_OUTLINE[i.status])}>
          {STATUS_META[i.status].label}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3.5 gap-y-2 rounded-2xl bg-[#F4F6F9] px-3.5 py-3 text-xs">
        <Info label="Sold to" value={i.patient.name} />
        <Info label="Payer" value={payerText(i)} />
        <Info label="Dentist" value={i.dentistName ?? "—"} />
        <Info label="Patient ID" value={i.patient.patientNo} />
      </div>

      <ul className="flex flex-col">
        {i.lines.map((l, k) => {
          const note = [l.qty > 1 ? `${l.qty} × ${peso(l.unitPrice)}` : null, TAX_LABELS[l.taxType], l.discount ? `less ${peso(l.discount)}` : null].filter(Boolean).join(" · ");
          return (
            <li key={k} className="grid grid-cols-[minmax(0,1fr)_96px] gap-2 py-2 text-[13px]">
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{l.description}</span>
                {note ? <span className="text-[11px] text-[#5E6B7E]">{note}</span> : null}
              </span>
              <span className="text-right tabular-nums">{peso(l.amount)}</span>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-1.5 border-t border-[#E3E7ED] pt-3 text-[13px]">
        <Amount label="Total amount due" value={i.total} />
        {i.hmoDue ? <Amount label="Less: HMO share" value={i.hmoDue} minus /> : null}
        <Amount label="Less: payments received" value={i.paid} minus />
        <div className="mt-1 flex justify-between gap-2.5 border-t border-[#0E2A47]/30 pt-2 text-base font-semibold">
          <span>{i.status === "void" ? "Cancelled" : "Balance due from patient"}</span>
          <span className={cn("tabular-nums", i.balance > 0 && "text-[#A1301F]")}>{peso(i.balance)}</span>
        </div>
      </div>

      <Link href={`/billing/invoices/${i.id}`} className="fill-orange inline-flex h-12 items-center justify-center gap-2 rounded-full text-sm font-medium text-[#0E2A47] hover:brightness-105">
        <FileDown className="size-[18px]" aria-hidden />
        Preview, print or download PDF
      </Link>
      <InvoiceActions key={i.id} invoice={i} canPay={canPay} canCancel={canPay} canApprove={canApprove} showPrint={false} compact />
    </section>
  );
}
