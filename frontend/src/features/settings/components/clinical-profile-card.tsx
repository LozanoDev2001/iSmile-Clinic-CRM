"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Pill } from "@/components/shared/pill";
import { CLINIC_TIME_ZONE } from "@/config/clinic";
import { cn } from "@/lib/utils";
import { previewClinicalProfileImpactAction, saveClinicalProfileAction } from "@backend/features/providers/providers.controller";
import { DESIGNATIONS, DESIGNATION_LABELS, MAX_AFFILIATIONS, MAX_CREDENTIALS, MAX_QUALIFICATIONS, type AssignableService, type Designation } from "@backend/features/providers/providers.types";
import type { AffectedAppointment, ClinicalProfile, ClinicalProfileView } from "@backend/features/providers/providers.types";
import { treatmentAreaKeys } from "@backend/features/providers/treatment-areas";
import { AssignedServicesSummary, ServiceAssignmentDialog, TreatmentAreaChips } from "./service-assignment";
import { SaveBar } from "./team/save-bar";
import { firstNameOf } from "./team/team-routes";
import { useTeamWorkspace, useUnsavedChanges } from "./team/team-workspace";
import { Switch } from "@/components/shared/switch";
import { callAction } from "@/lib/call-action";

type Draft = Omit<ClinicalProfile, "practiceAreas">;

const EMPTY: Draft = { bookable: false, designation: null, qualifications: null, position: null, credentials: null, affiliations: null, primarySpecialty: null, serviceIds: [] };
const trimmed = (text: string | null) => text?.trim() || null;
const canonical = (p: Draft, clearLegacy: boolean) =>
  JSON.stringify([p.bookable, p.designation, trimmed(p.qualifications), p.position, trimmed(p.credentials), trimmed(p.affiliations), p.designation === "specialist" ? p.primarySpecialty : null, [...p.serviceIds].sort(), clearLegacy]);

