import type { Metadata } from "next";
import { z } from "zod";
import Link from "next/link";
import { X } from "lucide-react";
import { AccessDenied } from "@/components/shared/access-denied";
import { clinicToday } from "@/config/clinic";
import { formatShortDate } from "@/features/appointments/calendar-state";
import { CheckoutForm } from "@/features/billing/components/checkout-form";
import { getCheckoutContext } from "@backend/features/billing/billing.service";
import type { CheckoutContext } from "@backend/features/billing/billing.types";
import { pageCan } from "@backend/lib/authorization";
import { isAppError } from "@backend/lib/errors/app-error";

export const metadata: Metadata = { title: "New sales invoice" };

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ appointment?: string; patient?: string }> }) {
  const { user, allowed } = await pageCan("billing.create");
  if (!allowed) return <AccessDenied />;
  const { appointment, patient } = await searchParams;
  const today = clinicToday();

  const validId = (id: string | undefined) => id === undefined || z.uuid().safeParse(id).success;
  let context: CheckoutContext | null = null;
  let problem = !validId(appointment) || !validId(patient) ? "That link isn't valid." : "";
  if (!problem) {
    try {
      context = await getCheckoutContext(user, { appointmentId: appointment, patientId: patient });
    } catch (error) {
      // A visit that is already invoiced or not finished is a normal situation, not a crash.
      if (!isAppError(error) || error.code === "UNAUTHENTICATED" || error.code === "FORBIDDEN") throw error;
      problem = error.message;
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="new-invoice-title" className="fixed inset-0 z-[60] overflow-y-auto bg-[#EEF2F7]">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#E3E7ED] bg-white px-4 py-3 sm:px-6">
        <div className="flex flex-col">
          <span className="text-[11px] tracking-[0.08em] text-[#5E6B7E] uppercase">New sales invoice · {formatShortDate(today)}</span>
          <h1 id="new-invoice-title" className="text-xl">
            New sales invoice
          </h1>
        </div>
        <Link href="/billing" aria-label="Close" className="grid size-10 place-items-center rounded-full bg-[#F4F6F9] hover:bg-[#E9EDF2]">
          <X className="size-5" aria-hidden />
        </Link>
      </header>
      <div className="p-4 sm:p-6">
        {context ? <CheckoutForm context={context} today={today} /> : null}
        {problem ? <p className="glass-card rounded-[24px] p-6 text-sm">{problem}</p> : null}
      </div>
    </div>
  );
}
