"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { sectionsFor } from "@/features/patients/assessment-format";
import { checkAssessment, fieldId, firstErrorKey, type Errors, type Values as Answers } from "@/features/patients/components/assessment-questions";
import { PhoneField } from "@/features/patients/components/phone-field";
import { Arrow, buttonClasses } from "@/features/site/components/ui/button-link";
import { callAction } from "@/lib/call-action";
import { cn } from "@/lib/utils";
import { METRO_MANILA_CITIES, OUTSIDE_METRO_MANILA } from "@backend/features/leads/lead.schema";
import { requestAppointmentAction, verifyReturningPatientAction } from "@backend/features/public-site/public-intake.controller";
import { addDays, clinicToday } from "@backend/config/clinic";
import { emptyAssessment, type AssessmentForm } from "@backend/features/assessments/assessment.schema";
import { SectionQuestions } from "./assessment-steps";
import { DatePicker, longDate } from "./date-picker";
import { Choices, ConsentCheckbox, Field, LEGEND, describedBy, outlineArea, outlineControl } from "./fields";
import { AGE_GROUPS, AGE_GROUP_LABELS, BOOKING_WINDOW_DAYS, CHILD_AGE_GROUP, CONSULTATION_ONLY, NO_PREFERENCE, PATIENT_TYPES, PATIENT_TYPE_CHOICES, isNewPatient, TIME_WINDOWS, bookingSchema, fieldErrors, returningPatientSchema, type BookingRequestInput, type FieldErrors } from "@backend/features/public-site/public-intake.schema";

export interface BookingOption {
  slug: string;
  name: string;
}

interface Props {
  serviceGroups: { label: string; services: (BookingOption & { dentistSlugs: string[] })[] }[];
  dentists: BookingOption[];
  /** Clinic date when the page was rendered; sets the first day the calendar offers. */
  today: string;
  closedDays: string[];
  clinic: { phone: string; address: string; directions: string };
}

type Values = Omit<BookingRequestInput, "website" | "assessment" | "healthConsent">;

type Status = "editing" | "sent";
// New patients answer the Initial Assessment as step 2, after their details; returning patients first find their record.
type Stage = "type" | "verify" | "details" | "assessment";
const STEPS: { id: "details" | "assessment"; title: string }[] = [
  { id: "details", title: "Your details" },
  { id: "assessment", title: "Patient initial assessment" },
];

