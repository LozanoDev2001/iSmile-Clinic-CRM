"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { answerText, type Section } from "@/features/patients/assessment-format";
import { PhoneField } from "@/features/patients/components/phone-field";
import { fieldId, firstErrorKey, type Errors, type Values as Answers } from "@/features/patients/components/assessment-questions";
import { Arrow, buttonClasses } from "@/features/site/components/ui/button-link";
import { ImageSlot } from "@/features/site/components/ui/image-slot";
import type { ClinicPhoto } from "@/features/site/content/photos";
import { cn } from "@/lib/utils";
import { emptyAssessment } from "@backend/features/assessments/assessment.schema";
import { clinicToday } from "@backend/config/clinic";
import { longDate } from "./date-picker";
import { ASSESSMENT_STEPS, ReviewBlock, STEP_HEADING, SectionQuestions, stepErrors, type AssessmentStep } from "./assessment-steps";
import { Choices, ConsentCheckbox, Field, FormNotConnectedNotice, describedBy, outlineControl } from "./fields";
import { PATIENT_TYPES, PATIENT_TYPE_LABELS, fieldErrors, intakeSchema, isMinor, type FieldErrors } from "@backend/features/public-site/public-intake.schema";

type Intake = { fullName: string; dob: string; phone: string; email: string; patientType: string; guardianName: string; guardianRelationship: string; guardianPhone: string };
type StepId = "about" | AssessmentStep["id"] | "review";
type Status = "editing" | "not-sent" | "sent";

const [EMERGENCY, ...QUESTION_STEPS] = ASSESSMENT_STEPS;
const STEPS: { id: StepId; title: string; intro: string; sections: Section[] }[] = [
  { id: "about", title: "About you", intro: "Your details, and who we should contact in an emergency.", sections: EMERGENCY.sections },
  ...QUESTION_STEPS,
  { id: "review", title: "Review and consent", intro: "Check your answers, then submit them to the clinic.", sections: [] },
];

const INTAKE_LABELS: [keyof Intake, string][] = [
  ["fullName", "Full legal name"],
  ["dob", "Date of birth"],
  ["phone", "Phone number"],
  ["email", "Email address"],
  ["patientType", "Patient type"],
];
const GUARDIAN_LABELS: [keyof Intake, string][] = [
  ["guardianName", "Parent or guardian"],
  ["guardianRelationship", "Relationship"],
  ["guardianPhone", "Guardian's phone"],
];

interface Props {
  photo: ClinicPhoto;
  phone: string;
  connected: boolean;
}

