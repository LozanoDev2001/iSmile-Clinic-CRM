import Link from "next/link";
import { Check, X } from "lucide-react";
import { Avatar } from "@/components/shared/avatar";
import { cn } from "@/lib/utils";
import { round2 } from "@backend/features/billing/billing.calc";
import type { Installment, PlanDetail } from "@backend/features/billing/plans/plans.types";
import { formatWhen, methodLabel, peso } from "../format";
import { formatDue, treatmentLabel } from "./format";
import { CancelPlanAction, PaymentActionFooter } from "./plan-actions";

const MS_PER_DAY = 86_400_000;
const focusRing = "outline-none focus-visible:ring-3 focus-visible:ring-[#1D508E]/35 focus-visible:ring-offset-1";

/** Whole days from a due date to today; positive when it is past due. */
const daysPast = (dueOn: string, today: string) => Math.round((Date.parse(today) - Date.parse(dueOn)) / MS_PER_DAY);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const twoDigits = (n: number) => String(n).padStart(2, "0");

type HeaderTone = "green" | "amber" | "red" | "grey";

const TONES: Record<HeaderTone, string> = {
  green: "bg-[#DCFCE7] text-[#166534]",
  amber: "bg-[#FEF3C7] text-[#92400E]",
  red: "bg-[#FEE2E2] text-[#991B1B]",
  grey: "bg-[#F1F5F9] text-[#475569]",
};

/** Plan status for the header; "Due today" is the next installment falling due today on an otherwise on-track plan. */
function headerStatus(p: PlanDetail, today: string): { label: string; tone: HeaderTone } {
  if (p.status === "cancelled") return { label: "Cancelled", tone: "grey" };
  if (p.status === "completed") return { label: "Completed", tone: "green" };
  if (p.status === "overdue") return { label: p.overdueCount > 1 ? `Overdue · ${p.overdueCount}` : "Overdue", tone: "red" };
  if (p.nextDue?.dueOn === today) return { label: "Due today", tone: "amber" };
  return { label: "On track", tone: "green" };
}


function PaymentProgressBar({ percent }: { percent: number }) {
  return (
    <div role="progressbar" aria-label="Paid so far" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2 w-full overflow-hidden rounded-full bg-white">
      <div className="h-full rounded-full bg-[#1D508E] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
    </div>
  );
}

function OutstandingBalanceCard({ plan: p }: { plan: PlanDetail }) {
  const outstanding = Math.max(0, round2(p.total - p.paidAmount));
  const percent = p.total > 0 ? Math.min(100, Math.round((p.paidAmount / p.total) * 100)) : 0;
  return (
    <section aria-label="Outstanding balance" className="flex flex-col gap-3 rounded-2xl bg-[#EDF3FC] p-4">
      <div className="flex flex-col gap-0.5">
        <span className="text-xs font-medium text-[#64748B]">Outstanding balance</span>
        <span className="text-[28px] leading-tight font-semibold tracking-tight text-[#102D49] tabular-nums">{peso(outstanding)}</span>
        <span className="text-[13px] text-[#475569] tabular-nums">
          {peso(p.paidAmount)} paid of {peso(p.total)}
        </span>
      </div>
      <PaymentProgressBar percent={percent} />
      <span className="text-xs text-[#64748B]">
        {p.installmentsPaid} of {plural(p.installmentsTotal, "installment")} completed
      </span>
    </section>
  );
}

type ItemState = "paid" | "active" | "overdue" | "upcoming" | "cancelled";

function itemState(i: Installment, activeId: string | undefined): ItemState {
  if (i.status === "paid") return "paid";
  if (i.status === "cancelled") return "cancelled";
  if (i.id === activeId) return "active";
  return i.overdue ? "overdue" : "upcoming";
}

function dueNote(i: Installment, today: string) {
  const days = daysPast(i.dueOn, today);
  if (days > 0) return { text: `${plural(days, "day")} overdue`, className: "text-[#DC2626]" };
  if (days === 0) return { text: "Due today", className: "text-[#D97706]" };
  return { text: `Due in ${plural(-days, "day")}`, className: "text-[#1D508E]" };
}

function InstallmentTimelineItem({ installment: i, index, state, last, today }: { installment: Installment; index: number; state: ItemState; last: boolean; today: string }) {
  const marker = {
    paid: "border-[#16A34A] bg-[#16A34A] text-white",
    active: "border-[#1D508E] bg-[#1D508E] text-white",
    overdue: "border-[#DC2626] bg-white text-[#DC2626]",
    upcoming: "border-[#DCE4EF] bg-[#F1F5F9] text-[#64748B]",
    cancelled: "border-[#E2E8F0] bg-white text-[#94A3B8]",
  }[state];
  const card = {
    paid: "border-transparent",
    active: "border-[#BFD3EE] bg-[#EDF3FC]",
    overdue: "border-[#FCA5A5] bg-[#FEF2F2]",
    upcoming: "border-transparent",
    cancelled: "border-transparent opacity-60",
  }[state];
  const note =
    state === "paid"
      ? { text: `Paid ${i.paidAt ? formatWhen(i.paidAt) : ""}${i.paymentMethod ? ` · ${methodLabel(i.paymentMethod)}` : ""}`, className: "text-[#16A34A]" }
      : state === "cancelled"
        ? { text: "Cancelled", className: "text-[#64748B]" }
        : state === "upcoming"
          ? { text: "Upcoming", className: "text-[#64748B]" }
          : dueNote(i, today);

  return (
    <li className="relative flex gap-3 pb-3 last:pb-0" aria-current={state === "active" ? "step" : undefined}>
      {last ? null : <span className="absolute top-9 bottom-0 left-[15px] w-px bg-[#DCE4EF]" aria-hidden />}
      <span className={cn("relative z-10 grid size-8 shrink-0 place-items-center rounded-full border-2 text-xs font-semibold tabular-nums", marker)} aria-hidden>
        {state === "paid" ? <Check className="size-4" strokeWidth={3} /> : twoDigits(index)}
      </span>
      <div className={cn("flex min-w-0 flex-1 flex-col gap-0.5 rounded-xl border px-3 py-2", card)}>
        <div className="flex items-baseline justify-between gap-3">
          <span className={cn("text-[13px]", state === "active" ? "font-semibold text-[#102D49]" : "font-medium text-[#334155]")}>Installment {twoDigits(index)}</span>
          <span className={cn("tabular-nums", state === "active" ? "text-base font-semibold text-[#102D49]" : "text-[13px] font-medium", state === "cancelled" && "line-through")}>
            {peso(i.amount)}
          </span>
        </div>
        <span className="text-xs text-[#64748B]">
          {formatDue(i.dueOn)} · <span className={cn("font-medium", note.className)}>{note.text}</span>
        </span>
      </div>
    </li>
  );
}

