"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { decideVoidRequestAction } from "@backend/features/billing/billing.controller";
import { callAction } from "@/lib/call-action";

export function VoidDecisionButtons({ invoiceId }: { invoiceId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const decide = (approve: boolean) =>
    startTransition(async () => {
      const result = await callAction(() => decideVoidRequestAction(invoiceId, approve));
      if (!result.success) {
        toast.error(result.error.message);
        return;
      }
      toast.success(result.message ?? "Done.");
      router.refresh();
    });
  return (
    <span className="flex gap-2">
      <button type="button" disabled={pending} onClick={() => decide(true)} className="h-8 rounded-full bg-[#0E2A47] px-3.5 text-xs text-white disabled:opacity-50">
        Approve
      </button>
      <button type="button" disabled={pending} onClick={() => decide(false)} className="h-8 rounded-full border border-[#D5DCE5] bg-white px-3.5 text-xs text-[#0E2A47] disabled:opacity-50">
        Decline
      </button>
    </span>
  );
}
