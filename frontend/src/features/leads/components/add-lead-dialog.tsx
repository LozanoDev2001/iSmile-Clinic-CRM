"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { toast } from "sonner";
import { selectClass } from "@/components/forms/styles";
import { cn } from "@/lib/utils";
import { CHANNEL_LABELS } from "@/features/patients/format";
import { createLeadAction, searchLeadTreatmentsAction } from "@backend/features/leads/leads.controller";
import type { CreateLeadInput, LeadOptions, LeadTreatment } from "@backend/features/leads/leads.types";
import { MAX_LEAD_TREATMENTS, METRO_MANILA_CITIES, OUTSIDE_METRO_MANILA } from "@backend/features/leads/lead.schema";
import { MESSAGE_CHANNELS } from "@backend/features/patients/patient.schema";
import { leadsHref, type LeadsState } from "../leads-state";
import { TreatmentSelector } from "@/components/shared/treatment-selector";
import { callAction, firstErrorMessage } from "@/lib/call-action";

const label = "flex min-w-0 flex-col gap-1 text-[13px] text-[#46566B]";
const field = cn(selectClass, "h-10 w-full min-w-0 px-4 text-sm");

/** For walk-ins, calls and messages that came in outside a connected channel. */
export function AddLeadDialog({ options, state }: { options: LeadOptions; state: LeadsState }) {
  const closeHref = leadsHref(state, { add: false });
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Names of the chosen treatments for the tags; the form itself only sends their IDs.
  const [treatments, setTreatments] = useState<LeadTreatment[]>([]);
  const [form, setForm] = useState<CreateLeadInput>({ fullName: "", phone: "", email: "", preferredChannel: "", city: "", sourceId: "", interestedServiceIds: [], message: "", hot: false, assigneeId: "" });
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const save = () => {
    setError("");
    startTransition(async () => {
      const result = await callAction(() => createLeadAction(form));
      if (!result.success) {
        setError(firstErrorMessage(result));
        return;
      }
      toast.success(result.data.existingPatientNo ? `Lead added. They're already patient ${result.data.existingPatientNo}.` : "Lead added.");
      router.push(leadsHref(state, { add: false, lead: result.data.id }), { scroll: false });
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Add a lead"
      onClose={() => router.push(closeHref, { scroll: false })}
      className="m-0 ml-auto h-dvh max-h-dvh w-[min(460px,100vw)] max-w-none translate-x-0 overflow-hidden rounded-l-[28px] bg-[#F7F9FC] p-0 text-[#0E2A47] shadow-2xl transition-transform duration-300 ease-out backdrop:bg-[#0E2A47]/30 starting:translate-x-full max-[480px]:rounded-none"
    >
      <div className="flex h-full flex-col">
        <div className="card-blue flex items-start justify-between gap-3 px-6 pt-5 pb-6 text-white">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-semibold tracking-[0.1em] text-[#F6B347] uppercase">Leads</span>
            <h2 className="text-[26px] leading-tight">Add a lead</h2>
            <p className="text-[13px] text-[#D3E2F5]">For walk-ins, phone calls and messages that didn&apos;t come in through a connected app.</p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close"
            className="grid size-10 shrink-0 place-items-center rounded-full bg-[#2A64A8] hover:bg-[#3A74B6]"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-6 py-4">
          <h3 className="text-xs font-semibold tracking-[0.06em] text-[#46566B] uppercase">Lead details</h3>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            <label className={cn(label, "col-span-2")}>
              Full name
              <input value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} placeholder="e.g. Andrea Santos" className={field} />
            </label>
            <label className={label}>
              Mobile
              <input value={form.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} type="tel" placeholder="+63" className={field} />
            </label>
            <label className={label}>
              Email
              <input
                value={form.email ?? ""}
                onChange={(e) => set({ email: e.target.value })}
                type="email"
                placeholder="name@email.com"
                className={field}
              />
            </label>
            <label className={cn(label, "col-span-2")}>
              City
              <select value={form.city ?? ""} onChange={(e) => set({ city: e.target.value as CreateLeadInput["city"] })} className={field}>
                <option value="">Not known</option>
                <optgroup label="Metro Manila">
                  {METRO_MANILA_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </optgroup>
                <option value={OUTSIDE_METRO_MANILA}>{OUTSIDE_METRO_MANILA}</option>
              </select>
            </label>
            <label className={label}>
              Preferred app
              <select
                value={form.preferredChannel ?? ""}
                onChange={(e) => set({ preferredChannel: e.target.value as CreateLeadInput["preferredChannel"] })}
                className={field}
              >
                <option value="">Not known</option>
                {MESSAGE_CHANNELS.map((c) => (
                  <option key={c} value={c}>
                    {CHANNEL_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Came in from
              <select value={form.sourceId ?? ""} onChange={(e) => set({ sourceId: e.target.value })} className={field}>
                <option value="">Not known</option>
                {options.sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <div role="group" aria-labelledby="lead-treatments" className={cn(label, "col-span-full")}>
              <span id="lead-treatments">Interested in · leave empty if not sure yet</span>
              <TreatmentSelector
                value={treatments}
                categories={options.treatmentCategories}
                search={searchLeadTreatmentsAction}
                max={MAX_LEAD_TREATMENTS}
                noun="treatment"
                highlightFirst
                onConfirm={async (next) => {
                  setTreatments(next);
                  set({ interestedServiceIds: next.map((t) => t.id) });
                  return true;
                }}
              />
            </div>
            <label className={label}>
              Assign to
              <select value={form.assigneeId ?? ""} onChange={(e) => set({ assigneeId: e.target.value })} className={field}>
                <option value="">Leave unassigned</option>
                {options.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2 flex items-center gap-2 pt-1 text-sm">
              <input type="checkbox" checked={form.hot} onChange={(e) => set({ hot: e.target.checked })} className="size-4 accent-[#B42318]" />
              Hot lead · call within the hour
            </label>
          </div>
          <label className={label}>
            What they said
            <textarea
              value={form.message ?? ""}
              onChange={(e) => set({ message: e.target.value })}
              rows={2}
              maxLength={2000}
              className="rounded-2xl border border-[#D5DCE5] bg-white px-4 py-2.5 text-sm"
            />
          </label>
          {error ? (
            <p role="alert" className="rounded-xl bg-[#FDECEA] px-3 py-2 text-sm text-[#A1301F]">
              {error}
            </p>
          ) : null}
        </div>
        <div className="flex gap-3 border-t border-[#E3E7ED] bg-white/70 px-6 pt-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
          <button
            type="button"
            disabled={pending}
            onClick={save}
            className="fill-orange h-12 flex-1 rounded-full text-[15px] font-medium text-[#0E2A47] disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save lead"}
          </button>
          <button type="button" onClick={() => dialogRef.current?.close()} className="h-12 rounded-full border border-[#D5DCE5] bg-white px-5 text-[15px]">
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