function InstallmentTimeline({ plan: p, today }: { plan: PlanDetail; today: string }) {
  const counted = p.installments.filter((i) => i.status !== "cancelled");
  // Cancelled installments of a cancelled plan are still shown, after the counted ones, so the history is complete.
  const shown = p.status === "cancelled" ? p.installments : counted;
  return (
    <section aria-labelledby="plan-timeline-title" className="flex flex-col gap-3">
      <h3 id="plan-timeline-title" className="text-sm font-semibold">
        Installments
      </h3>
      {shown.length ? (
        <ol className="flex flex-col">
          {shown.map((i, k) => (
            <InstallmentTimelineItem key={i.id} installment={i} index={k + 1} state={itemState(i, p.nextDue?.id)} last={k === shown.length - 1} today={today} />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-[#64748B]">This plan has no installments.</p>
      )}
    </section>
  );
}

interface PlanDrawerProps {
  plan: PlanDetail;
  canEdit: boolean;
  closeHref: string;
  /** Clinic-local date, YYYY-MM-DD. */
  today: string;
}

/** The selected plan: a 420px side panel on desktop, a slide-in drawer on tablets and a full screen on phones. */
export function PaymentPlanDrawer({ plan: p, canEdit, closeHref, today }: PlanDrawerProps) {
  const status = headerStatus(p, today);
  const open = p.status === "active" || p.status === "overdue";
  const outstanding = Math.max(0, round2(p.total - p.paidAmount));
  const unpaid = p.installments.filter((i) => i.status === "due").length;

  return (
    <>
      <Link href={closeHref} scroll={false} aria-label="Close payment plan" tabIndex={-1} className="fixed inset-0 z-40 bg-[#102D49]/40 xl:hidden" />
      <aside
        aria-labelledby="plan-drawer-title"
        className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-white text-[#102D49] shadow-2xl sm:w-[420px] sm:rounded-l-2xl xl:sticky xl:top-4 xl:z-auto xl:max-h-[calc(100dvh-32px)] xl:w-auto xl:rounded-2xl xl:border xl:border-[#DCE4EF] xl:shadow-[0_1px_2px_rgba(16,45,73,0.06),0_8px_24px_rgba(16,45,73,0.06)]"
      >
        <header className="flex shrink-0 flex-col gap-4 border-b border-[#EEF2F7] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium tracking-[0.06em] text-[#64748B] uppercase">Payment plan</span>
              {p.invoice ? (
                <Link href={`/billing/invoices/${p.invoice.id}`} className={cn("self-start rounded text-sm font-medium text-[#1D508E] tabular-nums hover:underline", focusRing)}>
                  {p.invoice.number}
                </Link>
              ) : null}
            </div>
            <Link href={closeHref} scroll={false} aria-label="Close payment plan" className={cn("grid size-10 shrink-0 place-items-center rounded-full text-[#64748B] hover:bg-[#F1F5F9]", focusRing)}>
              <X className="size-5" aria-hidden />
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <Avatar name={p.patient.name} letters={2} className="size-11 text-sm" />
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 id="plan-drawer-title" className="truncate text-[17px] font-semibold">
                {p.patient.name}
              </h2>
              <span className="truncate text-[13px] text-[#64748B]">{treatmentLabel(p)}</span>
            </div>
            <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", TONES[status.tone])}>{status.label}</span>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-5">
          <OutstandingBalanceCard plan={p} />
          <InstallmentTimeline plan={p} today={today} />
          {canEdit && open ? <CancelPlanAction planId={p.id} outstanding={outstanding} unpaidCount={unpaid} /> : null}
        </div>

        {canEdit && open && p.nextDue ? (
          <footer className="shrink-0 border-t border-[#EEF2F7] bg-white p-5 pb-[calc(20px+env(safe-area-inset-bottom))] sm:rounded-bl-2xl xl:rounded-b-2xl">
            <PaymentActionFooter key={p.nextDue.id} patientName={p.patient.name} invoiceNumber={p.invoice?.number ?? null} next={p.nextDue} number={p.installmentsPaid + 1} of={p.installmentsTotal} />
          </footer>
        ) : null}
      </aside>
    </>
  );
}
