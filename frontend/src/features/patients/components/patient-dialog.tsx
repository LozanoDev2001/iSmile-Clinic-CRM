"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, X } from "lucide-react";
import { Avatar } from "@/components/shared/avatar";
import type { PatientFile, PatientFormOptions } from "@backend/features/patients/patients.types";
import { PatientForm } from "./patient-form";

interface PatientDialogProps {
  /** Null adds a new patient. */
  patient: PatientFile | null;
  options: PatientFormOptions;
  selfDentistId: string | null;
  canEditClinical: boolean;
  closeHref: string;
}

/**
 * Adds a patient in a drawer from the right, or edits one in a dialog over their file.
 * Backdrop clicks don't close it, and closing with unsaved edits asks first.
 */
export function PatientDialog({ patient: p, options, selfDentistId, canEditClinical, closeHref }: PatientDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();
  // The form cancels this event when there are unsaved edits, so it can ask first.
  const requestClose = () => {
    if (dialogRef.current?.dispatchEvent(new Event("cancel", { cancelable: true }))) close();
  };

  useEffect(() => {
    dialogRef.current?.showModal();
    // The page behind stays visible but must not scroll under the open form.
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={p ? `Edit ${p.fullName}` : "New patient"}
      aria-describedby={p ? undefined : "new-patient-description"}
      onClose={() => router.push(closeHref, { scroll: false })}
      className={
        p
          ? "m-auto max-h-[92dvh] w-[min(960px,calc(100vw-24px))] max-w-none overflow-y-auto rounded-[28px] bg-[#EEF1F5] p-0 text-[#0E2A47] shadow-[0_30px_80px_rgba(14,42,71,0.3)] backdrop:bg-[rgba(14,42,71,0.38)]"
          : "m-0 ml-auto h-dvh max-h-dvh w-[min(720px,100vw)] max-w-[800px] translate-x-0 flex-col overflow-hidden rounded-l-[24px] bg-[#EEF1F5] p-0 text-[#0E2A47] shadow-[-24px_0_64px_rgba(14,42,71,0.22)] transition-transform duration-[240ms] ease-out backdrop:bg-[rgba(14,42,71,0.38)] open:flex starting:translate-x-full motion-reduce:transition-none max-[480px]:rounded-none"
      }
    >
      <header className={p ? "sticky top-0 z-20 flex items-center gap-3 border-b border-[#E3E7ED] bg-white px-5 py-4" : "flex shrink-0 items-center gap-3 border-b border-[#E3E7ED] bg-white px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-5"}>
        {p ? (
          <Avatar name={p.fullName} letters={2} className="size-12 bg-[#0E2A47]! text-lg text-white" />
        ) : (
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#0E2A47] text-white">
            <UserPlus className="size-5" aria-hidden />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[11px] tracking-[0.08em] text-[#5E6B7E] uppercase">{p ? `Edit patient details · ${p.patientNo}` : "New patient"}</span>
          <h2 className="truncate text-[22px] font-medium">{p ? p.fullName : "Add a patient"}</h2>
          {p ? null : <span id="new-patient-description" className="text-xs text-[#5E6B7E]">Create a patient profile and dental chart. The patient number is assigned automatically.</span>}
        </div>
        <button type="button" onClick={requestClose} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#EEF1F5] hover:bg-[#E3E7ED]">
          <X className="size-[18px]" aria-hidden />
        </button>
      </header>
      {p ? (
        <div className="p-5">
          <PatientForm patient={p} options={options} selfDentistId={selfDentistId} canEditClinical={canEditClinical} onDone={close} />
        </div>
      ) : (
        <PatientForm patient={null} options={options} selfDentistId={selfDentistId} canEditClinical={canEditClinical} onDone={close} />
      )}
    </dialog>
  );
}
