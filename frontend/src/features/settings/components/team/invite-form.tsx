"use client";

import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { FormRootError, FormTextField } from "@/components/forms/form-field";
import { inputClass } from "@/components/forms/styles";
import { cn } from "@/lib/utils";
import { SubmitButton } from "@/components/forms/submit-button";
import { Modal } from "@/components/shared/modal";
import { useActionForm } from "@/hooks/use-action-form";
import { SECURITY } from "@backend/config/security";
import { ROLE_LABELS, type Role } from "@backend/config/permissions";
import { DESIGNATIONS, DESIGNATION_LABELS, MAX_CREDENTIALS, type AssignableService, type Designation } from "@backend/features/providers/providers.types";
import { inviteUserAction } from "@backend/features/users/users.controller";
import { inviteUserSchema } from "@backend/features/users/user.schema";
import type { InviteOptions } from "@backend/features/users/users.types";
import { RolePicker } from "../role-picker";
import { AssignedServicesSummary, ServiceAssignmentDialog, TreatmentAreaChips } from "../service-assignment";
import { buttonClass } from "./team-workspace";

const selectField =
  "h-10 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 disabled:opacity-60";

interface InviteButtonProps {
  options: InviteOptions;
  /** Button text, e.g. "Invite employee" or "Invite dentist". */
  label: string;
  /** Dialog heading, e.g. "Invite an employee". */
  title: string;
  /** Called after the account is created, with its id and whether the email went out. */
  onInvited: (result: { userId: string; emailSent: boolean }) => void;
}

/** The invite action: a button that opens the invite form in a dialog. With a single role on offer, the role picker is skipped. */
export function InviteButton({ options, label, title, onInvited }: InviteButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-navy inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-5 text-sm font-medium text-white">
        <Plus className="size-4" aria-hidden />
        {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} className="w-[min(980px,calc(100vw-24px))]" title={title} description={`They get a link to set their own password. The link expires in ${SECURITY.invite.tokenTtlHours} hours.`}>
        {open ? (
          <InviteForm
            options={options}
            onDone={() => setOpen(false)}
            onInvited={(result) => {
              setOpen(false);
              onInvited(result);
            }}
          />
        ) : null}
      </Modal>
    </>
  );
}

