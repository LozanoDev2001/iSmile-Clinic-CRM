"use client";

import { useEffect, useId, useRef, useState, type BaseSyntheticEvent, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, HeartPulse, Phone, ShieldCheck, Stethoscope, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Controller, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { FormRootError, FormTextField } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useActionForm } from "@/hooks/use-action-form";
import { cn } from "@/lib/utils";
import { BILLING_ENABLED } from "@backend/config/features";
import { primaryButtonClass, fieldLabelsClass, inputClass, selectClass } from "@/components/forms/styles";
import { createPatientAction, updatePatientAction } from "@backend/features/patients/patients.controller";
import { CIVIL_STATUSES, MESSAGE_CHANNELS, SEXES, patientClinicalSchema, patientInputSchema } from "@backend/features/patients/patient.schema";
import type { PatientFile, PatientFormOptions } from "@backend/features/patients/patients.types";
import { CHANNEL_LABELS, CIVIL_STATUS_LABELS, KID_MAX_AGE, SEX_LABELS, ageFrom } from "../format";
import { toInternationalPhone } from "@backend/features/assessments/assessment.schema";
import { METRO_MANILA_CITIES, OUTSIDE_METRO_MANILA } from "@backend/features/locations/city";
import { PhoneField } from "./phone-field";
import { RequestedTreatments, dentistLabel, eligibleFor, type RequestedRow } from "./requested-treatments";

const formSchema = z.intersection(patientInputSchema, patientClinicalSchema.partial());
type FormValues = z.input<typeof formSchema>;
type FieldName = keyof FormValues & Path<FormValues>;

// Compact controls, matching the assessment form.
const input = cn(inputClass, "h-11 px-4 text-sm md:text-sm");
const select = cn(selectClass, "h-11 px-4 text-sm");
const labels = cn(fieldLabelsClass, "[&_[data-slot=field-label]]:text-[13px] [&_[data-slot=field]]:gap-1.5");
const cancelClass = "inline-flex h-11 items-center rounded-full border border-[#D5DCE5] bg-white px-5 text-sm disabled:opacity-50";

// Starts compact and grows with what is typed, up to a limit.
const textareaClass =
  "field-sizing-content min-h-16 max-h-48 rounded-2xl border border-[#D5DCE5] bg-white px-4 py-2.5 text-sm outline-none placeholder:text-[#8A97A8] focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15";

type SectionKey = "basic" | "contact" | "coverage" | "care" | "clinical";

/** The fields in each registration section, in screen order; used for section status and to open the first section with an error. */
const SECTION_FIELDS: Record<SectionKey, FieldName[]> = {
  basic: ["fullName", "dob", "sex", "civilStatus", "occupation"],
  contact: ["phone", "email", "preferredChannel", "city", "address", "marketingOptIn"],
  coverage: ["payerId", "hmoMemberNo", "scPwdId", "emergencyName", "emergencyRelationship", "emergencyPhone"],
  care: ["primaryDentistId", "treatments"],
  clinical: ["allergies", "medicalConditions", "medications"],
};
const SECTION_ORDER = Object.keys(SECTION_FIELDS) as SectionKey[];

function valuesFrom(patient: PatientFile | null): FormValues {
  const v = (x: string | null | undefined) => x ?? "";
  return {
    fullName: v(patient?.fullName),
    dob: v(patient?.dob),
    sex: (patient?.sex ?? "") as FormValues["sex"],
    civilStatus: (patient?.civilStatus ?? "") as FormValues["civilStatus"],
    occupation: v(patient?.occupation),
    phone: v(toInternationalPhone(patient?.phone ?? null)),
    email: v(patient?.email),
    address: v(patient?.address),
    city: (patient?.city ?? "") as FormValues["city"],
    preferredChannel: (patient?.preferredChannel ?? "") as FormValues["preferredChannel"],
    primaryDentistId: v(patient?.primaryDentistId),
    treatments: [],
    payerId: v(patient?.payer?.id),
    hmoMemberNo: v(patient?.hmoMemberNo),
    scPwdId: v(patient?.scPwdId),
    emergencyName: v(patient?.emergencyContact?.name),
    emergencyRelationship: v(patient?.emergencyContact?.relationship),
    emergencyPhone: v(toInternationalPhone(patient?.emergencyContact?.phone ?? null)),
    marketingOptIn: patient?.marketingOptIn ?? false,
    allergies: v(patient?.clinical?.allergies),
    medicalConditions: v(patient?.clinical?.medicalConditions),
    medications: v(patient?.clinical?.medications),
  };
}

