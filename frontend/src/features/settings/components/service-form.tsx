"use client";

import { FormRootError, FormTextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useActionForm } from "@/hooks/use-action-form";
import { cn } from "@/lib/utils";
import { BILLING_ENABLED } from "@backend/config/features";
import { MAX_DURATION } from "@backend/features/appointments/appointment.schema";
import { createServiceAction, updateServiceAction } from "@backend/features/catalog/catalog.controller";
import { SERVICE_DURATION_STEP, SERVICE_KINDS, TAX_CLASSES, serviceInputSchema } from "@backend/features/catalog/catalog.schema";
import { SERVICE_KIND_LABELS, TAX_CLASS_LABELS, type CatalogService, type ServiceKind, type ServiceListing } from "@backend/features/catalog/catalog.types";
import type { KeyedEntry } from "@backend/lib/keyed-list";

const DEFAULT_DURATION = 30;
export const DURATIONS = Array.from({ length: MAX_DURATION / SERVICE_DURATION_STEP }, (_, i) => (i + 1) * SERVICE_DURATION_STEP);

const fieldControl =
  "h-[42px] w-full rounded-xl border border-[#D5DCE5] bg-white px-3 text-sm text-[#0E2A47] outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 disabled:bg-[#F4F6F9]";
const fieldLabel = "flex min-w-0 flex-col gap-1.5 text-xs text-[#46566B]";
const formLabels = "[&_[data-slot=field]]:gap-1.5 [&_[data-slot=field-label]]:text-xs [&_[data-slot=field-label]]:font-normal [&_[data-slot=field-label]]:text-[#46566B]";

/** Booking length as HH:MM, matching how the clinic writes appointment lengths. */
export function hhmm(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const words = [hours ? `${hours} hr${hours > 1 ? "s" : ""}` : "", rest ? `${rest} min` : ""].filter(Boolean).join(" ");
  return `${hhmm(minutes)} · ${words}`;
}

interface ServiceFormProps {
  /** Billing fields arrive only with billing on; without them the stored values are kept on save. */
  service: (ServiceListing & Partial<Pick<CatalogService, "price" | "taxClass" | "hmoCoverable">>) | null;
  categories: KeyedEntry[];
  /** Category picked in advance when adding from a category row. */
  defaultCategoryKey?: string | null;
  vatRegistered: boolean;
  onDone: () => void;
  onCancel: () => void;
}

type Status = "active" | "not_bookable" | "off";

