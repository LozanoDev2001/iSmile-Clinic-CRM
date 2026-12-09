"use client";

import { TreatmentSelector, type SelectedTreatment } from "@/components/shared/treatment-selector";
import { selectClass } from "@/components/forms/styles";
import { cn } from "@/lib/utils";
import type { TreatmentCategoryTab } from "@backend/features/catalog/catalog.types";
import type { EligibleDentist } from "@backend/features/care-team/care-team.types";
import { MAX_PATIENT_TREATMENTS } from "@backend/features/patients/patient.schema";
import { searchPatientServicesAction } from "@backend/features/patients/patients.controller";

export interface RequestedRow {
  serviceId: string;
  name: string;
  dentistId: string;
}

/** "Dr. Cruz · Specialist Dentist, Orthodontics": who the dentist is, as staff choose between them. */
export const dentistLabel = (d: { name: string; designation: string | null; specialty: string | null }) =>
  [d.name, [d.designation, d.specialty].filter(Boolean).join(", ")].filter(Boolean).join(" · ");

/** The dentists who can treat a service: assigned to it, and only the signed-in dentist when they are restricted to themselves. */
export const eligibleFor = (dentists: EligibleDentist[], serviceId: string, onlyDentistId: string | null) =>
  dentists.filter((d) => d.serviceIds.includes(serviceId) && (!onlyDentistId || d.id === onlyDentistId));

interface RequestedTreatmentsProps {
  value: RequestedRow[];
  onChange: (rows: RequestedRow[]) => void;
  dentists: EligibleDentist[];
  categories: TreatmentCategoryTab[];
  /** Suggested for each new service when they are assigned to it. */
  suggestedDentistId: string | null;
  onlyDentistId: string | null;
  disabled?: boolean;
}

/** Required dental services, each with its own treating dentist chosen from the dentists assigned to that service. */
export function RequestedTreatments({ value, onChange, dentists, categories, suggestedDentistId, onlyDentistId, disabled }: RequestedTreatmentsProps) {
  const choose = async (next: SelectedTreatment[]) => {
    onChange(
      next.map((s) => {
        const kept = value.find((r) => r.serviceId === s.id);
        if (kept) return kept;
        const suggested = eligibleFor(dentists, s.id, onlyDentistId).some((d) => d.id === suggestedDentistId) ? suggestedDentistId : "";
        return { serviceId: s.id, name: s.name, dentistId: suggested ?? "" };
      }),
    );
    return true;
  };
  const setDentist = (serviceId: string, dentistId: string) => onChange(value.map((r) => (r.serviceId === serviceId ? { ...r, dentistId } : r)));

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-col gap-1.5">
        <span id="requested-services" className="text-[13px] text-[#46566B]">
          Required dental services
        </span>
        <div role="group" aria-labelledby="requested-services">
          <TreatmentSelector
            value={value.map((r) => ({ id: r.serviceId, name: r.name, active: true }))}
            categories={categories}
            search={searchPatientServicesAction}
            max={MAX_PATIENT_TREATMENTS}
            noun="dental service"
            onConfirm={choose}
            disabled={disabled}
          />
        </div>
      </div>
      {value.length ? (
        <ul aria-label="Treating dentists" className="flex flex-col divide-y divide-[#E3E7ED] rounded-2xl border border-[#E3E7ED] bg-white">
          {value.map((r) => {
            const eligible = eligibleFor(dentists, r.serviceId, onlyDentistId);
            const id = `treating-${r.serviceId}`;
            return (
              <li key={r.serviceId} className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center">
                <label htmlFor={id} className="text-sm [overflow-wrap:anywhere]">
                  {r.name}
                </label>
                {eligible.length ? (
                  <select id={id} value={r.dentistId} onChange={(e) => setDentist(r.serviceId, e.target.value)} disabled={disabled} className={cn(selectClass, "h-10 px-3 text-sm")}>
                    <option value="">Assign later</option>
                    {eligible.map((d) => (
                      <option key={d.id} value={d.id}>
                        {dentistLabel(d)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span id={id} className="text-xs text-[#7A4300]">
                    No eligible dentist is currently assigned to this service.
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
