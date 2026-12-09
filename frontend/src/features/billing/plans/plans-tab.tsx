import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { clinicToday } from "@/config/clinic";
import { cn } from "@/lib/utils";
import { PLAN_FILTERS } from "@backend/features/billing/plans/plans.schema";
import { getPlansBoard } from "@backend/features/billing/plans/plans.service";
import type { PlanFilter, PlanSummary } from "@backend/features/billing/plans/plans.types";
import { can } from "@backend/lib/authorization";
import { billingHref, type BillingTabProps } from "../billing-tabs";
import { peso } from "../format";
import { PLAN_STATUS_META, treatmentLabel } from "./format";
import { NewPlanForm } from "./new-plan-form";
import { PaymentPlanDrawer } from "./plan-drawer";

const FILTER_LABELS: Record<PlanFilter, string> = { active: "Active", overdue: "Overdue", completed: "Completed", all: "All" };
const th = "border-b border-[#E3E7ED] bg-[#F7F9FC] px-3.5 py-3 text-left text-[11px] font-medium tracking-[0.06em] whitespace-nowrap text-[#5E6B7E] uppercase";
const td = "border-b border-[#EDF0F4] px-3.5 py-[14px] text-[13px] whitespace-nowrap";
const pill = "inline-flex h-[26px] items-center rounded-full px-[11px] text-xs whitespace-nowrap";

function Progress({ paid, of }: { paid: number; of: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="inline-block h-2 w-16 rounded-full bg-[#EDF0F4]">
        <span className="block h-2 rounded-full bg-[#1D5296]" style={{ width: `${of ? Math.round((paid / of) * 100) : 0}%` }} />
      </span>
      {paid}/{of}
    </span>
  );
}

const dayMonth = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", timeZone: "UTC" });
const formatDayMonth = (date: string) => dayMonth.format(new Date(`${date}T00:00:00Z`));

function PlanRow({ plan: p, filter, selected }: { plan: PlanSummary; filter: PlanFilter; selected: boolean }) {
  return (
    <tr className={selected ? "bg-[#EEF3FA]" : "hover:bg-[#F7F9FC]"}>
      <td className={td}>
        <Link href={billingHref("plans", { status: filter, plan: p.id })} aria-current={selected ? "true" : undefined} className="text-[#1D5296] underline underline-offset-3">
          {p.patient.name}
        </Link>
      </td>
      <td className={cn(td, "text-[#46566B]")}>{treatmentLabel(p)}</td>
      <td className={cn(td, "text-right tabular-nums")}>{peso(p.total)}</td>
      <td className={cn(td, "text-right tabular-nums")}>{peso(p.monthly)}</td>
      <td className={td}>
        <Progress paid={p.installmentsPaid} of={p.installmentsTotal} />
      </td>
      <td className={td}>{p.nextDue ? formatDayMonth(p.nextDue.dueOn) : "—"}</td>
      <td className={td}>
        <span className={cn(pill, PLAN_STATUS_META[p.status].className)}>
          {PLAN_STATUS_META[p.status].label}
          {p.overdueCount > 1 ? ` · ${p.overdueCount}` : ""}
        </span>
      </td>
    </tr>
  );
}

export async function PlansTab({ user, params }: BillingTabProps) {
  const board = await getPlansBoard(user, params);
  const canEdit = can(user, "billing.update");
  return (
    <div className="flex flex-col gap-4">
      {/* The form's closed button sits at the end of this row; once open it wraps to a full-width panel. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-4">
        <nav aria-label="Filter payment plans" className="flex flex-wrap gap-2">
          {PLAN_FILTERS.map((f) => (
            <Link
              key={f}
              href={billingHref("plans", { status: f })}
              aria-current={board.filter === f ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] transition-colors outline-none focus-visible:ring-3 focus-visible:ring-[#1D5296]/35",
                board.filter === f ? "border-[#1D5296] bg-[#1D5296] font-medium text-white" : "border-[#D5DCE5] bg-white text-[#46566B] hover:bg-[#F4F6F9]",
              )}
            >
              {FILTER_LABELS[f]}
              <span className={cn("min-w-5 rounded-full px-1.5 text-center text-[11px] tabular-nums", board.filter === f ? "bg-white/20" : "bg-[#EDF0F4]")}>{board.counts[f]}</span>
            </Link>
          ))}
        </nav>
        {canEdit ? <NewPlanForm invoices={board.eligibleInvoices} today={clinicToday()} /> : null}
      </div>

      <div className={cn("grid items-start gap-4", board.selected && "xl:grid-cols-[minmax(0,1fr)_420px]")}>
        <section aria-label="Payment plans" className="glass-card min-w-0 overflow-hidden rounded-[26px]">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={th}>Patient</th>
                  <th className={th}>Treatment</th>
                  <th className={cn(th, "text-right")}>Total</th>
                  <th className={cn(th, "text-right")}>Monthly</th>
                  <th className={th}>Paid</th>
                  <th className={th}>Next due</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {board.plans.map((p) => (
                  <PlanRow key={p.id} plan={p} filter={board.filter} selected={p.id === board.selected?.id} />
                ))}
              </tbody>
            </table>
          </div>
          {board.plans.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-[#E4EEFB] text-[#1D5296]">
                <CalendarClock className="size-6" aria-hidden />
              </span>
              <p className="text-[15px] font-medium">{board.counts.all ? "No plans match this filter" : "No payment plans yet"}</p>
              <p className="max-w-md text-[13px] text-[#5E6B7E]">
                {board.counts.all ? "Try another filter above." : "Split an unpaid invoice into monthly payments with New payment plan."}
              </p>
            </div>
          ) : null}
        </section>
        {board.selected ? <PaymentPlanDrawer key={board.selected.id} plan={board.selected} canEdit={canEdit} closeHref={billingHref("plans", { status: board.filter })} today={clinicToday()} /> : null}
      </div>
    </div>
  );
}