function InviteForm({ options, onDone, onInvited }: { options: InviteOptions; onDone: () => void; onInvited: InviteButtonProps["onInvited"] }) {
  const { form, onSubmit, isPending } = useActionForm({
    schema: inviteUserSchema,
    defaultValues: { name: "", email: "", role: options.roles.includes("DENTIST") ? "DENTIST" : options.roles[0], designation: null, primarySpecialty: null, position: null, credentials: null, serviceIds: [] },
    action: inviteUserAction,
    toastOnSuccess: false,
    onSuccess: onInvited,
  });

  const [services, setServices] = useState<AssignableService[]>([]);
  const [picking, setPicking] = useState(false);
  const role = form.watch("role") as Role;
  const designation = (form.watch("designation") as Designation | null | undefined) ?? null;
  const specialty = (form.watch("primarySpecialty") as string | null | undefined) ?? null;
  const position = (form.watch("position") as string | null | undefined) ?? null;
  const credentials = (form.watch("credentials") as string | null | undefined) ?? "";
  const dentist = role === "DENTIST";
  const errors = form.formState.errors;
  const nameValue = (form.watch("name") as string | undefined)?.trim();
  const positionLabel = options.positions.find((p) => p.key === position)?.label;
  const summary = [nameValue || "New employee", ROLE_LABELS[role], dentist ? positionLabel : null, dentist && designation ? DESIGNATION_LABELS[designation] : null, dentist && services.length ? `${services.length} service${services.length === 1 ? "" : "s"}` : null]
    .filter(Boolean)
    .join(" · ");

  // The clinical setup only applies to dentists; switching role clears it so nothing hidden is sent.
  const changeRole = (next: Role) => {
    form.setValue("role", next, { shouldValidate: true });
    if (next === "DENTIST") return;
    form.setValue("designation", null);
    form.setValue("primarySpecialty", null);
    form.setValue("position", null);
    form.setValue("credentials", null);
    form.setValue("serviceIds", []);
    setServices([]);
  };
  const changeDesignation = (next: Designation | null) => {
    form.setValue("designation", next, { shouldDirty: true });
    if (next !== "specialist") form.setValue("primarySpecialty", null, { shouldValidate: true });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-w-0 flex-col gap-5">
      <FormRootError form={form} />
      <div className={cn("grid min-w-0 gap-6", dentist && "lg:grid-cols-2 lg:gap-8")}>
        <div className="flex min-w-0 flex-col gap-5">
          <Section title="Account information" hint="They sign in with this email.">
            <div className="grid min-w-0 gap-3 [&_[data-slot=field-label]]:text-[13px] [&_[data-slot=field-label]]:font-normal [&_[data-slot=field-label]]:text-[#46566B]">
              <FormTextField form={form} name="name" label="Full name *" placeholder="e.g. Paula Mendoza" autoComplete="off" className={inputClass} />
              <FormTextField form={form} name="email" label="Work email *" type="email" placeholder="name@clinic.com" autoComplete="off" className={inputClass} />
            </div>
          </Section>
          {options.roles.length > 1 ? (
            <Section title="Employee role *" hint="Sets their starting windows and tabs; you can fine-tune them after.">
              <RolePicker roles={options.roles} value={role} onChange={changeRole} disabled={isPending} />
            </Section>
          ) : null}
        </div>

        {dentist ? (
          <Section title="Clinical setup" hint="Optional. You can also do this later in their Clinical profile, where education, memberships and working hours are set.">
            <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[#E3E7ED] bg-white/80 p-4">
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-[#0E2A47]">Position at the clinic</span>
                  <select value={position ?? ""} disabled={isPending} onChange={(e) => form.setValue("position", e.target.value || null, { shouldDirty: true })} className={cn(selectField, "w-full")}>
                    <option value="">No position</option>
                    {options.positions.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-[#0E2A47]">Credentials</span>
                  <input
                    value={credentials}
                    disabled={isPending}
                    maxLength={MAX_CREDENTIALS}
                    placeholder="e.g. DMD, FPPDSI"
                    aria-invalid={errors.credentials ? true : undefined}
                    onChange={(e) => form.setValue("credentials", e.target.value || null, { shouldValidate: true, shouldDirty: true })}
                    className={cn(selectField, "w-full")}
                  />
                  {errors.credentials?.message ? <span className="text-xs text-[#A1301F]">{errors.credentials.message}</span> : null}
                </label>
              </div>
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-[13px] font-medium text-[#0E2A47]">Professional designation</span>
                <select value={designation ?? ""} disabled={isPending} onChange={(e) => changeDesignation((e.target.value || null) as Designation | null)} className={cn(selectField, "w-full")}>
                  <option value="">Not set</option>
                  {DESIGNATIONS.map((d) => (
                    <option key={d} value={d}>
                      {DESIGNATION_LABELS[d]}
                    </option>
                  ))}
                </select>
              </label>
              {designation === "specialist" ? (
                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-[13px] font-medium text-[#0E2A47]">Recognised specialty *</span>
                  <select
                    value={specialty ?? ""}
                    disabled={isPending}
                    aria-invalid={errors.primarySpecialty ? true : undefined}
                    onChange={(e) => form.setValue("primarySpecialty", e.target.value || null, { shouldValidate: true })}
                    className={cn(selectField, "w-full")}
                  >
                    <option value="">Choose a specialty</option>
                    {options.specialties.map((sp) => (
                      <option key={sp.key} value={sp.key}>
                        {sp.label}
                      </option>
                    ))}
                  </select>
                  {errors.primarySpecialty?.message ? <span className="text-xs text-[#A1301F]">{errors.primarySpecialty.message}</span> : null}
                </label>
              ) : null}
              <AssignedServicesSummary services={services} categories={options.categories} editable={!isPending} onManage={() => setPicking(true)} />
              {errors.serviceIds?.message ? <span className="text-xs text-[#A1301F]">{errors.serviceIds.message}</span> : null}
              <TreatmentAreaChips services={services} categories={options.categories} />
            </div>
            <ServiceAssignmentDialog
              open={picking}
              dentistName={nameValue || "new dentist"}
              value={services}
              onClose={() => setPicking(false)}
              onDone={(next) => {
                setServices(next);
                form.setValue("serviceIds", next.map((x) => x.id), { shouldValidate: true, shouldDirty: true });
                setPicking(false);
              }}
            />
          </Section>
        ) : null}
      </div>

      <div className="sticky -bottom-4 -mx-5 -mb-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E3E7ED] bg-[#F7F9FC] px-5 py-3">
        <span className="min-w-0 truncate text-xs text-[#46566B]" aria-live="polite">
          {summary}
        </span>
        <span className="flex gap-2">
          <button type="button" onClick={onDone} disabled={isPending} className={buttonClass.soft}>
            Cancel
          </button>
          <SubmitButton pending={isPending} pendingLabel="Sending…" className={buttonClass.primary}>
            Send invitation
          </SubmitButton>
        </span>
      </div>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-label={title.replace(" *", "")} className="flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-col">
        <h3 className="text-sm font-medium text-[#0E2A47]">{title}</h3>
        {hint ? <p className="text-xs text-[#5E6B7E]">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}
