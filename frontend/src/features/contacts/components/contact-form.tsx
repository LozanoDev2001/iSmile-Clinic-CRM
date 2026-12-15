"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CHANNEL_LABELS } from "@/features/patients/format";
import { cn } from "@/lib/utils";
import { createContactAction, updateContactAction } from "@backend/features/contacts/contacts.controller";
import type { ContactDetail, NewContactInput } from "@backend/features/contacts/contacts.types";
import { MESSAGE_CHANNELS } from "@backend/features/patients/patient.schema";
import { BILLING_ENABLED } from "@backend/config/features";
import { callAction, firstErrorMessage } from "@/lib/call-action";

const DISCARD_PROMPT = "You have unsaved changes to this contact. Leave without saving?";
const label = "flex min-w-0 flex-col gap-1.5 text-[13px] text-report-muted";
const field = "h-11 w-full rounded-lg border border-report-border bg-white px-3 text-sm text-report-navy outline-none focus-visible:border-report-blue focus-visible:ring-3 focus-visible:ring-report-blue/15 disabled:bg-report-head disabled:opacity-80";

type FormValues = Omit<NewContactInput, "contactType"> & { contactType: NewContactInput["contactType"] };

const valuesOf = (contact: ContactDetail | null): FormValues => ({
  fullName: contact?.fullName ?? "",
  phone: contact?.phone ?? "",
  email: contact?.email ?? "",
  preferredChannel: (contact?.preferredChannel ?? "") as FormValues["preferredChannel"],
  address: contact?.address ?? "",
  marketingOptIn: contact?.marketingOptIn ?? false,
  contactType: "partner",
});

const sameValues = (a: FormValues, b: FormValues) => (Object.keys(a) as (keyof FormValues)[]).every((k) => (a[k] ?? "") === (b[k] ?? ""));

/** Warns before a link or tab close would drop unsaved edits. */
function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest("a[href]");
      if (link && !window.confirm(DISCARD_PROMPT)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty]);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-report-navy">{title}</h3>
      {children}
    </section>
  );
}

interface ContactFormProps {
  /** The contact to edit, or null to create a partner / other contact. */
  contact: ContactDetail | null;
  canEdit: boolean;
  /** Avatar, name and links; stays in view while the details scroll. */
  header: ReactNode;
  /** Linked leads and patients, shown under the form. */
  related?: ReactNode;
}

/** The contact profile: a fixed header, the details that scroll, and a fixed save bar. */
export function ContactForm({ contact, canEdit, header, related }: ContactFormProps) {
  const router = useRouter();
  const [saved, setSaved] = useState(() => valuesOf(contact));
  const [form, setForm] = useState(saved);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const dirty = !sameValues(form, saved);
  const set = (patch: Partial<FormValues>) => setForm((f) => ({ ...f, ...patch }));
  useUnsavedGuard(dirty && !pending);

  const save = () => {
    setError("");
    startTransition(async () => {
      const { contactType, ...details } = form;
      const result = contact ? await callAction(() => updateContactAction(contact.id, details)) : await callAction(() => createContactAction({ ...details, contactType }));
      if (!result.success) {
        setError(firstErrorMessage(result));
        return;
      }
      setSaved(form);
      toast.success(result.message ?? "Saved.");
      if (contact) router.refresh();
      else router.push(`/contacts?id=${result.data.id}`);
    });
  };

  return (
    <section aria-label={contact ? "Contact details" : "New contact"} className="flex min-w-0 flex-col rounded-xl border border-report-border bg-white lg:min-h-0 lg:flex-1 lg:overflow-hidden">
      <header className="shrink-0 border-b border-report-border px-5 py-4">{header}</header>

      <div className={cn("grid content-start gap-6 p-5 lg:scroll-panel lg:min-h-0 lg:flex-1", related && "2xl:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]")}>
        <fieldset disabled={!canEdit || pending} className="flex min-w-0 flex-col gap-6">
          <Section title="Contact information">
            <div className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2">
              <label className={label}>
                Full name
                <input value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} autoComplete="off" className={field} />
              </label>
              {contact ? null : (
                <label className={label}>
                  Type
                  <select value={form.contactType} onChange={(e) => set({ contactType: e.target.value as FormValues["contactType"] })} className={field}>
                    <option value="partner">{BILLING_ENABLED ? "Partner (HMO, lab, supplier)" : "Partner (lab, supplier)"}</option>
                    <option value="other">Other</option>
                  </select>
                </label>
              )}
              <label className={label}>
                Mobile
                <input value={form.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} type="tel" className={field} />
              </label>
              <label className={label}>
                Email
                <input value={form.email ?? ""} onChange={(e) => set({ email: e.target.value })} type="email" className={field} />
              </label>
              <label className={label}>
                Preferred app
                <select value={form.preferredChannel ?? ""} onChange={(e) => set({ preferredChannel: e.target.value as FormValues["preferredChannel"] })} className={field}>
                  <option value="">Not known</option>
                  {MESSAGE_CHANNELS.map((c) => (
                    <option key={c} value={c}>
                      {CHANNEL_LABELS[c]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={cn(label, "sm:col-span-2")}>
                Address
                <input value={form.address ?? ""} onChange={(e) => set({ address: e.target.value })} className={field} />
              </label>
            </div>
          </Section>

          <Section title="Communication preferences">
            <label className="flex items-start gap-2.5 text-sm text-report-navy">
              <input type="checkbox" checked={form.marketingOptIn ?? false} onChange={(e) => set({ marketingOptIn: e.target.checked })} className="mt-0.5 size-4 accent-report-blue" />
              <span className="flex flex-col gap-0.5">
                Agrees to receive clinic news and promos
                <span className="text-xs text-report-muted">Only change this when the contact has asked for it.</span>
              </span>
            </label>
          </Section>

        </fieldset>
        {related}
      </div>

      {canEdit ? (
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-report-border bg-white px-5 py-3 max-lg:sticky max-lg:bottom-0 max-lg:rounded-b-xl">
          {error ? (
            <p role="alert" className="mr-auto text-[13px] text-report-negative">
              {error}
            </p>
          ) : dirty ? (
            <p className="mr-auto text-[13px] text-report-muted">Unsaved changes</p>
          ) : null}
          {dirty && contact ? (
            <button type="button" onClick={() => {
                setForm(saved);
                setError("");
              }} disabled={pending} className="h-10 rounded-lg px-4 text-sm font-medium text-report-navy hover:bg-report-head disabled:opacity-60">
              Cancel
            </button>
          ) : null}
          <button type="button" onClick={save} disabled={pending || (contact !== null && !dirty)} className="h-10 rounded-lg bg-report-navy px-5 text-sm font-medium text-white hover:bg-report-navy/90 disabled:opacity-50">
            {pending ? "Saving…" : contact ? "Save changes" : "Add contact"}
          </button>
        </footer>
      ) : null}
    </section>
  );
}
