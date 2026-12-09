"use client";

import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { FormRootError, FormTextField } from "@/components/forms/form-field";
import { inputClass } from "@/components/forms/styles";
import { cn } from "@/lib/utils";
import { SubmitButton } from "@/components/forms/submit-button";
import { Modal } from "@/components/shared/modal";
import { useActionForm } from "@/hooks/use-action-form";
import { SECURITY } from "@backend/config/security";
import { ROLE_LABELS, type Role } from "@backend/config/permissions";
import { DESIGNATIONS, DESIGNATION_LABELS, type AssignableService, type Designation } from "@backend/features/providers/providers.types";
import { inviteUserAction } from "@backend/features/users/users.controller";
import { inviteUserSchema } from "@backend/features/users/user.schema";
import type { InviteOptions } from "@backend/features/users/users.types";
import { RolePicker } from "../role-picker";
import { AssignedServicesSummary, ServiceAssignmentDialog, TreatmentAreaChips } from "../service-assignment";
import { memberHref } from "./team-routes";
import { buttonClass, useTeamWorkspace } from "./team-workspace";

const selectField =
  "h-10 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 disabled:opacity-60";

/** Page title card with the invite action; the invite form opens in a dialog so the workspace below never moves. */
export function TeamHeader({ inviteOptions }: { inviteOptions: InviteOptions | null }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[24px] px-5 py-4">
      <div className="flex min-w-0 flex-col">
        <h2 className="text-xl font-normal">Team &amp; roles</h2>
        <p className="text-[13px] text-[#46566B]">Manage employees, their access, clinical setup and account security</p>
      </div>
      {inviteOptions ? (
        <>
          <button type="button" onClick={() => setOpen(true)} className="btn-navy inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-5 text-sm font-medium text-white">
            <Plus className="size-4" aria-hidden />
            Invite employee
          </button>
          <Modal open={open} onClose={() => setOpen(false)} className="w-[min(980px,calc(100vw-24px))]" title="Invite an employee" description={`They get a link to set their own password. The link expires in ${SECURITY.invite.tokenTtlHours} hours.`}>
            {open ? <InviteForm options={inviteOptions} onDone={() => setOpen(false)} /> : null}
          </Modal>
        </>
      ) : null}
    </section>
  );
}

function InviteForm({ options, onDone }: { options: InviteOptions; onDone: () => void }) {
  const { navigate, invalidateDirectory } = useTeamWorkspace();
  const { form, onSubmit, isPending } = useActionForm({
    schema: inviteUserSchema,
    defaultValues: { name: "", email: "", role: options.roles.includes("DENTIST") ? "DENTIST" : options.roles[0], designation: null, primarySpecialty: null, serviceIds: [] },
    action: inviteUserAction,
    toastOnSuccess: false,
    onSuccess: (data) => {
      const open = { label: "Open", onClick: () => navigate(memberHref(data.userId)) };
      if (data.emailSent) toast.success("Invitation sent.", { action: open });
      else toast.warning("Account created, but the invitation email could not be sent. Check the email settings.", { action: open });
      invalidateDirectory();
      onDone();
    },
  });

  const [services, setServices] = useState<AssignableService[]>([]);
  const [picking, setPicking] = useState(false);
  const role = form.watch("role") as Role;
  const designation = (form.watch("designation") as Designation | null | undefined) ?? null;
  const specialty = (form.watch("primarySpecialty") as string | null | undefined) ?? null;
  const dentist = role === "DENTIST";
  const errors = form.formState.errors;
  const nameValue = (form.watch("name") as string | undefined)?.trim();
  const summary = [nameValue || "New employee", ROLE_LABELS[role], dentist && designation ? DESIGNATION_LABELS[designation] : null, dentist && services.length ? `${services.length} service${services.length === 1 ? "" : "s"}` : null]
    .filter(Boolean)
    .join(" · ");

  // The clinical setup only applies to dentists; switching role clears it so nothing hidden is sent.
  const changeRole = (next: Role) => {
    form.setValue("role", next, { shouldValidate: true });
    if (next === "DENTIST") return;
    form.setValue("designation", null);
    form.setValue("primarySpecialty", null);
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
          <Section title="Employee role *" hint="Sets their starting windows and tabs; you can fine-tune them after.">
            <RolePicker roles={options.roles} value={role} onChange={changeRole} disabled={isPending} />
          </Section>
        </div>

        {dentist ? (
          <Section title="Clinical setup" hint="Optional. You can also do this later in their Clinical profile; working hours are set there too.">
            <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[#E3E7ED] bg-white/80 p-4">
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
