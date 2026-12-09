import Link from "next/link";
import { Ban } from "lucide-react";
import { Pill } from "@/components/shared/pill";
import { VoidDecisionButtons } from "@/features/billing/components/void-decision-buttons";
import { cn } from "@/lib/utils";
import type { PendingVoid } from "@backend/features/billing/billing.types";
import { fullPeso } from "../format";
import { Panel } from "./dashboard-widgets";

/** Invoice cancellation requests waiting for someone allowed to approve them. */
export function ApprovalsPanel({ approvals, className }: { approvals: PendingVoid[]; className?: string }) {
  return (
    <Panel
      title="Approvals waiting"
      action={approvals.length ? <Pill tone="amber">{approvals.length} waiting</Pill> : <Pill tone="green">All clear</Pill>}
      className={cn("gap-2.5", className)}
    >
      {approvals.length ? (
        <ul className="flex flex-col gap-2.5">
          {approvals.map((v) => (
            <li key={v.id} className="flex flex-col gap-1.5 rounded-2xl bg-[#F4F6F9] px-1 pt-1 pb-2.5">
              <Link href={`/billing/invoices/${v.invoice.id}`} className="flex w-full justify-between gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-[#EDF0F4]">
                <span className="flex min-w-0 gap-2.5">
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#EEF1F5] text-[#46566B]" aria-hidden>
                    <Ban className="size-3.5" strokeWidth={2} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-medium">
                      Cancel invoice {v.invoice.number} · {fullPeso(v.invoice.total)}
                    </span>
                    <span className="text-xs leading-[1.4] text-[#5E6B7E]">
                      {v.requestedBy} · {v.invoice.patient.name} · {v.reason}
                    </span>
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <Pill tone="amber">Waiting</Pill>
                  <span className="text-[11px] text-[#1D5296]">View ›</span>
                </span>
              </Link>
              <div className="px-2.5">
                <VoidDecisionButtons invoiceId={v.invoice.id} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-[#F4F6F9] px-3.5 py-4 text-[13px] text-[#5E6B7E]">Nothing waiting for you. Invoice cancellation requests from the team appear here.</p>
      )}
    </Panel>
  );
}
