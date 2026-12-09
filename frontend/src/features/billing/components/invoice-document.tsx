import type { ReactNode } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { VAT_RATE, round2 } from "@backend/features/billing/billing.calc";
import type { InvoiceDetail, InvoiceStatus } from "@backend/features/billing/billing.types";
import type { ClinicProfile } from "@backend/features/settings/settings.types";
import { DISCOUNT_LABELS, formatOn, formatWhen, methodLabel, peso, statusLabel } from "../format";

/** Document-only status colours; they print legibly in greyscale because the label is always shown too. */
const STATUS_TONE: Record<InvoiceStatus, string> = {
  paid: "border-[#9EDBC0] bg-[#E6F6EE] text-[#0B5132]",
  part_paid: "border-[#F5CF8E] bg-[#FFF4DE] text-[#6B4400]",
  issued: "border-[#F5CF8E] bg-[#FFF8EA] text-[#6B4400]",
  void: "border-[#F3B8AF] bg-[#FDECEA] text-[#8A1C12]",
};

const sectionTitle = "text-[12px] print:text-[14px] font-semibold tracking-[0.12em] text-[#5E6B7E] uppercase";

/** A4 page with a 5px margin on every side; only present while an invoice is on screen. */
const PRINT_STYLES = `@media print {
  @page { size: A4 portrait; margin: 5px; }
  .print-area.invoice-sheet { bottom: auto; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}`;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[124px_minmax(0,1fr)] print:grid-cols-[140px_minmax(0,1fr)] gap-3 py-[3px]">
      <dt className="text-[#5E6B7E]">{label}</dt>
      <dd className="break-words text-[#0E2A47]">{children}</dd>
    </div>
  );
}