export function AssessmentForm({ photo, phone, connected }: Props) {
  const [stepIndex, setStepIndex] = useState(0);
  const [reachedReview, setReachedReview] = useState(false);
  const [intake, setIntake] = useState<Intake>({ fullName: "", dob: "", phone: "", email: "", patientType: "", guardianName: "", guardianRelationship: "", guardianPhone: "" });
  const [answers, setAnswers] = useState<Answers>(() => ({ ...emptyAssessment() }));
  const [intakeErrors, setIntakeErrors] = useState<FieldErrors>({});
  const [answerErrors, setAnswerErrors] = useState<Errors>({});
  const [consent, setConsent] = useState({ patient: false, guardian: false, attempted: false });
  const [status, setStatus] = useState<Status>("editing");
  const [dirty, setDirty] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const step = STEPS[stepIndex];
  const minor = isMinor(intake.dob, clinicToday());

  // Warn before a reload or closed tab drops answers; nothing is kept in the browser.
  useEffect(() => {
    if (!dirty || status !== "editing") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, status]);

  function goTo(index: number) {
    setStepIndex(index);
    if (index === STEPS.length - 1) setReachedReview(true);
    mainRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    // Wait for the new step to render before moving focus to its heading.
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
  }

  function setIntakeField(key: keyof Intake, value: string) {
    setDirty(true);
    setIntake((cur) => ({ ...cur, [key]: value }));
    setIntakeErrors((cur) => (cur[key] ? { ...cur, [key]: undefined } : cur));
  }

  function answer(key: string, value: unknown) {
    setDirty(true);
    setAnswers((cur) => ({ ...cur, [key]: value }));
    setAnswerErrors((cur) => (cur[key] ? { ...cur, [key]: "" } : cur));
  }

  function validateStep(): boolean {
    const found = stepErrors(step, answers);
    setAnswerErrors(found);
    let firstId = Object.keys(found).length ? fieldId(firstErrorKey(found, "adult")) : null;
    if (step.id === "about") {
      const parsed = intakeSchema(clinicToday()).safeParse(intake);
      const errors = parsed.success ? {} : fieldErrors(parsed.error);
      setIntakeErrors(errors);
      const firstIntake = (Object.keys(intake) as (keyof Intake)[]).find((k) => errors[k]);
      if (firstIntake) firstId = firstIntake;
    }
    if (!firstId) return true;
    const el = document.getElementById(firstId);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.focus({ preventScroll: true });
    return false;
  }

  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step.id !== "review") {
      if (validateStep()) goTo(reachedReview ? STEPS.length - 1 : stepIndex + 1);
      return;
    }
    setConsent((c) => ({ ...c, attempted: true }));
    if (!consent.patient || (minor && !consent.guardian)) {
      document.getElementById(consent.patient ? "guardianConsent" : "consent")?.focus();
      return;
    }
    // Answers are only ever shown as submitted once the CRM has stored them.
    setStatus(connected ? "sent" : "not-sent");
    mainRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const intakeProps = (id: keyof Intake) => ({
    id,
    name: id,
    "aria-invalid": Boolean(intakeErrors[id]),
    "aria-describedby": describedBy(id, intakeErrors[id]),
    className: outlineControl,
  });

  const intakeValue = (key: keyof Intake) => {
    const v = intake[key];
    if (!v) return null;
    if (key === "dob") return longDate(v);
    if (key === "patientType") return PATIENT_TYPE_LABELS[v as keyof typeof PATIENT_TYPE_LABELS];
    return v;
  };

  let content: ReactNode;
  if (status !== "editing") {
    content =
      status === "sent" ? (
        <div role="status">
          <p className="site-label text-success">Assessment received</p>
          <h2 className={cn(STEP_HEADING, "mt-5")}>Thank you, {intake.fullName.split(" ")[0]}.</h2>
          <p className="mt-4 max-w-xl text-ink-soft">Your dentist will review your answers before your visit and go through them with you.</p>
        </div>
      ) : (
        <div role="status">
          <p className="site-label text-danger">Not sent</p>
          <h2 className={cn(STEP_HEADING, "mt-5")}>Your assessment hasn&apos;t been sent.</h2>
          <FormNotConnectedNotice phone={phone} />
          <button type="button" onClick={() => setStatus("editing")} className={cn(buttonClasses("outline"), "mt-8")}>
            Back to your answers
          </button>
        </div>
      );
  } else {
    content = (
      <form noValidate onSubmit={next} aria-labelledby="step-title">
        <div key={step.id} className="step-in">
          <h2 id="step-title" ref={headingRef} tabIndex={-1} className={STEP_HEADING}>
            {step.title}
          </h2>
          <p className="mt-3 max-w-xl text-ink-soft">{step.intro}</p>
          {step.id !== "review" && (
            <p className="mt-2 text-sm text-subtle">
              <span className="text-danger" aria-hidden="true">
                *
              </span>{" "}
              Required
            </p>
          )}

          <div className="mt-10 flex flex-col gap-12">
            {step.id === "about" && (
              <fieldset className="min-w-0 border-t border-ink pt-6">
                <legend className="float-left w-full text-lg font-semibold">Your details</legend>
                <div className="clear-both grid gap-x-8 gap-y-6 pt-6 md:grid-cols-2">
                  <Field id="fullName" label="Full legal name" required error={intakeErrors.fullName} className="md:col-span-2">
                    <input {...intakeProps("fullName")} type="text" autoComplete="name" value={intake.fullName} onChange={(e) => setIntakeField("fullName", e.target.value)} />
                  </Field>
                  <Field id="dob" label="Date of birth" required error={intakeErrors.dob}>
                    <input {...intakeProps("dob")} type="date" autoComplete="bday" max={clinicToday()} value={intake.dob} onChange={(e) => setIntakeField("dob", e.target.value)} />
                  </Field>
                  <Field id="phone" label="Phone number" required error={intakeErrors.phone}>
                    <PhoneField id="phone" value={intake.phone || null} onChange={(v) => setIntakeField("phone", v ?? "")} invalid={Boolean(intakeErrors.phone)} describedBy={describedBy("phone", intakeErrors.phone)} fieldClass={outlineControl} />
                  </Field>
                  <Field id="email" label="Email address" error={intakeErrors.email}>
                    <input {...intakeProps("email")} type="email" inputMode="email" autoComplete="email" value={intake.email} onChange={(e) => setIntakeField("email", e.target.value)} />
                  </Field>
                  <div className="md:col-span-2">
                    <Choices
                      name="patientType"
                      legend="Patient type"
                      required
                      options={PATIENT_TYPES.map((t) => ({ id: t, label: PATIENT_TYPE_LABELS[t] }))}
                      value={intake.patientType}
                      onChange={(v) => setIntakeField("patientType", v)}
                      error={intakeErrors.patientType}
                    />
                  </div>
                </div>
              </fieldset>
            )}

            {step.id === "about" && minor && (
              <fieldset className="min-w-0 border-t border-ink pt-6">
                <legend className="float-left w-full text-lg font-semibold">Parent or guardian</legend>
                <p className="clear-both pt-3 text-sm text-subtle">The patient is under 18, so we also need a parent or legal guardian.</p>
                <div className="grid gap-x-8 gap-y-6 pt-6 md:grid-cols-2">
                  <Field id="guardianName" label="Full name" required error={intakeErrors.guardianName}>
                    <input {...intakeProps("guardianName")} type="text" value={intake.guardianName} onChange={(e) => setIntakeField("guardianName", e.target.value)} />
                  </Field>
                  <Field id="guardianRelationship" label="Relationship to the patient" required error={intakeErrors.guardianRelationship}>
                    <input {...intakeProps("guardianRelationship")} type="text" placeholder="e.g. Mother" value={intake.guardianRelationship} onChange={(e) => setIntakeField("guardianRelationship", e.target.value)} />
                  </Field>
                  <Field id="guardianPhone" label="Phone number" required error={intakeErrors.guardianPhone}>
                    <PhoneField id="guardianPhone" value={intake.guardianPhone || null} onChange={(v) => setIntakeField("guardianPhone", v ?? "")} invalid={Boolean(intakeErrors.guardianPhone)} describedBy={describedBy("guardianPhone", intakeErrors.guardianPhone)} fieldClass={outlineControl} />
                  </Field>
                </div>
              </fieldset>
            )}

            {step.sections.map((s) => (
              <SectionQuestions key={s.id} section={s} answers={answers} errors={answerErrors} set={answer} />
            ))}

            {step.id === "review" && (
              <>
                <ReviewBlock title="About you" onEdit={() => goTo(0)} rows={[...INTAKE_LABELS, ...(minor ? GUARDIAN_LABELS : [])].map(([k, label]) => [label, intakeValue(k)])} />
                {STEPS.slice(0, -1).flatMap((st, i) =>
                  st.sections.map((s) => <ReviewBlock key={s.id} title={s.title} onEdit={() => goTo(i)} rows={s.groups.flatMap((g) => g.questions).map((q) => [q.label, answerText(q, answers)])} />),
                )}
                <section aria-labelledby="consent-title" className="border-t border-ink pt-6">
                  <h3 id="consent-title" className="text-lg font-semibold">
                    Your privacy
                  </h3>
                  <p className="mt-3 max-w-2xl text-[0.9375rem] leading-relaxed text-ink-soft">
                    Your answers go to the clinic&apos;s dental team to prepare for and provide your care. They are health information, so only authorised clinic staff can see them, and they
                    are never used for marketing. Read how we handle your information in our{" "}
                    <Link href="/privacy" className="text-ink underline underline-offset-4 hover:text-brand-700">
                      Privacy Policy
                    </Link>
                    .
                  </p>
                  <div className="mt-6 flex flex-col gap-4">
                    <ConsentCheckbox checked={consent.patient} onChange={(v) => setConsent((c) => ({ ...c, patient: v }))} error={consent.attempted && !consent.patient ? "Please confirm so we can use your answers for your care." : undefined}>
                      I confirm these answers are accurate to the best of my knowledge, and I agree that the clinic may use them for my dental care.
                    </ConsentCheckbox>
                    {minor && (
                      <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-ink-soft">
                        <input
                          id="guardianConsent"
                          type="checkbox"
                          checked={consent.guardian}
                          onChange={(e) => setConsent((c) => ({ ...c, guardian: e.target.checked }))}
                          aria-invalid={consent.attempted && !consent.guardian}
                          aria-describedby={consent.attempted && !consent.guardian ? "guardianConsent-error" : undefined}
                          className="mt-0.5 size-5 shrink-0 cursor-pointer accent-ink"
                        />
                        <span>I am the patient&apos;s parent or legal guardian, and I consent to sharing this information on their behalf.</span>
                      </label>
                    )}
                    {minor && consent.attempted && !consent.guardian && (
                      <p id="guardianConsent-error" className="-mt-2 text-sm font-medium text-danger">
                        A parent or guardian needs to confirm for patients under 18.
                      </p>
                    )}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>

        <div className="mt-12 flex flex-col-reverse gap-3 border-t border-line pt-8 sm:flex-row sm:justify-between">
          {stepIndex > 0 ? (
            <button type="button" onClick={() => goTo(stepIndex - 1)} className={buttonClasses("outline")}>
              Back
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className={cn(buttonClasses("primary"), "w-full sm:w-auto")}>
            {step.id === "review" ? "Submit assessment" : reachedReview ? "Save and return to review" : "Continue"}
            <Arrow />
          </button>
        </div>
      </form>
    );
  }

  const progress = status === "editing" ? stepIndex + 1 : STEPS.length;

  return (
    <div className="grid gap-y-10 lg:grid-cols-[minmax(0,32fr)_minmax(0,68fr)] lg:gap-x-[clamp(3rem,6vw,6rem)]">
      <aside aria-label="About this assessment">
        <p className="hero-step site-label text-clay-ink [--reveal-from:none]">New patients</p>
        <h1 className="mt-5 text-[clamp(2.25rem,1.6rem+2.4vw,3.25rem)] leading-[1.04] font-semibold">
          <span className="hero-step block [--step:100ms]">Your initial</span>
          <span className="hero-step block [--step:200ms]">assessment.</span>
        </h1>
        <p className="hero-step mt-5 text-ink-soft [--step:300ms]">About ten minutes. Your dentist reads it before your first visit, so your time together goes to your care.</p>

        <ol className="hero-step mt-10 border-t border-ink max-lg:hidden [--step:400ms]">
          {STEPS.map((s, i) => {
            const done = i < stepIndex || status !== "editing";
            const current = i === stepIndex && status === "editing";
            return (
              <li key={s.id} aria-current={current ? "step" : undefined} className={cn("flex items-center gap-4 border-b border-line py-3.5 text-[0.9375rem]", current ? "font-semibold text-ink" : done ? "text-ink-soft" : "text-subtle")}>
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-full border text-xs tabular-nums", current ? "border-brand-800 bg-brand-800 text-white" : done ? "border-brand-700 text-brand-700" : "border-ink/20")}>
                  {done ? <Check className="size-3.5" aria-label="Completed" /> : i + 1}
                </span>
                {s.title}
              </li>
            );
          })}
        </ol>

        <ImageSlot src={photo.src} alt={photo.alt} label="Clinic" ratio="aspect-[4/3]" className="mt-10 max-lg:hidden" frameClassName="photo-reveal" reveal={false} sizes="(min-width: 1024px) 30vw, 100vw" />

        <p className="hero-step mt-8 text-sm leading-relaxed text-subtle max-lg:hidden [--step:500ms]">Your answers are kept private and seen only by the clinic team caring for you. Nothing is saved on this device.</p>
      </aside>

      <div ref={mainRef} className="min-w-0 scroll-mt-28">
        <div className="mb-10" aria-live="polite">
          <p className="text-sm text-subtle">
            {status === "editing" ? (
              <>
                Step {stepIndex + 1} of {STEPS.length}
                <span className="lg:hidden"> · {step.title}</span>
              </>
            ) : (
              "All steps complete"
            )}
          </p>
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Assessment progress" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={progress}>
            <div className="h-full rounded-full bg-brand-800 transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${(progress / STEPS.length) * 100}%` }} />
          </div>
        </div>
        {content}
      </div>
    </div>
  );
}
