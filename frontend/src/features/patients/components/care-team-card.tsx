"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { InfoCard } from "@/components/shared/info-card";
import { Modal } from "@/components/shared/modal";
import { primaryButtonClass, selectClass } from "@/components/forms/styles";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@backend/lib/api/response";
import type { TreatmentCategoryTab } from "@backend/features/catalog/catalog.types";
import type { CareTeam, EligibleDentist, PlannedTreatment } from "@backend/features/care-team/care-team.types";
import { addTreatmentsAction, cancelTreatmentAction, reassignTreatmentAction, transferPrimaryDentistAction } from "@backend/features/care-team/care-team.controller";
import { formatDay } from "../format";
import { RequestedTreatments, dentistLabel, eligibleFor, type RequestedRow } from "./requested-treatments";
import { BILLING_ENABLED } from "@backend/config/features";
import { callAction } from "@/lib/call-action";

type Dialog = { kind: "transfer" } | { kind: "add" } | { kind: "assign"; item: PlannedTreatment } | { kind: "cancel"; item: PlannedTreatment } | null;

const linkButton = "text-xs text-[#1D5296] underline disabled:opacity-50";
const cancelClass = "inline-flex h-10 items-center rounded-full border border-[#D5DCE5] bg-white px-5 text-sm";
const textareaClass = "min-h-16 w-full rounded-2xl border border-[#D5DCE5] bg-white px-4 py-2.5 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15";

interface CareTeamCardProps {
  patientId: string;
  team: CareTeam;
  /** Loaded only for staff who can manage the care team. */
  dentists: EligibleDentist[] | null;
  categories: TreatmentCategoryTab[];
}