const whenFormat = new Intl.DateTimeFormat("en-PH", { timeZone: CLINIC_TIME_ZONE, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const field =
  "h-10 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 disabled:opacity-60";
const label = "text-[13px] font-medium text-[#0E2A47]";

/** Whether this person treats patients, their professional standing and the services they may be booked for; separate from their access. */
export function ClinicalProfileCard({ view }: { view: ClinicalProfileView }) {
  const { invalidateDirectory } = useTeamWorkspace();
  const saved: Draft = view.profile ?? EMPTY;
  const [profile, setProfile] = useState<Draft>(saved);
  const [services, setServices] = useState<AssignableService[]>(view.selectedServices);
  const [clearLegacy, setClearLegacy] = useState(false);
  const [picking, setPicking] = useState(false);
  const [affected, setAffected] = useState<AffectedAppointment[] | null>(null);
  const [pending, startTransition] = useTransition();
  const disabled = !view.editable || pending;
  const firstName = firstNameOf(view.member.name);
  const dirty = canonical(profile, clearLegacy) !== canonical(saved, false);
  useUnsavedChanges(`clinical-${view.member.id}`, dirty);

  // A switched-off specialty stays listed only where this profile already uses it.
  const usable = view.specialties.filter((s) => s.active || s.key === view.profile?.primarySpecialty);
  const usablePositions = view.positions.filter((p) => p.active || p.key === view.profile?.position);
  const derived = new Set(treatmentAreaKeys(services, view.categories.map((c) => c.key)));
  const unmatched = view.legacyAreas.filter((a) => !derived.has(a.key));

  const discard = () => {
    setProfile(saved);
    setServices(view.selectedServices);
    setClearLegacy(false);
    setAffected(null);
  };
  const set = (patch: Partial<Draft>) => {
    setAffected(null);
    setProfile((p) => ({ ...p, ...patch }));
  };

  const save = (confirmImpact: boolean) =>
    startTransition(async () => {
      if (profile.designation === "specialist" && !profile.primarySpecialty) return void toast.error("Choose the recognised specialty.");
      const input = { userId: view.member.id, ...profile, clearLegacyAreas: clearLegacy, confirmImpact };
      const result = await callAction(() => saveClinicalProfileAction(input));
      if (result.success) {
        setAffected(null);
        setClearLegacy(false);
        toast.success(result.message ?? "Saved.");
        invalidateDirectory();
        return;
      }
      if (!result.error.fields?.confirmImpact) {
        toast.error(result.error.message);
        return;
      }
      const preview = await callAction(() => previewClinicalProfileImpactAction(input));
      if (preview.success) setAffected(preview.data);
      else toast.error(preview.error.message);
    });

  return (
    <section aria-label="Clinical profile" className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <h3 className="text-[15px] font-medium">Clinical profile</h3>
          <span className="text-[13px] text-[#5E6B7E]">Whether {firstName} sees patients, their professional standing and the procedures they may be booked for. This doesn’t change what they can open in the app.</span>
        </div>
        {view.profile ? null : <Pill tone="muted">Not a provider yet</Pill>}
      </div>

      <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#F4F6F9]/80 px-3.5 py-3">
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px]">Takes appointments</span>
          <span className="text-xs text-[#5E6B7E]">Shown in the calendar, booking and Mia’s suggestions</span>
        </span>
        <Switch checked={profile.bookable} size="md" label="Takes appointments" disabled={disabled} onChange={(bookable) => set({ bookable })} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className={label}>Position at the clinic</span>
          <select value={profile.position ?? ""} disabled={disabled} onChange={(e) => set({ position: e.target.value || null })} className={field}>
            <option value="">No position</option>
            {usablePositions.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
          <span className="text-xs text-[#5E6B7E]">Managed under Clinical positions.</span>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className={label}>Credentials</span>
          <input
            value={profile.credentials ?? ""}
            disabled={disabled}
            maxLength={MAX_CREDENTIALS}
            placeholder="e.g. DMD, FPPDSI"
            onChange={(e) => set({ credentials: e.target.value || null })}
            className={field}
          />
          <span className="text-xs text-[#5E6B7E]">Shown after the name on the website.</span>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className={label}>Professional designation</span>
          <select
            value={profile.designation ?? ""}
            disabled={disabled}
            onChange={(e) => {
              const designation = (e.target.value || null) as Designation | null;
              set({ designation, primarySpecialty: designation === "specialist" ? profile.primarySpecialty : null });
            }}
            className={field}
          >
            <option value="">Not set</option>
            {DESIGNATIONS.map((d) => (
              <option key={d} value={d}>
                {DESIGNATION_LABELS[d]}
              </option>
            ))}
          </select>
          {profile.designation ? null : <span className="text-xs text-[#7A4300]">Needs review: choose General or Specialist Dentist.</span>}
        </label>
        {profile.designation === "specialist" ? (
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={label}>Recognised specialty *</span>
            <select value={profile.primarySpecialty ?? ""} disabled={disabled} onChange={(e) => set({ primarySpecialty: e.target.value || null })} className={field}>
              <option value="">Choose a specialty</option>
              {usable.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <span className="text-xs text-[#5E6B7E]">Only where formally recognised. Never set from the services assigned.</span>
          </label>
        ) : null}
        <label className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
          <span className={label}>Education and training</span>
          <textarea
            value={profile.qualifications ?? ""}
            disabled={disabled}
            maxLength={MAX_QUALIFICATIONS}
            rows={3}
            placeholder={"One per line, e.g.\nDoctor of Dental Medicine, Centro Escolar University, 1998"}
            onChange={(e) => set({ qualifications: e.target.value || null })}
            className={cn(field, "h-auto rounded-2xl py-2")}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 md:col-span-2">
          <span className={label}>Memberships and awards</span>
          <textarea
            value={profile.affiliations ?? ""}
            disabled={disabled}
            maxLength={MAX_AFFILIATIONS}
            rows={3}
            placeholder={"One per line, e.g.\nMember, Philippine Dental Association"}
            onChange={(e) => set({ affiliations: e.target.value || null })}
            className={cn(field, "h-auto rounded-2xl py-2")}
          />
        </label>
      </div>

      <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[#E3E7ED] bg-white/70 p-4">
        <AssignedServicesSummary services={services} categories={view.categories} editable={view.editable && !pending} onManage={() => setPicking(true)} />
        <TreatmentAreaChips services={services} categories={view.categories} />
      </div>

      {view.legacyAreas.length && !clearLegacy ? (
        <div role="status" className="flex flex-col gap-2 rounded-2xl border border-[#F3D19C] bg-[#FFF7EA] px-4 py-3 text-[13px] text-[#5A3500]">
          <p>
            <span className="font-medium">Review earlier practice areas.</span> Before treatment areas were generated from services, these were picked by hand: {view.legacyAreas.map((a) => a.label).join(", ")}.
          </p>
          {unmatched.length ? (
            <p>Not covered by assigned services: {unmatched.map((a) => a.label).join(", ")}. Assign the matching services if {firstName} performs them, or clear the old list.</p>
          ) : (
            <p>All are covered by assigned services, so the old list can be cleared.</p>
          )}
          {view.editable ? (
            <button type="button" disabled={pending} onClick={() => setClearLegacy(true)} className="self-start rounded-full border border-[#E8C58C] bg-white px-3 py-1.5 text-xs text-[#5A3500] hover:bg-[#FFF1D6]">
              Clear old list when saving
            </button>
          ) : null}
        </div>
      ) : null}
      {clearLegacy ? (
        <p className="text-xs text-[#46566B]">
          The earlier practice areas will be cleared when you save.{" "}
          <button type="button" onClick={() => setClearLegacy(false)} className="text-[#1D5296] underline">
            Keep them
          </button>
        </p>
      ) : null}

      <ServiceAssignmentDialog
        open={picking}
        dentistName={view.member.name}
        value={services}
        onClose={() => setPicking(false)}
        onDone={(next) => {
          setServices(next);
          set({ serviceIds: next.map((x) => x.id) });
          setPicking(false);
        }}
      />

      {affected ? (
        <div role="alert" className="flex flex-col gap-2 rounded-2xl bg-[#FDE3BD] px-4 py-3 text-sm text-[#5A3500]">
          <p className="font-medium">
            {affected.length} upcoming appointment{affected.length === 1 ? "" : "s"} affected. They stay on the calendar and must be followed up.
          </p>
          <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto text-[13px]">
            {affected.map((a) => (
              <li key={a.id}>
                {whenFormat.format(new Date(a.startsAt))} · {a.patientName ?? "Patient"} · {a.services.join(", ") || "No service"}
                {a.reason === "service_removed" ? " (service removed)" : ""}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => save(true)} className="fill-orange h-10 rounded-full px-5 font-medium text-[#0E2A47] disabled:opacity-60">
              Save anyway
            </button>
            <button type="button" disabled={pending} onClick={() => setAffected(null)} className="h-10 rounded-full border border-[#D5DCE5] bg-white px-5 text-[#0E2A47]">
              Keep editing
            </button>
          </div>
        </div>
      ) : null}

      {view.editable ? (
        affected ? null : (
          <SaveBar dirty={dirty} pending={pending} saveLabel="Save clinical profile" onSave={() => save(false)} onDiscard={discard} />
        )
      ) : (
        <p className="text-xs text-[#5E6B7E]">You can see this clinical profile but not change it.</p>
      )}
    </section>
  );
}