function SumRow({ label, value, className }: { label: ReactNode; value: string; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 px-3 py-1.5", className)}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function payerText(i: InvoiceDetail) {
  if (i.discountType !== "none") return `${DISCOUNT_LABELS[i.discountType]} · ID ${i.discountIdNo ?? "—"}`;
  if (i.payerName) return `${i.payerName}${i.loaNo ? ` · LOA ${i.loaNo}` : ""}`;
  return "Self-pay";
}

function DocumentHeader({ invoice: i, clinic, logoSrc }: { invoice: InvoiceDetail; clinic: ClinicProfile; logoSrc: string | null }) {
  return (
    <header className="flex items-start justify-between gap-8">
      <div className="flex min-w-0 flex-col gap-2">
        {logoSrc ? <Image src={logoSrc} alt={`${clinic.name} logo`} width={216} height={80} priority unoptimized className="h-16 w-auto self-start object-contain print:h-[76px]" /> : null}
        <div className="flex flex-col gap-0.5 text-[12px] print:text-[14px] leading-relaxed text-[#46566B]">
          {/* The logo carries the clinic's name; the text name only stands in when there is no logo. */}
          {logoSrc ? null : <span className="text-[15px] print:text-[17px] font-semibold text-[#0E2A47]">{clinic.name}</span>}
          {clinic.tagline ? <span>{clinic.tagline}</span> : null}
          {clinic.address ? <span className="max-w-[90mm] break-words">{clinic.address}</span> : null}
          {clinic.phone ? <span>{clinic.phone}</span> : null}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2 text-right">
        <span className="text-[12px] font-semibold tracking-[0.18em] text-[#1D5296] uppercase print:text-[14px]">Sales invoice</span>
        <span className="text-[26px] leading-none font-semibold tracking-tight tabular-nums print:text-[28px]">{i.number}</span>
        <dl className="mt-1 grid grid-cols-[auto_auto] items-center justify-end gap-x-4 gap-y-1.5 text-[12px] print:text-[14px]">
          <dt className="text-[#5E6B7E]">Invoice date</dt>
          <dd className="font-medium">{formatOn(i.issuedAt)}</dd>
          <dt className="text-[#5E6B7E]">Status</dt>
          <dd>
            <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 font-medium", STATUS_TONE[i.status])}>{statusLabel(i)}</span>
          </dd>
        </dl>
      </div>
    </header>
  );
}

function DocumentParties({ invoice: i }: { invoice: InvoiceDetail }) {
  return (
    <section aria-label="Patient and invoice details" className="grid grid-cols-2 gap-8 bg-[#F6F9FC] px-5 py-4 text-[12px] print:text-[14px]">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 className={sectionTitle}>Billed to</h2>
        <p className="text-[14px] print:text-[16px] font-semibold break-words">{i.patient.name}</p>
        <dl>
          <Field label="Patient no.">{i.patient.patientNo}</Field>
          <Field label="Payer">{payerText(i)}</Field>
        </dl>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 className={sectionTitle}>Invoice details</h2>
        <dl>
          <Field label="Date and time">{formatWhen(i.issuedAt)}</Field>
          {i.dentistName ? <Field label="Attending dentist">{i.dentistName}</Field> : null}
          {i.createdBy ? <Field label="Issued by">{i.createdBy}</Field> : null}
        </dl>
      </div>
    </section>
  );
}

function ItemsTable({ invoice: i }: { invoice: InvoiceDetail }) {
  const th = "px-3 py-2 text-[12px] print:text-[14px] font-semibold tracking-[0.08em] uppercase";
  return (
    <table className="w-full border-collapse text-[12px] print:text-[14px]">
      <caption className="sr-only">Services and items</caption>
      <thead className="bg-[#0E2A47] text-white">
        <tr>
          <th scope="col" className={cn(th, "text-left")}>
            Description
          </th>
          <th scope="col" className={cn(th, "w-[14mm] text-center")}>
            Qty
          </th>
          <th scope="col" className={cn(th, "w-[32mm] text-right")}>
            Unit price
          </th>
          <th scope="col" className={cn(th, "w-[34mm] text-right")}>
            Amount
          </th>
        </tr>
      </thead>
      <tbody>
        {i.lines.map((l, k) => (
          <tr key={k} className="break-inside-avoid border-b border-[#E3E7ED] even:bg-[#F6F9FC]">
            <td className="px-3 py-2 align-top break-words">{l.description}</td>
            <td className="px-3 py-2 text-center align-top tabular-nums">{l.qty}</td>
            <td className="px-3 py-2 text-right align-top tabular-nums">{peso(l.unitPrice)}</td>
            <td className="px-3 py-2 text-right align-top tabular-nums">{peso(l.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function FinancialSummary({ invoice: i }: { invoice: InvoiceDetail }) {
  // Senior/PWD bills drop the VAT their list prices include; invoices issued before VAT-inclusive pricing come out negative here and show nothing.
  const vatRemoved = round2(i.subtotal - i.discountTotal - i.total);
  const settled = i.balance === 0;
  return (
    <dl aria-label="Invoice totals" className="ml-auto flex w-[86mm] max-w-full break-inside-avoid flex-col text-[12px] print:text-[14px]">
      <SumRow label="Subtotal" value={peso(i.subtotal)} />
      {vatRemoved > 0 ? <SumRow label={`Less: VAT (${VAT_RATE * 100}%), VAT-exempt sale`} value={`−${peso(vatRemoved)}`} /> : null}
      {i.discountTotal ? <SumRow label={`Less: ${DISCOUNT_LABELS[i.discountType].toLowerCase()} discount`} value={`−${peso(i.discountTotal)}`} /> : null}
      {i.vatableSales || i.vatExemptSales || i.vat ? <div className="mx-3 my-1 border-t border-[#E3E7ED]" /> : null}
      {i.vatableSales ? <SumRow label="VATable sales" value={peso(i.vatableSales)} className="text-[#46566B]" /> : null}
      {i.vatExemptSales ? <SumRow label="VAT-exempt sales" value={peso(i.vatExemptSales)} className="text-[#46566B]" /> : null}
      {i.vat ? <SumRow label={`VAT included (${VAT_RATE * 100}%)`} value={peso(i.vat)} className="text-[#46566B]" /> : null}
      <SumRow label="Total amount due" value={peso(i.total)} className="mt-2 bg-[#0E2A47] py-2.5 text-[13px] print:text-[15px] font-semibold text-white" />
      {i.hmoDue ? <SumRow label={`Less: charged to ${i.payerName ?? "HMO"}`} value={`−${peso(i.hmoDue)}`} /> : null}
      {i.hmoDue ? <SumRow label="Patient's share" value={peso(i.patientDue)} className="font-semibold" /> : null}
      <SumRow label="Paid" value={peso(i.paid)} />
      <SumRow
        label="Balance"
        value={peso(i.balance)}
        className={cn("border-t-2 text-[13px] print:text-[15px] font-semibold", settled ? "border-[#9EDBC0] bg-[#E6F6EE] text-[#0B5132]" : "border-[#F5CF8E] bg-[#FFF4DE] text-[#6B4400]")}
      />
    </dl>
  );
}

function PaymentHistory({ invoice: i }: { invoice: InvoiceDetail }) {
  const th = "border-b border-[#C9D3DF] px-3 py-1.5 text-[12px] print:text-[14px] font-semibold tracking-[0.08em] text-[#5E6B7E] uppercase";
  return (
    <section aria-labelledby="invoice-payments" className="flex break-inside-avoid flex-col gap-2">
      <h2 id="invoice-payments" className={sectionTitle}>
        Payment history
      </h2>
      {i.payments.length ? (
        <table className="w-full border-collapse text-[12px] print:text-[14px]">
          <thead>
            <tr>
              <th scope="col" className={cn(th, "text-left")}>
                Date and time
              </th>
              <th scope="col" className={cn(th, "text-left")}>
                Method
              </th>
              <th scope="col" className={cn(th, "text-left")}>
                Reference
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {i.payments.map((p) => (
              <tr key={p.id} className="break-inside-avoid border-b border-[#EDF0F4]">
                <td className="px-3 py-1.5">{formatWhen(p.receivedAt)}</td>
                <td className="px-3 py-1.5">
                  {methodLabel(p.method)}
                  {p.status === "refund_due" ? <span className="ml-1.5 text-[#8A1C12]">· to refund</span> : null}
                </td>
                <td className="px-3 py-1.5 break-all text-[#46566B]">{p.reference ?? "—"}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{peso(p.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="border-y border-[#EDF0F4] px-3 py-2 text-[12px] print:text-[14px] text-[#5E6B7E]">No payments recorded on this invoice.</p>
      )}
    </section>
  );
}

function DocumentFooter({ invoice: i, clinic }: { invoice: InvoiceDetail; clinic: ClinicProfile }) {
  const contact = [clinic.phone, clinic.address].filter(Boolean).join(" · ");
  return (
    <footer className="mt-auto flex items-end justify-between gap-6 border-t border-[#E3E7ED] pt-3 text-[12px] print:text-[14px] text-[#5E6B7E]">
      <span className="min-w-0 break-words">{contact}</span>
      <span className="shrink-0 tabular-nums">Invoice {i.number}</span>
    </footer>
  );
}

/** The sales invoice on an A4 sheet; the same markup is shown on screen and printed. */
export function InvoiceDocument({ invoice: i, clinic, logoSrc }: { invoice: InvoiceDetail; clinic: ClinicProfile; logoSrc: string | null }) {
  return (
    <article
      aria-label={`Sales invoice ${i.number}`}
      className="invoice-sheet print-area mx-auto flex min-h-[297mm] w-[210mm] shrink-0 flex-col gap-6 bg-white p-[14mm] print:gap-7 text-[#0E2A47] shadow-[0_1px_2px_rgba(14,42,71,0.08),0_12px_32px_rgba(14,42,71,0.12)] ring-1 ring-[#E3E7ED] print:min-h-0 print:w-auto print:p-[10mm] print:[box-decoration-break:clone] print:[-webkit-box-decoration-break:clone] print:shadow-none print:ring-0"
    >
      {/* A fixed stylesheet with no user data, so it is safe as raw text. */}
      <style dangerouslySetInnerHTML={{ __html: PRINT_STYLES }} />
      <DocumentHeader invoice={i} clinic={clinic} logoSrc={logoSrc} />
      <div className="h-[2px] bg-[#0E2A47]" />
      <DocumentParties invoice={i} />
      <ItemsTable invoice={i} />
      <FinancialSummary invoice={i} />
      {i.status === "void" ? (
        <p role="note" className="break-inside-avoid border-l-4 border-[#B3261E] bg-[#FDECEA] px-3 py-2 text-[12px] print:text-[14px] text-[#5A1308]">
          Cancelled {i.voidedAt ? formatWhen(i.voidedAt) : ""} · {i.voidReason}
        </p>
      ) : null}
      <PaymentHistory invoice={i} />
      <DocumentFooter invoice={i} clinic={clinic} />
    </article>
  );
}