/** Who looks after the patient: the primary attending dentist, treating dentists per service, and those who did before. */
export function CareTeamCard({ patientId, team, dentists, categories }: CareTeamCardProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dentistId, setDentistId] = useState("");
  const [reason, setReason] = useState("");
  const [rows, setRows] = useState<RequestedRow[]>([]);
  const manage = team.canManage && dentists !== null;

  const open = (next: Dialog) => {
    setDentistId("");
    setReason("");
    setRows([]);
    setDialog(next);
  };

  const run = <T,>(action: () => Promise<ActionResult<T>>, after?: (data: T) => void) =>
    startTransition(async () => {
      const result = await callAction(() => action());
      if (!result.success) {
        toast.error(result.error?.message ?? "Something went wrong.");
        return;
      }
      toast.success(result.message ?? "Saved.");
      after?.(result.data);
      setDialog(null);
      router.refresh();
    });

  const treatmentRow = (t: PlannedTreatment) => (
    <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span className="[overflow-wrap:anywhere]">{t.service.name}</span>
      {manage ? (
        <span className="flex gap-3">
          <button type="button" className={linkButton} onClick={() => open({ kind: "assign", item: t })} disabled={pending}>
            {t.dentistId ? "Change dentist" : "Assign dentist"}
          </button>
          <button type="button" className={linkButton} onClick={() => open({ kind: "cancel", item: t })} disabled={pending}>
            Cancel
          </button>
        </span>
      ) : null}
    </li>
  );

  const assignItem = dialog?.kind === "assign" ? dialog.item : null;
  const assignable = assignItem && dentists ? eligibleFor(dentists, assignItem.service.id, null).filter((d) => d.id !== assignItem.dentistId) : [];
  const previousName = (id: string | null) => team.treating.find((d) => d.id === id)?.name ?? "the previous dentist";

  return (
    <InfoCard
      title="Dental care team"
      aside={
        manage ? (
          <button type="button" className={linkButton} onClick={() => open({ kind: "add" })} disabled={pending}>
            Add services
          </button>
        ) : null
      }
    >
      <div className="flex flex-col gap-4">
        <section aria-label="Primary attending dentist" className="flex flex-wrap items-start justify-between gap-2 rounded-2xl bg-[#E4EEFB] px-4 py-3">
          <div className="flex min-w-0 flex-col">
            <span className="text-[11px] tracking-[0.06em] text-[#5E6B7E] uppercase">Primary attending dentist</span>
            <span className="text-sm font-medium">{team.primary ? dentistLabel(team.primary) : "Not assigned"}</span>
            {team.primary?.since ? <span className="text-xs text-[#5E6B7E]">Since {formatDay(team.primary.since)}</span> : null}
          </div>
          {manage ? (
            <button type="button" className={linkButton} onClick={() => open({ kind: "transfer" })} disabled={pending}>
              {team.primary ? "Transfer" : "Assign"}
            </button>
          ) : null}
        </section>

        <section aria-label="Treating dentists" className="flex flex-col gap-2">
          <h3 className="text-[13px] font-medium text-[#46566B]">Treating dentists</h3>
          {team.treating.length ? (
            <ul className="flex flex-col gap-3">
              {team.treating.map((d) => (
                <li key={d.id} className="flex flex-col gap-1.5 rounded-2xl border border-[#E3E7ED] bg-white px-4 py-3">
                  <span className="text-sm font-medium">{dentistLabel(d)}</span>
                  <span className="text-xs text-[#5E6B7E]">
                    {d.treatments.length} active {d.treatments.length === 1 ? "service" : "services"} · {d.upcomingAppointments} upcoming{" "}
                    {d.upcomingAppointments === 1 ? "visit" : "visits"}
                  </span>
                  <ul className="flex flex-col gap-1">{d.treatments.map(treatmentRow)}</ul>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#5E6B7E]">No services are assigned to a treating dentist.</p>
          )}
        </section>

        {team.unassigned.length ? (
          <section aria-label="Services still to assign" className="flex flex-col gap-1.5 rounded-2xl border border-dashed border-[#E0B97A] px-4 py-3">
            <h3 className="text-[13px] font-medium text-[#7A4300]">Still to assign</h3>
            <ul className="flex flex-col gap-1">{team.unassigned.map(treatmentRow)}</ul>
          </section>
        ) : null}

        {team.previous.length ? (
          <section aria-label="Previous dentists" className="flex flex-col gap-1.5">
            <h3 className="text-[13px] font-medium text-[#46566B]">Previous dentists</h3>
            <ul className="flex flex-col gap-1 text-sm">
              {team.previous.map((p) => (
                <li key={p.id}>
                  {p.name}
                  <span className="text-[#5E6B7E]">{[p.services.join(", "), p.lastAt ? `last ${formatDay(p.lastAt)}` : null].filter(Boolean).map((x) => ` · ${x}`).join("")}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

      </div>

      {dentists ? (
        <>
          <Modal
            open={dialog?.kind === "transfer"}
            onClose={() => setDialog(null)}
            title="Transfer primary attending dentist"
            description={BILLING_ENABLED ? "Appointments, treatments and invoices stay with whoever they belong to." : "Appointments and treatments stay with whoever they belong to."}
            footer={
              <>
                <button type="button" className={cancelClass} onClick={() => setDialog(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={cn(primaryButtonClass, "h-10 px-5 text-sm")}
                  disabled={pending || reason.trim().length < 3}
                  onClick={() => run(() => transferPrimaryDentistAction({ patientId, dentistId, expectedCurrentId: team.primary?.id ?? null, reason }))}
                >
                  Transfer
                </button>
              </>
            }
          >
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5 text-[13px] text-[#46566B]">
                New primary attending dentist
                <select value={dentistId} onChange={(e) => setDentistId(e.target.value)} className={cn(selectClass, "h-10 px-3 text-sm")}>
                  <option value="">Not assigned</option>
                  {dentists
                    .filter((d) => d.id !== team.primary?.id)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {dentistLabel(d)}
                      </option>
                    ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-[13px] text-[#46566B]">
                Reason
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} className={textareaClass} placeholder="e.g. Patient asked to see Dr. Cruz" />
              </label>
            </div>
          </Modal>

          <Modal
            open={!!assignItem}
            onClose={() => setDialog(null)}
            title={assignItem ? `Treating dentist for ${assignItem.service.name}` : "Treating dentist"}
            description="Only dentists assigned to this service are listed. Booked visits are not moved."
            footer={
              <>
                <button type="button" className={cancelClass} onClick={() => setDialog(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={cn(primaryButtonClass, "h-10 px-5 text-sm")}
                  disabled={pending || !dentistId || (!!assignItem?.dentistId && reason.trim().length < 3)}
                  onClick={() =>
                    assignItem &&
                    run(
                      () => reassignTreatmentAction({ itemId: assignItem.id, dentistId, expectedDentistId: assignItem.dentistId, reason }),
                      ({ upcomingWithPrevious: n }) => {
                        if (n) toast.info(`${n} upcoming ${n === 1 ? "visit" : "visits"} with ${previousName(assignItem.dentistId)} include this service. Reschedule in the calendar if needed.`);
                      },
                    )
                  }
                >
                  Save
                </button>
              </>
            }
          >
            <div className="flex flex-col gap-3">
              {assignable.length ? (
                <label className="flex flex-col gap-1.5 text-[13px] text-[#46566B]">
                  Treating dentist
                  <select value={dentistId} onChange={(e) => setDentistId(e.target.value)} className={cn(selectClass, "h-10 px-3 text-sm")}>
                    <option value="">Choose a dentist</option>
                    {assignable.map((d) => (
                      <option key={d.id} value={d.id}>
                        {dentistLabel(d)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="text-sm text-[#7A4300]">No other eligible dentist is currently assigned to this service.</p>
              )}
              {assignItem?.dentistId ? (
                <label className="flex flex-col gap-1.5 text-[13px] text-[#46566B]">
                  Reason for the change
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} className={textareaClass} />
                </label>
              ) : null}
            </div>
          </Modal>

          <Modal
            open={dialog?.kind === "cancel"}
            onClose={() => setDialog(null)}
            title={dialog?.kind === "cancel" ? `Cancel ${dialog.item.service.name}?` : "Cancel service"}
            description="The service stays in the record as cancelled."
            footer={
              <>
                <button type="button" className={cancelClass} onClick={() => setDialog(null)}>
                  Keep it
                </button>
                <button
                  type="button"
                  className="inline-flex h-10 items-center rounded-full bg-[#B42318] px-5 text-sm text-white disabled:opacity-50"
                  disabled={pending || reason.trim().length < 3}
                  onClick={() => dialog?.kind === "cancel" && run(() => cancelTreatmentAction({ itemId: dialog.item.id, reason }))}
                >
                  Cancel service
                </button>
              </>
            }
          >
            <label className="flex flex-col gap-1.5 text-[13px] text-[#46566B]">
              Reason
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} className={textareaClass} placeholder="e.g. Patient declined" />
            </label>
          </Modal>

          <Modal
            open={dialog?.kind === "add"}
            onClose={() => setDialog(null)}
            title="Add required services"
            className="w-[min(720px,calc(100vw-24px))]"
            footer={
              <>
                <button type="button" className={cancelClass} onClick={() => setDialog(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={cn(primaryButtonClass, "h-10 px-5 text-sm")}
                  disabled={pending || !rows.length}
                  onClick={() => run(() => addTreatmentsAction({ patientId, treatments: rows.map((r) => ({ serviceId: r.serviceId, dentistId: r.dentistId })) }))}
                >
                  Add services
                </button>
              </>
            }
          >
            <RequestedTreatments value={rows} onChange={setRows} dentists={dentists} categories={categories} suggestedDentistId={team.primary?.id ?? null} onlyDentistId={null} disabled={pending} />
          </Modal>
        </>
      ) : null}
    </InfoCard>
  );
}