const CONCERNS_MAX = 1000;
export function BookingForm({ serviceGroups, dentists, today, closedDays, clinic }: Props) {
  const params = useSearchParams();
  const services = useMemo(() => serviceGroups.flatMap((g) => g.services), [serviceGroups]);
  // The clinic date is read when validating, so a cached page never accepts past dates.
  const validate = (v: Values) => bookingSchema({ today: clinicToday(), closedDays }).safeParse(v);
  const validateLookup = (v: Values) => returningPatientSchema.safeParse({ fullName: v.fullName, lookup: v.lookup });

  const [values, setValues] = useState<Values>(() => {
    const service = params.get("service") ?? "";
    const dentist = params.get("dentist") ?? "";
    return {
      fullName: "",
      phone: "",
      email: "",
      city: "",
      patientType: "",
      ageGroup: "",
      service: services.some((s) => s.slug === service) ? service : "",
      dentist: dentists.some((d) => d.slug === dentist) ? dentist : NO_PREFERENCE,
      date: "",
      timeWindow: "",
      concerns: "",
      consent: false,
      lookup: "",
    };
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [status, setStatus] = useState<Status>("editing");
  // The patient says which type they are before seeing the rest of the form.
  const [stage, setStage] = useState<Stage>("type");
  const [answers, setAnswers] = useState<Answers>(() => ({ ...emptyAssessment() }));
  const [answerErrors, setAnswerErrors] = useState<Errors>({});
  const [healthConsent, setHealthConsent] = useState({ patient: false, guardian: false, attempted: false });
  const [dirty, setDirty] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [submitError, setSubmitError] = useState("");
  // Hidden from people; automated form fillers tend to complete it.
  const [website, setWebsite] = useState("");
  const [pending, startTransition] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);

  const selectedService = services.find((s) => s.slug === values.service);
  // Only dentists who perform the chosen treatment, unless none are assigned to it in the CRM.
  const dentistChoices = selectedService?.dentistSlugs.length ? dentists.filter((d) => selectedService.dentistSlugs.includes(d.slug)) : dentists;
  const serviceName = values.service === CONSULTATION_ONLY ? "General consultation" : selectedService?.name;
  const newPatient = isNewPatient(values.patientType);
  const minor = values.ageGroup === CHILD_AGE_GROUP;
  // Children up to 18 answer the child form; everyone else the adult form.
  const form: AssessmentForm = minor ? "child" : "adult";

  // Warn before a reload or closed tab drops the health answers; nothing is kept in the browser.
  useEffect(() => {
    if (!dirty || status !== "editing") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, status]);

  function update<K extends keyof Values>(key: K, value: Values[K]) {
    const next = { ...values, [key]: value };
    if (key === "service") {
      const chosen = services.find((s) => s.slug === value);
      if (chosen?.dentistSlugs.length && next.dentist && !chosen.dentistSlugs.includes(next.dentist)) next.dentist = NO_PREFERENCE;
    }
    setValues(next);
    // Each form asks different questions, so answers start over when the age group changes.
    if (key === "ageGroup" && value !== values.ageGroup) {
      setAnswers({ ...emptyAssessment() });
      setAnswerErrors({});
    }
    // After the first submit, errors update as the patient corrects each field.
    if (attempted) {
      const result = stage === "verify" ? validateLookup(next) : validate(next);
      setErrors(result.success ? {} : fieldErrors(result.error));
    }
  }

  function showStatus(next: Status) {
    setStatus(next);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function answer(key: string, value: unknown) {
    setDirty(true);
    setAnswers((cur) => ({ ...cur, [key]: value }));
    setAnswerErrors((cur) => (cur[key] ? { ...cur, [key]: "" } : cur));
  }

  /** Errors found by the server stay visible on the step the patient is sent back to. */
  function goToStage(next: Stage, keepErrors = false) {
    setStage(next);
    if (!keepErrors) {
      setErrors({});
      setAnswerErrors({});
      setAttempted(false);
    }
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    // Wait for the new screen to render before moving focus to its heading.
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
  }

  function chooseType(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    const result = validate(values);
    const found = result.success ? {} : fieldErrors(result.error);
    const typeErrors = Object.fromEntries(Object.entries(found).filter(([k]) => k === "patientType" || k === "ageGroup"));
    setErrors(typeErrors);
    const first = ["patientType", "ageGroup"].find((k) => typeErrors[k]);
    if (first) return document.getElementById(first)?.focus();
    goToStage(isNewPatient(values.patientType) ? "details" : "verify");
  }

  const healthConsentMissing = newPatient && (!healthConsent.patient || (minor && !healthConsent.guardian));

  /** Moves focus to the first field with an error, in the order the form shows them. */
  function focusFirstError(found: FieldErrors, foundAnswers: Errors) {
    const first = Object.keys(values).find((key) => found[key] && key !== "consent");
    let field = first ? document.getElementById(first) : null;
    if (!field && Object.keys(foundAnswers).length) field = document.getElementById(fieldId(firstErrorKey(foundAnswers, form)));
    if (!field && newPatient && (!healthConsent.patient || (minor && !healthConsent.guardian))) field = document.getElementById(healthConsent.patient ? "guardianConsent" : "healthConsent");
    if (!field && found.consent) field = document.getElementById("consent");
    field?.scrollIntoView({ block: "center", behavior: "smooth" });
    // The calendar is a group of day buttons, so focus its active day.
    (field?.querySelector<HTMLElement>('[tabindex="0"]') ?? field)?.focus({ preventScroll: true });
  }

  function submitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    const result = validate(values);
    const found = result.success ? {} : fieldErrors(result.error);
    setErrors(found);
    if (Object.keys(found).length) return focusFirstError(found, {});
    if (newPatient) return goToStage("assessment");
    send();
  }

  /** Checks both steps, since the patient can open step 2 before finishing step 1, and returns to step 1 when it has gaps. */
  function submitAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    setHealthConsent((c) => ({ ...c, attempted: true }));
    const result = validate(values);
    const found = result.success ? {} : fieldErrors(result.error);
    const foundAnswers = Object.fromEntries(Object.entries(checkAssessment(answers, "complete", form)).filter(([, m]) => m));
    setErrors(found);
    setAnswerErrors(foundAnswers);
    if (Object.keys(found).length) {
      goToStage("details", true);
      requestAnimationFrame(() => focusFirstError(found, {}));
      return;
    }
    if (Object.keys(foundAnswers).length || healthConsentMissing) return focusFirstError({}, foundAnswers);
    send();
  }

  function findRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    setSubmitError("");
    const result = validateLookup(values);
    const found = result.success ? {} : fieldErrors(result.error);
    setErrors(found);
    const first = ["fullName", "lookup"].find((k) => found[k]);
    if (first) return document.getElementById(first)?.focus();
    startTransition(async () => {
      const checked = await callAction(() => verifyReturningPatientAction({ fullName: values.fullName, lookup: values.lookup ?? "" }), { sessionRequired: false });
      if (checked.success) return goToStage("details");
      setErrors(Object.fromEntries(Object.entries(checked.error.fields ?? {}).map(([k, m]) => [k, m[0]])));
      setSubmitError(checked.error.message);
      document.getElementById("lookup")?.focus();
    });
  }

  function send() {
    setSubmitError("");
    const assessment = newPatient ? { assessment: answers, healthConsent: !healthConsentMissing } : {};
    startTransition(async () => {
      const sent = await callAction(() => requestAppointmentAction({ ...values, ...assessment, website }), { sessionRequired: false });
      if (sent.success) return showStatus("sent");
      const fields = Object.entries(sent.error.fields ?? {}).map(([k, m]) => [k, m[0]] as const);
      const bookingFields = Object.fromEntries(fields.filter(([k]) => k in values));
      const answerFields = Object.fromEntries(fields.filter(([k]) => !(k in values)));
      setErrors(bookingFields);
      setAnswerErrors(answerFields);
      setSubmitError(sent.error.message);
      // A returning patient whose record no longer matches goes back to the lookup.
      if (!newPatient && (bookingFields.fullName || bookingFields.lookup)) {
        goToStage("verify", true);
        requestAnimationFrame(() => document.getElementById("lookup")?.focus());
        return;
      }
      // Details are on step 1, so a problem there sends the patient back to it.
      if (stage === "assessment" && Object.keys(bookingFields).length) {
        goToStage("details", true);
        requestAnimationFrame(() => focusFirstError(bookingFields, {}));
        return;
      }
      focusFirstError(bookingFields, answerFields);
    });
  }

  const summary = [
    ["Patient", values.fullName],
    ["Treatment", serviceName],
    ["Preferred date", values.date && longDate(values.date)],
    ["Preferred time", values.timeWindow],
    ["Dentist", dentists.find((d) => d.slug === values.dentist)?.name ?? "No preference"],
  ];

  if (status === "sent") {
    return (
      <div ref={topRef} role="status" className="hero-step scroll-mt-28 [--reveal-from:none]">
        <p className="site-label text-success">Request received · not yet confirmed</p>
        <h2 className="mt-5 text-[clamp(1.75rem,1.4rem+1.5vw,2.5rem)] leading-tight font-semibold text-balance">Thank you. We look forward to seeing you.</h2>
        <p className="mt-4 max-w-xl text-ink-soft">
          Your visit is booked only once we confirm it.{" "}
          {newPatient ? (
            <>
              Our team will contact you on <strong className="font-semibold text-ink">{values.phone}</strong> to agree the exact time.
            </>
          ) : (
            "Our team will contact you on the details in your patient record to agree the exact time."
          )}
        </p>
        <dl className="mt-8 border-t border-ink">
          {summary.map(([term, detail]) => (
            <div key={term} className="grid gap-1 border-b border-line py-4 sm:grid-cols-[10rem_1fr]">
              <dt className="text-sm text-subtle">{term}</dt>
              <dd>{detail}</dd>
            </div>
          ))}
        </dl>
        {newPatient && <p className="mt-6 max-w-xl text-ink-soft">Your initial assessment was sent with your request. Your dentist will read it before your visit and go through it with you.</p>}
        <div className="mt-8 flex flex-wrap gap-3">
          {clinic.directions && (
            <a href={clinic.directions} target="_blank" rel="noopener noreferrer" className={buttonClasses("outline")}>
              Get directions<span className="sr-only"> (opens Google Maps in a new tab)</span>
            </a>
          )}
        </div>
        {clinic.phone && <p className="mt-6 text-sm text-subtle">Questions before your visit? Call {clinic.phone}.</p>}
      </div>
    );
  }

  const errorCount = stage === "assessment" ? Object.values(answerErrors).filter(Boolean).length : Object.keys(errors).length;
  const props = (id: keyof Values, hint?: boolean) => ({
    id,
    name: id,
    "aria-invalid": Boolean(errors[id]),
    "aria-describedby": describedBy(id, errors[id], hint ? "hint" : undefined),
    className: outlineControl,
  });

  const typeLabel = values.patientType === "existing" && stage !== "verify" ? `${PATIENT_TYPE_CHOICES.existing.title} · ${values.fullName}` : values.patientType ? `${PATIENT_TYPE_CHOICES[values.patientType as keyof typeof PATIENT_TYPE_CHOICES].title}${values.ageGroup ? ` · ${AGE_GROUP_LABELS[values.ageGroup as keyof typeof AGE_GROUP_LABELS]}` : ""}` : "";

  if (stage === "type") {
    return (
      <div ref={topRef} className="scroll-mt-28">
        <h2 id="booking-title" ref={headingRef} tabIndex={-1} className="text-[clamp(1.75rem,1.4rem+1.5vw,2.5rem)] leading-tight font-semibold focus:outline-none">
          Book a visit.
        </h2>
        <p className="mt-3 max-w-xl text-ink-soft">First, tell us which kind of patient you are, so we can prepare the right care for you.</p>

        <form noValidate aria-labelledby="booking-title" onSubmit={chooseType} className="mt-10">
          <fieldset aria-describedby={errors.patientType ? "patientType-error" : undefined} className="border-t border-ink pt-6">
            <legend className="float-left w-full site-label text-subtle">Type of patient</legend>
            <div className="clear-both grid gap-3 pt-6 sm:grid-cols-3">
              {PATIENT_TYPES.map((t, i) => {
                const on = values.patientType === t;
                return (
                  <label
                    key={t}
                    className={cn(
                      "flex cursor-pointer flex-col rounded-soft border bg-white p-5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-700 sm:min-h-40",
                      on ? "border-brand-700 bg-brand-50" : "border-ink/60 hover:border-ink",
                    )}
                  >
                    <input id={i === 0 ? "patientType" : undefined} type="radio" name="patientType" value={t} checked={on} onChange={() => update("patientType", t)} className="sr-only" />
                    <span className="flex items-start justify-between gap-3">
                      <span className="text-xs text-clay-ink tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                      <span aria-hidden="true" className={cn("grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-brand-800 bg-brand-800" : "border-ink/60 bg-white")}>
                        {on && <span className="size-2 rounded-full bg-white" />}
                      </span>
                    </span>
                    <span className="mt-4 block sm:mt-auto sm:pt-6">
                      <span className="block text-lg leading-snug font-semibold text-ink">{PATIENT_TYPE_CHOICES[t].title}</span>
                      <span className="mt-1 block text-sm text-subtle">{PATIENT_TYPE_CHOICES[t].description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {errors.patientType && (
              <p id="patientType-error" className="mt-2 text-sm font-medium text-danger">
                {errors.patientType}
              </p>
            )}
          </fieldset>

          {isNewPatient(values.patientType) && (
            <div className="step-in mt-8">
              <Choices name="ageGroup" legend="Patient's age" required options={AGE_GROUPS.map((a) => ({ id: a, label: AGE_GROUP_LABELS[a] }))} value={values.ageGroup} onChange={(v) => update("ageGroup", v)} error={errors.ageGroup} />
            </div>
          )}
          {values.patientType === "existing" && <p className="step-in mt-6 text-sm text-subtle">Welcome back. Next, we find your patient record.</p>}

          <button type="submit" className={cn(buttonClasses("primary"), "mt-10 w-full sm:w-auto")}>
            Next
            <Arrow />
          </button>
        </form>
      </div>
    );
  }

  const sendError = submitError && (
    <p role="alert" className="mt-8 border-l-2 border-danger pl-4 text-sm font-medium text-danger">
      We couldn&apos;t send your request. {submitError}
      {clinic.phone && ` You can also call us on ${clinic.phone}.`}
    </p>
  );

  if (stage === "verify") {
    return (
      <div ref={topRef} className="scroll-mt-28">
        <h2 id="booking-title" ref={headingRef} tabIndex={-1} className="text-[clamp(1.75rem,1.4rem+1.5vw,2.5rem)] leading-tight font-semibold focus:outline-none">
          Welcome back.
        </h2>
        <p className="mt-3 max-w-xl text-ink-soft">Enter your name and the email address or phone number you gave the clinic, so we can find your patient record.</p>

        <form noValidate aria-labelledby="booking-title" aria-busy={pending} onSubmit={findRecord} className="step-in mt-10">
          <fieldset className="border-t border-ink pt-6">
            <legend className="float-left w-full site-label text-subtle">Find your record</legend>
            <div className="clear-both grid gap-x-6 gap-y-6 pt-6 sm:grid-cols-2">
              <Field id="fullName" label="Full name" required error={errors.fullName}>
                <input {...props("fullName")} type="text" autoComplete="name" placeholder="e.g. Andrea Santos" value={values.fullName} onChange={(e) => update("fullName", e.target.value)} />
              </Field>
              <Field id="lookup" label="Email or phone number" required error={errors.lookup}>
                <input {...props("lookup")} type="text" autoComplete="email" placeholder="name@example.com or 0917 123 4567" value={values.lookup} onChange={(e) => update("lookup", e.target.value)} />
              </Field>
            </div>
          </fieldset>
          {submitError && !errors.lookup && (
            <p role="alert" className="mt-8 border-l-2 border-danger pl-4 text-sm font-medium text-danger">
              {submitError}
            </p>
          )}
          <div className="mt-10 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
            <button type="button" onClick={() => goToStage("type")} className={buttonClasses("outline")}>
              Back
            </button>
            <button type="submit" disabled={pending} className={cn(buttonClasses("primary"), "w-full disabled:cursor-wait disabled:opacity-70 sm:w-auto")}>
              {pending ? "Finding your record…" : "Find my record"}
              {!pending && <Arrow />}
            </button>
          </div>
          {clinic.phone && <p className="mt-4 text-sm text-subtle">Can&apos;t find it? Call us on {clinic.phone}.</p>}
        </form>
      </div>
    );
  }

  return (
    <div ref={topRef} className="scroll-mt-28">
      <h2 id="booking-title" ref={headingRef} tabIndex={-1} className="text-[clamp(1.75rem,1.4rem+1.5vw,2.5rem)] leading-tight font-semibold focus:outline-none">
        Book a visit.
      </h2>
      <p className="mt-3 max-w-xl text-ink-soft">Choose your preferred appointment details and our team will help arrange your visit.</p>
      <p className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[0.9375rem]">
        <span className="text-subtle">Patient type:</span>
        <span className="font-semibold">{typeLabel}</span>
        <button type="button" onClick={() => goToStage("type")} className="min-h-11 text-sm font-medium text-brand-700 underline underline-offset-4 hover:text-brand-900">
          Change<span className="sr-only"> patient type</span>
        </button>
      </p>
      {newPatient && (
        <nav aria-label="Booking steps" className="mt-8">
          <ol className="grid grid-cols-2 gap-3">
            {STEPS.map((st, i) => {
              const current = stage === st.id;
              const needsAttention = st.id === "details" ? Object.keys(errors).length > 0 : Object.values(answerErrors).some(Boolean);
              return (
                <li key={st.id}>
                  <button
                    type="button"
                    onClick={() => !current && goToStage(st.id, true)}
                    aria-current={current ? "step" : undefined}
                    className="group flex w-full min-h-11 flex-col gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-700"
                  >
                    <span className={cn("h-1 w-full rounded-full transition-colors duration-300 motion-reduce:transition-none", current ? "bg-brand-800" : "bg-line group-hover:bg-brand-200")} />
                    <span className="text-sm">
                      <span className="text-subtle">Step {i + 1} · </span>
                      <span className={cn(current ? "font-semibold text-ink" : "text-ink-soft underline-offset-4 group-hover:underline")}>{st.title}</span>
                      {needsAttention && <span className="text-danger"> · needs attention</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <form key={stage} noValidate aria-labelledby="booking-title" aria-busy={pending} onSubmit={stage === "assessment" ? submitAssessment : submitDetails} className="step-in relative mt-10">
        {errorCount > 0 && (
          <p role="alert" className="mb-8 border-l-2 border-danger pl-4 text-sm font-medium text-danger">
            Please check the {errorCount === 1 ? "highlighted field" : `${errorCount} highlighted fields`} below.
          </p>
        )}

        {stage === "assessment" ? (
          <>
          <div>
            <p className="max-w-xl text-ink-soft">Your dentist reads this before your first visit, so your time together goes to your care. Answer as best you can.</p>
            <div className="mt-8 flex flex-col gap-12">
              {sectionsFor(form).map((s) => (
                <SectionQuestions key={s.id} section={s} answers={answers} errors={answerErrors} set={answer} />
              ))}
              <section aria-labelledby="health-consent-title" className="border-t border-ink pt-6">
                <h4 id="health-consent-title" className="text-lg font-semibold">
                  Your privacy
                </h4>
                <p className="mt-3 max-w-2xl text-[0.9375rem] leading-relaxed text-ink-soft">
                  Your answers are health information: only authorised clinic staff can see them, and they are never used for marketing.
                </p>
                <div className="mt-6 flex flex-col gap-4">
                  <ConsentCheckbox
                    id="healthConsent"
                    checked={healthConsent.patient}
                    onChange={(v) => setHealthConsent((c) => ({ ...c, patient: v }))}
                    error={healthConsent.attempted && !healthConsent.patient ? "Please confirm so we can use your answers for your care." : undefined}
                  >
                    I confirm these answers are accurate to the best of my knowledge, and I agree that the clinic may keep and use them for my dental care.
                  </ConsentCheckbox>
                  {minor && (
                    <ConsentCheckbox
                      id="guardianConsent"
                      checked={healthConsent.guardian}
                      onChange={(v) => setHealthConsent((c) => ({ ...c, guardian: v }))}
                      error={healthConsent.attempted && !healthConsent.guardian ? "A parent or guardian needs to confirm for patients under 18." : undefined}
                    >
                      I am the patient&apos;s parent or legal guardian, and I consent to sharing this information on their behalf.
                    </ConsentCheckbox>
                  )}
                </div>
              </section>
            </div>
          </div>
            {sendError}
            <div className="mt-12 flex flex-col-reverse gap-3 border-t border-line pt-8 sm:flex-row sm:justify-between">
              <button type="button" onClick={() => goToStage("details", true)} className={buttonClasses("outline")}>
                Back
              </button>
              <button type="submit" disabled={pending} className={cn(buttonClasses("primary"), "w-full disabled:cursor-wait disabled:opacity-70 sm:w-auto")}>
                {pending ? "Sending your request…" : "Request appointment"}
                {!pending && <Arrow />}
              </button>
            </div>
            <p className="mt-4 text-sm text-subtle">This is a request, not a confirmed booking. We will contact you to confirm a time.</p>
          </>
        ) : (
          <>
        {newPatient && (
        <fieldset className="mb-12 border-t border-ink pt-6">
          <legend className="float-left w-full site-label text-subtle">Your details</legend>
          <div className="clear-both grid gap-x-6 gap-y-6 pt-6 sm:grid-cols-2">
            <Field id="fullName" label="Full name" required error={errors.fullName} className="sm:col-span-2">
              <input {...props("fullName")} type="text" autoComplete="name" placeholder="e.g. Andrea Santos" value={values.fullName} onChange={(e) => update("fullName", e.target.value)} />
            </Field>
            <Field id="phone" label="Phone number" required error={errors.phone}>
              <PhoneField id="phone" value={values.phone || null} onChange={(v) => update("phone", v ?? "")} invalid={Boolean(errors.phone)} describedBy={describedBy("phone", errors.phone)} fieldClass={outlineControl} />
            </Field>
            <Field id="email" label="Email address" required error={errors.email}>
              <input {...props("email")} type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" value={values.email} onChange={(e) => update("email", e.target.value)} />
            </Field>
            <Field id="city" label="City" error={errors.city} className="sm:col-span-2">
              <select {...props("city")} autoComplete="address-level2" value={values.city} onChange={(e) => update("city", e.target.value)}>
                <option value="">Choose your city</option>
                <optgroup label="Metro Manila">
                  {METRO_MANILA_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </optgroup>
                <option value={OUTSIDE_METRO_MANILA}>{OUTSIDE_METRO_MANILA}</option>
              </select>
            </Field>
          </div>
        </fieldset>
        )}

        <fieldset className="border-t border-ink pt-6">
          <legend className="float-left w-full site-label text-subtle">Your visit</legend>
          <div className="clear-both grid gap-x-6 gap-y-6 pt-6 sm:grid-cols-2">
            <Field id="service" label="Preferred dental service" required error={errors.service}>
              <select {...props("service")} value={values.service} onChange={(e) => update("service", e.target.value)}>
                <option value="" disabled>
                  Choose a service
                </option>
                <option value={CONSULTATION_ONLY}>Not sure yet: general consultation</option>
                {serviceGroups.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.services.map((s) => (
                      <option key={s.slug} value={s.slug}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field id="dentist" label="Preferred dentist" error={errors.dentist}>
              <select {...props("dentist")} value={values.dentist} onChange={(e) => update("dentist", e.target.value)}>
                <option value={NO_PREFERENCE}>No preference</option>
                {dentistChoices.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>

            <div className="sm:col-span-2">
              <p id="date-label" className={LEGEND}>
                Preferred date
                <span className="text-danger" aria-hidden="true">
                  {" "}
                  *
                </span>
              </p>
              <DatePicker
                id="date"
                value={values.date}
                onChange={(d) => update("date", d)}
                min={today}
                max={addDays(today, BOOKING_WINDOW_DAYS)}
                closedDays={closedDays}
                labelledBy="date-label"
                describedBy={errors.date ? "date-error" : "date-hint"}
                invalid={Boolean(errors.date)}
              />
              {errors.date ? (
                <p id="date-error" className="mt-1.5 text-sm font-medium text-danger">
                  {errors.date}
                </p>
              ) : (
                <p id="date-hint" className="mt-2 text-sm text-subtle" aria-live="polite">
                  {values.date ? `Your preference: ${longDate(values.date)}.` : closedDays.length ? `The clinic is closed on ${closedDays.join(", ")}.` : "Choose a day within the next six months."}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <Choices name="timeWindow" legend="Preferred time" required options={TIME_WINDOWS.map((t) => ({ id: t, label: t }))} value={values.timeWindow} onChange={(v) => update("timeWindow", v)} error={errors.timeWindow} />
              <p className="mt-2 text-sm text-subtle">Philippine time. This is your preference; our team confirms the exact time with you.</p>
            </div>

            <Field id="concerns" label="Additional enquiry" error={errors.concerns} className="sm:col-span-2">
              <textarea
                {...props("concerns")}
                rows={4}
                maxLength={CONCERNS_MAX}
                placeholder="e.g. pain, sensitivity, or anything that makes you anxious about visits"
                value={values.concerns}
                onChange={(e) => update("concerns", e.target.value)}
                className={cn(outlineArea, "resize-y")}
              />
            </Field>
          </div>
        </fieldset>

        <div className="mt-10 border-t border-line pt-8">
          <ConsentCheckbox checked={values.consent} onChange={(v) => update("consent", v)} error={errors.consent}>
            I agree that the clinic may use these details to contact me about my appointment, as described in the{" "}
            <Link href="/privacy" className="text-ink underline underline-offset-4 hover:text-brand-700">
              Privacy Policy
            </Link>
            .
          </ConsentCheckbox>
          <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label>
              Leave this field empty
              <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          {sendError}
          <button type="submit" disabled={pending} className={cn(buttonClasses("primary"), "mt-8 w-full disabled:cursor-wait disabled:opacity-70 sm:w-auto")}>
            {pending ? "Sending your request…" : newPatient ? "Next: initial assessment" : "Request appointment"}
            {!pending && <Arrow />}
          </button>
          <p className="mt-4 text-sm text-subtle">{newPatient ? "Nothing is sent yet. Next, a few questions about your health." : "This is a request, not a confirmed booking. We will contact you to confirm a time."}</p>
        </div>
          </>
        )}
      </form>
    </div>
  );
}
