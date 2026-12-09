import Link from "next/link";
import { CLINIC_TIME_ZONE, clinicInstant } from "@/config/clinic";
import { cn } from "@/lib/utils";
import type { BillingTabProps } from "@/features/billing/billing-tabs";
import { round2 } from "@backend/features/billing/billing.calc";
import type { PaymentMethod } from "@backend/features/billing/billing.types";
import { getCollections } from "@backend/features/billing/bank/bank.service";
import type { CollectionsBoard, DepositRow, MatchablePayment, MethodTotal } from "@backend/features/billing/bank/bank.types";
import { formatOn, methodLabel, peso } from "../format";
import { MatchControl, UnmatchButton, type PaymentOption } from "./bank-forms";

const card = "glass-card flex min-w-0 flex-col rounded-[26px]";
const pill = "inline-flex h-[26px] items-center rounded-full px-[11px] text-xs whitespace-nowrap";
const th = "border-b border-[#E3E7ED] px-3.5 py-3 text-left text-[11px] font-medium tracking-[0.06em] whitespace-nowrap text-[#5E6B7E] uppercase";
const td = "border-b border-[#EDF0F4] px-3.5 py-[14px] text-[13px] whitespace-nowrap";
const wholePeso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
const E_WALLET_AND_CARD: PaymentMethod[] = ["gcash", "maya", "card"];
const CARD_ORDER: PaymentMethod[] = ["gcash", "card", "cash", "bank_transfer", "maya"];

const monthName = (monthStart: string) => new Intl.DateTimeFormat("en-PH", { month: "long", timeZone: CLINIC_TIME_ZONE }).format(clinicInstant(monthStart));
const dayTitle = (date: string) => new Intl.DateTimeFormat("en-PH", { weekday: "long", day: "numeric", month: "long", timeZone: CLINIC_TIME_ZONE }).format(clinicInstant(date));
const dayMonth = (date: string) => new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: CLINIC_TIME_ZONE }).format(clinicInstant(date));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function methodNote(m: MethodTotal) {
  const payments = plural(m.count, "payment");
  return m.fees > 0 ? `${payments} · fees ${wholePeso.format(m.fees)}` : payments;
}

function paymentLabel(p: MatchablePayment) {
  return [formatOn(p.receivedAt), p.patientName ?? "No patient", methodLabel(p.method), peso(p.amount), p.reference].filter(Boolean).join(" · ");
}

function DepositResult({ deposit: d, canEdit, others }: { deposit: DepositRow; canEdit: boolean; others: PaymentOption[] }) {
  if (d.matched) {
    // A deposit smaller than the payment is the processor's fee.
    const fee = round2(d.matched.amount - d.amount);
    const label = fee === 0 ? "Matched" : fee > 0 ? `Matched · fee ${wholePeso.format(fee)}` : `Matched · +${peso(-fee)}`;
    return (
      <span className="flex items-center gap-3">
        <span className={cn(pill, "bg-[#9EDBC0] text-[#0B3D26]")}>{label}</span>
        {canEdit ? <UnmatchButton transactionId={d.id} /> : null}
      </span>
    );
  }
  const suggestionIds = new Set(d.suggestions.map((s) => s.id));
  return (
    <span className="flex flex-wrap items-center gap-3">
      <span className={cn(pill, "bg-[#F9B4AA] text-[#5A1308]")}>No invoice found</span>
      {canEdit ? (
        <MatchControl
          transactionId={d.id}
          suggestions={d.suggestions.map((s) => ({ id: s.id, label: paymentLabel(s) }))}
          others={others.filter((o) => !suggestionIds.has(o.id))}
        />
      ) : null}
    </span>
  );
}