/** Add or edit an item; fields that don't apply to medicines and products are hidden and cleared. Billing fields show only with billing on. */
export function ServiceForm({ service, categories, defaultCategoryKey = null, vatRegistered, onDone, onCancel }: ServiceFormProps) {
  const currentCategory = service ? service.categoryKey : defaultCategoryKey;
  const { form, onSubmit, isPending } = useActionForm({
    schema: serviceInputSchema,
    defaultValues: service
      ? {
          name: service.name,
          description: service.description ?? "",
          price: String(service.price ?? 0),
          kind: service.kind,
          taxClass: service.taxClass ?? "vatable",
          hmoCoverable: service.hmoCoverable ?? false,
          durationMinutes: String(service.durationMinutes ?? DEFAULT_DURATION),
          categoryKey: service.categoryKey,
          bookable: service.bookable,
          active: service.active,
        }
      : { name: "", description: "", price: "", kind: "service", taxClass: "vatable", hmoCoverable: false, durationMinutes: String(DEFAULT_DURATION), categoryKey: defaultCategoryKey, bookable: true, active: true },
    action: (values) => (service ? updateServiceAction(service.id, values) : createServiceAction(values)),
    onSuccess: onDone,
  });

  const kind = form.watch("kind") as ServiceKind;
  const isService = kind === "service";
  const errors = form.formState.errors;
  const bool = (v: string | boolean) => v === true || v === "true";

  // One status covers both the on/off switch and appointment booking, as in the services table.
  const [active, bookable] = form.watch(["active", "bookable"]);
  const status: Status = !active ? "off" : isService && !bookable ? "not_bookable" : "active";
  function setStatus(next: Status) {
    form.setValue("active", next !== "off", { shouldDirty: true });
    if (next !== "off") form.setValue("bookable", next === "active", { shouldDirty: true });
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-label={service ? `Edit ${service.name}` : BILLING_ENABLED ? "Add a service or item" : "Add a service"} className="flex flex-col gap-4">
      <FormRootError form={form} />
      <div className={cn("grid gap-x-3 gap-y-3 sm:grid-cols-2", formLabels)}>
        <div className="min-w-0 sm:col-span-2">
          <FormTextField form={form} name="name" label={BILLING_ENABLED ? "Service or item name *" : "Service name *"} placeholder="e.g. Fluoride varnish application" autoComplete="off" className={fieldControl} />
        </div>
        <label className={cn(fieldLabel, "sm:col-span-2")}>
          Description (optional)
          <textarea rows={2} maxLength={1000} className={cn(fieldControl, "h-auto py-2")} {...form.register("description")} />
        </label>
        {BILLING_ENABLED ? (
          <label className={fieldLabel}>
            Type *
            <select className={fieldControl} {...form.register("kind")}>
              {SERVICE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {SERVICE_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {isService ? (
          <label className={fieldLabel}>
            Service category
            <select className={fieldControl} {...form.register("categoryKey", { setValueAs: (v: string | null) => v || null })}>
              <option value="">Uncategorized</option>
              {categories
                .filter((c) => c.active || c.key === currentCategory)
                .map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                    {c.active ? "" : " (switched off)"}
                  </option>
                ))}
            </select>
          </label>
        ) : null}
        {BILLING_ENABLED ? (
          <>
            <FormTextField form={form} name="price" label={vatRegistered ? "Price (₱), VAT included if VAT-able *" : "Price (₱) *"} inputMode="decimal" placeholder="e.g. 1500" autoComplete="off" className={fieldControl} />
            <label className={fieldLabel}>
              Tax classification
              <select className={fieldControl} {...form.register("taxClass")}>
                {TAX_CLASSES.map((t) => (
                  <option key={t} value={t}>
                    {TAX_CLASS_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : null}
        {isService ? (
          <label className={fieldLabel}>
            Duration per booking (HH:MM) *
            <select className={fieldControl} aria-invalid={errors.durationMinutes ? true : undefined} {...form.register("durationMinutes")}>
              {DURATIONS.map((m) => (
                <option key={m} value={m}>
                  {durationLabel(m)}
                </option>
              ))}
            </select>
            {errors.durationMinutes?.message ? <span className="text-xs text-[#A1301F]">{errors.durationMinutes.message}</span> : null}
          </label>
        ) : null}
        {BILLING_ENABLED ? (
          <label className={fieldLabel}>
            HMO eligible
            <select className={fieldControl} {...form.register("hmoCoverable", { setValueAs: bool })}>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </label>
        ) : null}
        <label className={fieldLabel}>
          Status
          <select className={fieldControl} value={status} onChange={(e) => setStatus(e.target.value as Status)}>
            <option value="active">Active</option>
            {isService ? <option value="not_bookable">Active, not bookable</option> : null}
            <option value="off">Off</option>
          </select>
        </label>
      </div>

      {isService ? (
        <p className="rounded-xl bg-[#F4F6F9] px-3 py-2 text-xs text-[#46566B]">
          Which dentists perform this service is set per dentist in Team &amp; roles › Clinical profile, based on what each dentist is qualified to do.
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 border-t border-[#E3E7ED] pt-3">
        <button type="button" onClick={onCancel} disabled={isPending} className="h-10 rounded-full border border-[#D5DCE5] bg-white px-4 text-[13px] text-[#0E2A47]">
          Cancel
        </button>
        <SubmitButton pending={isPending} pendingLabel="Saving…" className="btn-navy h-10 rounded-full px-[18px] text-[13px] text-white">
          {service ? "Save changes" : BILLING_ENABLED ? "Add to price list" : "Add service"}
        </SubmitButton>
      </div>
    </form>
  );
}
