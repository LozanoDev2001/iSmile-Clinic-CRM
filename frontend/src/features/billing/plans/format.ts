import type { PlanStatus, PlanSummary } from "@backend/features/billing/plans/plans.types";

const dueFormat = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Formats a YYYY-MM-DD due date without shifting it by time zone. */
export const formatDue = (date: string) => dueFormat.format(new Date(`${date}T00:00:00Z`));

export const PLAN_STATUS_META: Record<PlanStatus, { label: string; className: string }> = {
  active: { label: "On track", className: "bg-[#9EDBC0] text-[#0B3D26]" },
  overdue: { label: "Overdue", className: "bg-[#F9B4AA] text-[#5A1308]" },
  completed: { label: "Completed", className: "bg-[#EEF1F5] text-[#46566B]" },
  cancelled: { label: "Cancelled", className: "bg-[#EEF1F5] text-[#46566B] line-through" },
};

/** "Metal braces · 24 months", from the plan invoice's first service. */
export function treatmentLabel(p: Pick<PlanSummary, "treatment" | "installmentsTotal">) {
  const months = `${p.installmentsTotal} month${p.installmentsTotal === 1 ? "" : "s"}`;
  return p.treatment ? `${p.treatment} · ${months}` : months;
}