function DailyReport({ board: b }: { board: CollectionsBoard }) {
  const sum = (methods: PaymentMethod[]) => round2(b.todayByMethod.filter((m) => methods.includes(m.method)).reduce((s, m) => s + m.amount, 0));
  const rows = [
    { label: "Cash collected", value: sum(["cash"]) },
    { label: "GCash, Maya and cards", value: sum(E_WALLET_AND_CARD) },
    { label: "Bank transfers", value: sum(["bank_transfer"]) },
  ];
  const total = round2(rows.reduce((s, r) => s + r.value, 0));
  return (
    <section aria-label="Daily collection report" className={cn(card, "gap-2 p-5")}>
      <span className="text-xs text-[#5E6B7E]">Daily collection report</span>
      <h2 className="mb-1.5 text-xl font-normal">{dayTitle(b.today)}</h2>
      {rows.map((r) => (
        <div key={r.label} className="flex justify-between gap-2.5 text-[13px] text-[#46566B]">
          <span>{r.label}</span>
          <span className="tabular-nums">{peso(r.value)}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between gap-2.5 border-t border-[#E3E7ED] pt-2 text-[15px] font-medium">
        <span>Total collected</span>
        <span className="tabular-nums">{peso(total)}</span>
      </div>
    </section>
  );
}

export async function CollectionsTab({ user }: BillingTabProps) {
  const b = await getCollections(user);
  const month = monthName(b.monthStart);
  const others = b.unseenPayments.map((p) => ({ id: p.id, label: paymentLabel(p) }));
  const totals = new Map(b.byMethod.map((m) => [m.method, m]));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
        {CARD_ORDER.map((method) => {
          const m = totals.get(method) ?? { method, amount: 0, count: 0, fees: 0 };
          return (
            <div key={method} className="glass-card flex min-w-0 flex-col gap-1 rounded-[22px] p-4">
              <span className="text-[13px] text-[#5E6B7E]">
                {methodLabel(method)} · {month}
              </span>
              <span className="text-[26px] font-light tabular-nums">{wholePeso.format(m.amount)}</span>
              <span className="text-xs text-[#5E6B7E]">{methodNote(m)}</span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <section aria-label="Payments received" className={cn(card, "flex-[999_1_560px] overflow-hidden")}>
          <div className="flex flex-col gap-0.5 px-5 pt-[18px] pb-3">
            <h2 className="text-xl font-normal">Payments received</h2>
            <span className="text-xs text-[#5E6B7E]">Receipts in the CRM matched against bank, card and e-wallet settlements</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Channel</th>
                  <th className={th}>Reference</th>
                  <th className={th}>Applied to</th>
                  <th className={cn(th, "text-right")}>Received</th>
                  <th className={cn(th, "text-right")}>Settled</th>
                  <th className={th}>Result</th>
                </tr>
              </thead>
              <tbody>
                {b.deposits.map((d) => (
                  <tr key={d.id} className="align-top hover:bg-[#F7F9FC]">
                    <td className={td}>{dayMonth(d.postedOn)}</td>
                    <td className={td}>{d.matched ? methodLabel(d.matched.method) : d.account.label}</td>
                    <td className={cn(td, "text-[#1D5296]")}>{d.reference ? <span className="underline underline-offset-3">{d.reference}</span> : "—"}</td>
                    <td className={cn(td, "text-[#46566B]")}>
                      {d.matched?.invoiceId ? (
                        <Link href={`/billing/invoices/${d.matched.invoiceId}`} className="tabular-nums hover:underline">
                          {d.matched.invoiceNumber}
                        </Link>
                      ) : (
                        <span className="text-[#5E6B7E]">{d.matched ? (d.matched.patientName ?? "—") : "Unapplied payments"}</span>
                      )}
                    </td>
                    <td className={cn(td, "text-right tabular-nums")}>{wholePeso.format(d.matched?.amount ?? d.amount)}</td>
                    <td className={cn(td, "text-right tabular-nums")}>{wholePeso.format(d.amount)}</td>
                    <td className={td}>
                      <DepositResult deposit={d} canEdit={b.canEdit} others={others} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {b.deposits.length === 0 ? <p className="px-5 py-8 text-center text-sm text-[#5E6B7E]">No settlements recorded yet.</p> : null}
        </section>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <DailyReport board={b} />
        </aside>
      </div>
    </div>
  );
}