function SelectField<T extends FieldValues>({ form, name, label, children }: { form: UseFormReturn<T, unknown, unknown>; name: Path<T>; label: string; children: ReactNode }) {
  const error = form.formState.errors[name]?.message;
  const id = `field-${name}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] text-[#46566B]">
        {label}
      </label>
      <select id={id} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : undefined} className={select} {...form.register(name)}>
        {children}
      </select>
      {error ? (
        <span id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {String(error)}
        </span>
      ) : null}
    </div>
  );
}

function TextAreaField<T extends FieldValues>({
  form,
  name,
  label,
  placeholder,
  lockedHint,
}: {
  form: UseFormReturn<T, unknown, unknown>;
  name: Path<T>;
  label: string;
  placeholder?: string;
  /** Shown instead of editing when another screen owns this value. */
  lockedHint?: string;
}) {
  const id = `field-${name}`;
  if (lockedHint) {
    // Unregistered fields keep their loaded value, so saving leaves it unchanged.
    return (
      <div className="col-span-full flex flex-col gap-1">
        <span className="text-[13px] text-[#46566B]">{label}</span>
        <span className="rounded-2xl bg-[#F4F6F9] px-4 py-3 text-sm text-[#5E6B7E]">{lockedHint}</span>
      </div>
    );
  }
  return (
    <div className="col-span-full flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] text-[#46566B]">
        {label}
      </label>
      <textarea id={id} rows={2} placeholder={placeholder} className={textareaClass} {...form.register(name)} />
    </div>
  );
}

type SectionStatus = { kind: "attention"; errors: number } | { kind: "valid" } | { kind: "neutral" };

interface AccordionState {
  open: boolean;
  onToggle: () => void;
  /** Under the title: what was entered, or what the section is for. */
  summary: string;
  status: SectionStatus;
}

/** A form section: a card when editing, a collapsible accordion item when registering. Its fields stay mounted either way. */
function Section({ title, description, icon: Icon, accordion, children }: { title: string; description?: string; icon: LucideIcon; accordion?: AccordionState; children: ReactNode }) {
  const id = useId();
  const grid = cn("grid gap-x-4 gap-y-3.5", accordion ? "sm:grid-cols-2" : "grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))]", labels);
  const icon = (
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#E4EEFB] text-[#1D5296]">
      <Icon className="size-4" aria-hidden />
    </span>
  );

  if (!accordion) {
    return (
      <fieldset className="glass-card flex min-w-0 flex-col gap-3.5 rounded-[24px] p-5">
        <legend className="sr-only">{title}</legend>
        <div aria-hidden className="flex items-center gap-2.5">
          {icon}
          <span className="flex flex-col">
            <span className="text-[15px] font-semibold">{title}</span>
            {description ? <span className="text-xs text-[#5E6B7E]">{description}</span> : null}
          </span>
        </div>
        {description ? <p className="sr-only">{description}</p> : null}
        <div className={grid}>{children}</div>
      </fieldset>
    );
  }

  const { open, onToggle, summary, status } = accordion;
  return (
    <section className={cn("min-w-0 shrink-0 overflow-hidden rounded-[20px] border bg-white", status.kind === "attention" ? "border-[#E8B4AC]" : open ? "border-[#B9CBE3]" : "border-[#E3E7ED]")}>
      <h3>
        <button
          type="button"
          id={`${id}-header`}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={onToggle}
          className={cn("flex w-full items-center gap-3 px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1D5296]", open ? "bg-[#EEF4FC]" : "hover:bg-[#F7F9FC]")}
        >
          {icon}
          <span className="flex min-w-0 flex-1 flex-col">
            <span id={`${id}-title`} className="text-[15px] font-semibold">
              {title}
            </span>
            <span className="truncate text-xs text-[#5E6B7E]">{summary}</span>
          </span>
          {status.kind === "attention" ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-xs text-[#A1301F]">
              <AlertCircle className="size-4" aria-hidden />
              {status.errors === 1 ? "1 field to fix" : `${status.errors} fields to fix`}
            </span>
          ) : status.kind === "valid" ? (
            <span className="inline-flex shrink-0 items-center text-[#0B6B3F]">
              <CheckCircle2 className="size-4" aria-hidden />
              <span className="sr-only">Complete</span>
            </span>
          ) : null}
          <ChevronDown className={cn("size-4 shrink-0 text-[#5E6B7E] transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} aria-hidden />
        </button>
      </h3>
      <div id={`${id}-panel`} role="region" aria-labelledby={`${id}-title`} hidden={!open} className="border-t border-[#E3E7ED] px-4 py-4">
        {description ? <p className="mb-3 text-xs text-[#5E6B7E]">{description}</p> : null}
        <div className={grid}>{children}</div>
      </div>
    </section>
  );
}

/** Country code plus number, shared with the assessment form. */
function PhoneFormField<T extends FieldValues>({ form, name, label }: { form: UseFormReturn<T, unknown, unknown>; name: Path<T>; label: string }) {
  const id = `field-${name}`;
  const error = form.formState.errors[name]?.message;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] text-[#46566B]">
        {label}
      </label>
      <Controller
        control={form.control}
        name={name}
        render={({ field }) => (
          <PhoneField
            id={id}
            value={typeof field.value === "string" && field.value ? field.value : null}
            onChange={(v) => field.onChange(v ?? "")}
            invalid={!!error}
            describedBy={error ? `${id}-error` : undefined}
            fieldClass={select}
          />
        )}
      />
      {error ? (
        <span id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {String(error)}
        </span>
      ) : null}
    </div>
  );
}

const SubHeading = ({ children }: { children: ReactNode }) => <h4 className="col-span-full text-[13px] font-semibold text-[#0E2A47]">{children}</h4>;

interface PatientFormProps {
  patient: PatientFile | null;
  options: PatientFormOptions;
  /** Set for dentists restricted to their own patients: they file new patients under themselves. */
  selfDentistId: string | null;
  canEditClinical: boolean;
  /** Set inside a dialog: Cancel and a successful save close it instead of navigating. */
  onDone?: () => void;
}

export function PatientForm({ patient, options, selfDentistId, canEditClinical, onDone }: PatientFormProps) {
  const router = useRouter();
  const { form, onSubmit, isPending } = useActionForm({
    schema: formSchema,
    defaultValues: valuesFrom(patient),
    action: (values) => (patient ? updatePatientAction(patient.id, values, canEditClinical) : createPatientAction(values, canEditClinical)),
    // A new patient opens their file; an edit in a dialog just closes it.
    onSuccess: (data) => (patient && onDone ? onDone() : router.push(`/patients/${data.id}`)),
  });
  // Registering uses the accordion; editing keeps every section open.
  const registering = !patient;
  const [openSection, setOpenSection] = useState<SectionKey | null>("basic");
  const [rows, setRows] = useState<RequestedRow[]>([]);
  const values = form.watch();
  const { errors } = form.formState;
  const chosenPrimary = values.primaryDentistId;
  const dentistError = errors.primaryDentistId?.message;
  const primaryId = selfDentistId ?? (chosenPrimary || null);
  const setTreatments = (next: RequestedRow[]) => {
    setRows(next);
    form.setValue("treatments", next.map((r) => ({ serviceId: r.serviceId, dentistId: r.dentistId })), { shouldDirty: true, shouldValidate: true });
  };
  // A newly chosen primary dentist is suggested for the services still waiting for someone they are assigned to.
  const choosePrimary = (id: string) => {
    form.setValue("primaryDentistId", id, { shouldDirty: true });
    if (id) setTreatments(rows.map((r) => (r.dentistId || !eligibleFor(options.dentists, r.serviceId, selfDentistId).some((d) => d.id === id) ? r : { ...r, dentistId: id })));
  };
  const dentistName = new Map(options.dentists.map((d) => [d.id, d.name]));
  const team = [...new Set([primaryId, ...rows.map((r) => r.dentistId)].filter((x): x is string => !!x))].map((id) => ({
    id,
    name: dentistName.get(id) ?? "Dentist",
    primary: id === primaryId,
    services: rows.filter((r) => r.dentistId === id).map((r) => r.name),
  }));
  const unassigned = rows.filter((r) => !r.dentistId).map((r) => r.name);
  const cancelHref = patient ? `/patients/${patient.id}` : "/patients";
  const formRef = useRef<HTMLFormElement>(null);
  const [confirming, setConfirming] = useState(false);
  // Read during render: React Hook Form only tracks isDirty for fields it sees read here.
  const isDirty = form.formState.isDirty;
  const requestClose = () => {
    if (isPending) return;
    if (isDirty) setConfirming(true);
    else onDone?.();
  };
  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  });

  // In a dialog, Escape and the close button ask before throwing away edits.
  useEffect(() => {
    const dialog = formRef.current?.closest("dialog");
    if (!dialog || !onDone) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
      requestCloseRef.current();
    };
    dialog.addEventListener("cancel", onCancel);
    return () => dialog.removeEventListener("cancel", onCancel);
  }, [onDone]);

  const age = ageFrom(values.dob || null);
  const child = age !== null && age <= KID_MAX_AGE;
  const errorCount = (key: SectionKey) => SECTION_FIELDS[key].filter((f) => form.getFieldState(f).error).length;
  const filled = (key: SectionKey) => SECTION_FIELDS[key].some((f) => f !== "marketingOptIn" && (Array.isArray(values[f]) ? (values[f] as unknown[]).length > 0 : !!values[f]));

  // Summaries say what was entered without showing contact numbers, IDs or medical details.
  const summaries: Record<SectionKey, string> = {
    basic: values.fullName?.trim() ? [values.fullName.trim(), age !== null ? `${age} years old` : null].filter(Boolean).join(" · ") : "Name, date of birth and personal details.",
    contact: filled("contact")
      ? [values.phone ? `Mobile ending in ${values.phone.replace(/\D/g, "").slice(-4)}` : null, values.email ? "Email provided" : null, values.preferredChannel ? `Prefers ${CHANNEL_LABELS[values.preferredChannel]}` : null]
          .filter(Boolean)
          .join(" · ") || "Address provided"
      : "Mobile number, email and messaging preferences.",
    coverage: !BILLING_ENABLED
      ? values.emergencyName
        ? child
          ? "Guardian information provided"
          : "Emergency contact provided"
        : "Emergency contact or guardian."
      : filled("coverage")
        ? [values.payerId ? "HMO" : "Self-pay", values.scPwdId ? "Senior / PWD ID provided" : null, values.emergencyName ? (child ? "Guardian information provided" : "Emergency contact provided") : null].filter(Boolean).join(" · ")
        : "Payment coverage, identification and emergency contact.",
    care:
      !primaryId && !rows.length
        ? "No dentist or services assigned"
        : [
            primaryId ? (dentistName.get(primaryId) ?? "Primary dentist assigned") : "No primary dentist",
            rows.length ? `${rows.length} ${rows.length === 1 ? "service" : "services"}` : null,
            team.length ? `${team.length} ${team.length === 1 ? "dentist" : "dentists"}` : null,
            unassigned.length ? `${unassigned.length} awaiting assignment` : null,
          ]
            .filter(Boolean)
            .join(" · "),
    clinical: filled("clinical") ? "Medical information recorded" : "Medical history not yet recorded",
  };

  const accordion = (key: SectionKey): AccordionState | undefined => {
    if (!registering) return undefined;
    const count = errorCount(key);
    // Basic information is complete once its required name is valid, the care team once a primary is set and no service waits for a dentist.
    const complete = key === "basic" ? (values.fullName?.trim().length ?? 0) >= 2 : key === "care" ? !!primaryId && !unassigned.length : filled(key);
    return {
      open: openSection === key,
      onToggle: () => setOpenSection((s) => (s === key ? null : key)),
      summary: summaries[key],
      status: count ? { kind: "attention", errors: count } : complete ? { kind: "valid" } : { kind: "neutral" },
    };
  };

  // After a failed save, open the first section with a problem and put the cursor on it.
  const submit = async (event?: BaseSyntheticEvent) => {
    await onSubmit(event);
    const key = SECTION_ORDER.find((k) => errorCount(k) > 0);
    if (!key) return;
    const field = SECTION_FIELDS[key].find((f) => form.getFieldState(f).error);
    setOpenSection(key);
    requestAnimationFrame(() => {
      const el = document.getElementById(`field-${field}`);
      el?.scrollIntoView({ block: "center" });
      el?.focus();
    });
  };

  const hasErrors = Object.keys(errors).length > 0;
  const status = isPending ? "Saving patient…" : hasErrors ? "Review required fields" : isDirty ? "Unsaved changes" : "No changes made";

  const sections = (
    <>
      <FormRootError form={form} />

      <Section title="Basic information" icon={UserRound} accordion={accordion("basic")}>
        <div className={registering ? "sm:col-span-2" : undefined}>
          <FormTextField form={form} name="fullName" label="Full name" placeholder="First, middle and last name" autoComplete="off" className={input} aria-required />
        </div>
        <FormTextField form={form} name="dob" label="Date of birth" type="date" className={input} />
        <SelectField form={form} name="sex" label="Sex">
          <option value="">Not recorded</option>
          {SEXES.map((s) => (
            <option key={s} value={s}>
              {SEX_LABELS[s]}
            </option>
          ))}
        </SelectField>
        <SelectField form={form} name="civilStatus" label="Civil status">
          <option value="">Not recorded</option>
          {CIVIL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {CIVIL_STATUS_LABELS[s]}
            </option>
          ))}
        </SelectField>
        <FormTextField form={form} name="occupation" label="Occupation or school" autoComplete="off" className={input} />
      </Section>

      {patient ? (
        <Section title="Primary attending dentist" icon={Stethoscope} description="Change it, and who treats each service, from Dental care team on the patient's profile.">
          <p className="text-sm">{patient.primaryDentist?.name ?? "Not assigned"}</p>
        </Section>
      ) : null}

      <Section title="Contact details" icon={Phone} accordion={accordion("contact")}>
        <PhoneFormField form={form} name="phone" label="Mobile" />
        <FormTextField form={form} name="email" label="Email" type="email" placeholder="name@email.com" autoComplete="off" className={input} />
        <SelectField form={form} name="preferredChannel" label="Preferred app for messages">
          <option value="">Not recorded</option>
          {MESSAGE_CHANNELS.map((c) => (
            <option key={c} value={c}>
              {CHANNEL_LABELS[c]}
            </option>
          ))}
        </SelectField>
        <SelectField form={form} name="city" label="City">
          <option value="">Not known</option>
          <optgroup label="Metro Manila">
            {METRO_MANILA_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </optgroup>
          <option value={OUTSIDE_METRO_MANILA}>{OUTSIDE_METRO_MANILA}</option>
        </SelectField>
        <FormTextField form={form} name="address" label="Home address" placeholder="Street, barangay, city" autoComplete="off" className={input} />
        <label className="col-span-full flex items-start gap-2 text-sm text-[#46566B]">
          <input type="checkbox" className="mt-0.5 size-4 accent-[#1D5296]" {...form.register("marketingOptIn")} />
          <span>
            Agrees to receive clinic news and promos on their preferred app
            <span className="block text-xs text-[#5E6B7E]">Needed for broadcasts. Ask the patient first; reminders and replies don&apos;t need it.</span>
          </span>
        </label>
      </Section>

      <Section
        title={!BILLING_ENABLED ? "Emergency contact" : registering ? "Coverage & emergency contact" : "Coverage and emergency contact"}
        icon={ShieldCheck}
        description={registering && BILLING_ENABLED ? undefined : "For kids, add the parent or guardian as the emergency contact."}
        accordion={accordion("coverage")}
      >
        {BILLING_ENABLED ? (
          <>
            {registering ? <SubHeading>Payment coverage</SubHeading> : null}
            <SelectField form={form} name="payerId" label="Coverage">
              <option value="">Self-pay</option>
              {options.hmos.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </SelectField>
            {/* Kept visible while it holds a value, so an entry can't hide behind its own error. */}
            {!registering || values.payerId || values.hmoMemberNo ? <FormTextField form={form} name="hmoMemberNo" label="HMO member no." autoComplete="off" className={input} /> : null}
            <FormTextField form={form} name="scPwdId" label="Senior citizen / PWD ID" autoComplete="off" className={input} />
          </>
        ) : null}
        {registering && BILLING_ENABLED ? (
          <>
            <SubHeading>Emergency contact or guardian</SubHeading>
            <p className="col-span-full -mt-2 text-xs text-[#5E6B7E]">For kids, add the parent or guardian as the emergency contact.</p>
          </>
        ) : null}
        <FormTextField form={form} name="emergencyName" label="Emergency contact or guardian" autoComplete="off" className={input} />
        <FormTextField form={form} name="emergencyRelationship" label="Relationship" placeholder="e.g. Mother" autoComplete="off" className={input} />
        <PhoneFormField form={form} name="emergencyPhone" label="Their mobile" />
      </Section>

      {registering ? (
        <Section title="Dental care team" icon={Stethoscope} accordion={accordion("care")}>
          {selfDentistId ? (
            <p className="col-span-full text-sm text-[#46566B]">You will be this patient&apos;s primary attending dentist.</p>
          ) : (
            <div className="col-span-full flex min-w-0 flex-col gap-1.5">
              <label htmlFor="field-primaryDentistId" className="text-[13px] text-[#46566B]">
                Primary Attending Dentist
              </label>
              <select id="field-primaryDentistId" value={chosenPrimary ?? ""} onChange={(e) => choosePrimary(e.target.value)} className={select} aria-invalid={!!dentistError || undefined}>
                <option value="">Not assigned</option>
                {options.dentists.map((d) => (
                  <option key={d.id} value={d.id}>
                    {dentistLabel(d)}
                  </option>
                ))}
              </select>
              <span className="text-xs text-[#5E6B7E]">Coordinates the patient&apos;s overall care; they don&apos;t have to perform every service.</span>
              {dentistError ? (
                <span role="alert" className="text-sm text-destructive">
                  {String(dentistError)}
                </span>
              ) : null}
            </div>
          )}
          <div id="field-treatments" tabIndex={-1} className="col-span-full flex min-w-0 flex-col gap-1.5 rounded-2xl border border-[#E3E7ED] bg-[#F7F9FC] p-3">
            <RequestedTreatments
              value={rows}
              onChange={setTreatments}
              dentists={options.dentists}
              categories={options.serviceCategories}
              suggestedDentistId={primaryId}
              onlyDentistId={selfDentistId}
              disabled={isPending}
            />
            {errors.treatments?.message ? (
              <span role="alert" className="text-xs text-[#A1301F]">
                {errors.treatments.message}
              </span>
            ) : null}
          </div>
          {team.length || unassigned.length ? (
            <div className="col-span-full flex flex-col gap-2 rounded-2xl bg-[#F4F6F9] px-4 py-3">
              <span className="text-[13px] font-medium">Care team preview</span>
              <ul aria-label="Care team preview" className="flex flex-col gap-1.5 text-sm">
                {team.map((m) => (
                  <li key={m.id}>
                    <span className="font-medium">{m.name}</span>
                    <span className="text-[#5E6B7E]">
                      {" — "}
                      {[m.primary ? "Primary Attending Dentist" : null, m.services.length ? `Treating Dentist (${m.services.join(", ")})` : null].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
                {unassigned.length ? <li className="text-[#7A4300]">Still to assign: {unassigned.join(", ")}</li> : null}
              </ul>
            </div>
          ) : null}
        </Section>
      ) : null}

      {canEditClinical ? (
        <Section
          title={registering ? "Medical & clinical information" : "Clinical"}
          icon={HeartPulse}
          description="Medical information is visible only to authorised clinical staff."
          accordion={accordion("clinical")}
        >
          <TextAreaField form={form} name="allergies" label="Allergies" placeholder="e.g. Penicillin, latex" />
          <TextAreaField
            form={form}
            name="medicalConditions"
            label="Medical conditions"
            placeholder="e.g. Hypertension, diabetes"
            lockedHint={patient?.clinical?.reported?.conditions?.length ? "Recorded in the Patient's Initial Assessment; update it there." : undefined}
          />
          <TextAreaField form={form} name="medications" label="Maintenance medicines" />
          {registering ? <p className="col-span-full text-xs text-[#5E6B7E]">Leave a field empty if it hasn&apos;t been asked yet; an empty field is not recorded as &ldquo;none&rdquo;.</p> : null}
        </Section>
      ) : null}
    </>
  );

  const actions = confirming ? (
    <>
      <span className="mr-auto flex flex-col text-sm">
        <span>Discard unsaved patient information?</span>
        <span className="text-xs text-[#5E6B7E]">The information entered in this form has not been saved.</span>
      </span>
      <button type="button" onClick={() => setConfirming(false)} className={cancelClass}>
        Continue editing
      </button>
      <button type="button" onClick={onDone} className="inline-flex h-11 items-center rounded-full bg-[#B42318] px-5 text-sm text-white">
        Discard changes
      </button>
    </>
  ) : (
    <>
      {registering ? (
        <span role="status" className={cn("mr-auto text-xs", hasErrors && !isPending ? "text-[#A1301F]" : "text-[#5E6B7E]")}>
          {status}
        </span>
      ) : null}
      {onDone ? (
        <button type="button" onClick={requestClose} disabled={isPending} className={cancelClass}>
          Cancel
        </button>
      ) : (
        <Link href={cancelHref} className={cancelClass}>
          Cancel
        </Link>
      )}
      <SubmitButton pending={isPending} pendingLabel="Saving…" className={cn(primaryButtonClass, "h-11 px-6 text-sm")}>
        {patient ? "Save changes" : "Add patient"}
      </SubmitButton>
    </>
  );

  if (!patient) {
    // Drawer layout: only the sections scroll; the actions stay pinned to the bottom.
    return (
      <form ref={formRef} onSubmit={submit} noValidate aria-label="New patient" className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto overscroll-contain p-4 sm:p-5">{sections}</div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-[#E3E7ED] bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">{actions}</div>
      </form>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-label={`Edit ${patient.fullName}`} className="flex flex-col gap-4">
      {sections}
      <div className={cn("sticky z-10 flex flex-wrap items-center justify-end gap-3", onDone ? "-mx-5 -mb-5 bottom-0 border-t border-[#E3E7ED] bg-white px-5 py-3" : "glass-card bottom-4 rounded-[24px] p-3 sm:p-4")}>{actions}</div>
    </form>
  );
}
