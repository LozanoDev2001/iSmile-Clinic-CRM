"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ChevronDown } from "lucide-react";
import { Arrow, buttonClasses } from "@/features/site/components/ui/button-link";
import { cn } from "@/lib/utils";
import { ConsentCheckbox, Field, FormNotConnectedNotice, LineControl, describedBy, lineControlClasses } from "./fields";
import { contactSchema, fieldErrors, type FieldErrors } from "@backend/features/public-site/public-intake.schema";

type Values = { fullName: string; email: string; phone: string; service: string; message: string; consent: boolean };

const EMPTY: Values = { fullName: "", email: "", phone: "", service: "", message: "", consent: false };
const MESSAGE_MAX = 2000;

export function ContactForm({ phone, connected, services }: { phone: string; connected: boolean; services: string[] }) {
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [attempted, setAttempted] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function update<K extends keyof Values>(key: K, value: Values[K]) {
    const next = { ...values, [key]: value };
    setValues(next);
    if (attempted) {
      const result = contactSchema.safeParse(next);
      setErrors(result.success ? {} : fieldErrors(result.error));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    const result = contactSchema.safeParse(values);
    if (!result.success) {
      const found = fieldErrors(result.error);
      setErrors(found);
      const first = Object.keys(values).find((key) => found[key]);
      if (first) document.getElementById(first)?.focus();
      return;
    }
    setErrors({});
    setSubmitted(true);
  }

  function reset() {
    setValues(EMPTY);
    setAttempted(false);
    setSubmitted(false);
  }

  // A thank-you only once the enquiry has really been delivered; until the forms are connected, say plainly that nothing was sent.
  if (submitted) {
    return (
      <div role="status" className="hero-step border-t border-ink pt-6">
        <p className={`site-label ${connected ? "text-success" : "text-danger"}`}>{connected ? "Enquiry received" : "Not sent"}</p>
        <h2 className="mt-5 text-3xl sm:text-4xl">{connected ? "Thank you for reaching out." : "Your enquiry hasn't been sent."}</h2>
        {connected ? (
          <p className="mt-3 leading-relaxed text-ink-soft">Your enquiry has been received. Our team will get in touch with you as soon as possible.</p>
        ) : (
          <FormNotConnectedNotice phone={phone} />
        )}
        <button type="button" onClick={connected ? reset : () => setSubmitted(false)} className={`${buttonClasses("outline")} mt-6`}>
          {connected ? "Send another enquiry" : "Back to your enquiry"}
        </button>
      </div>
    );
  }

  const invalid = (id: keyof Values) => Boolean(errors[id]);
  const props = (id: keyof Values) => ({
    id,
    name: id,
    "aria-invalid": invalid(id),
    "aria-describedby": describedBy(id, errors[id]),
    className: lineControlClasses(invalid(id)),
  });

  return (
    <form noValidate onSubmit={handleSubmit} aria-labelledby="enquiry-title" className="border-t border-ink pt-6">
      <h2 id="enquiry-title" className="site-label text-subtle">
        Send an enquiry
      </h2>
      <p className="mt-4 max-w-lg leading-relaxed text-ink-soft">
        For questions about treatments, visits or your account. To book, please use the{" "}
        <Link href="/book" className="text-ink underline underline-offset-4 hover:text-brand-700">
          appointment form
        </Link>
        .
      </p>
      <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
        <Field id="fullName" label="Full name" required error={errors.fullName} className="sm:col-span-2">
          <LineControl invalid={invalid("fullName")}>
            <input {...props("fullName")} type="text" autoComplete="name" placeholder="e.g. Andrea Santos" value={values.fullName} onChange={(e) => update("fullName", e.target.value)} />
          </LineControl>
        </Field>
        <Field id="email" label="Email address" required error={errors.email}>
          <LineControl invalid={invalid("email")}>
            <input {...props("email")} type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" value={values.email} onChange={(e) => update("email", e.target.value)} />
          </LineControl>
        </Field>
        <Field id="phone" label="Phone number" required error={errors.phone}>
          <LineControl invalid={invalid("phone")}>
            <input {...props("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="e.g. 0917 123 4567" value={values.phone} onChange={(e) => update("phone", e.target.value)} />
          </LineControl>
        </Field>
        {services.length > 0 && (
          <Field id="service" label="Service of interest" error={errors.service} className="sm:col-span-2">
            <LineControl invalid={invalid("service")}>
              <select {...props("service")} value={values.service} onChange={(e) => update("service", e.target.value)} className={cn(props("service").className, "cursor-pointer pr-8 pl-3")}>
                <option value="">Not sure yet</option>
                {services.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 right-0 size-4 -translate-y-1/2 text-subtle transition-transform duration-200 peer-focus:rotate-180" />
            </LineControl>
          </Field>
        )}
        <Field id="message" label="Message" required error={errors.message} className="sm:col-span-2">
          <LineControl invalid={invalid("message")}>
            <textarea {...props("message")} rows={4} maxLength={MESSAGE_MAX} placeholder="How can we help?" value={values.message} onChange={(e) => update("message", e.target.value)} className={cn(props("message").className, "resize-y")} />
          </LineControl>
        </Field>
      </div>
      <p className="mt-6 text-sm text-subtle">Please don&apos;t include detailed medical information in this form.</p>
      <div className="mt-6">
        <ConsentCheckbox checked={values.consent} onChange={(v) => update("consent", v)} error={errors.consent}>
          I agree that the clinic may use these details to reply to me, as described in the{" "}
          <Link href="/privacy" className="text-ink underline underline-offset-4 hover:text-brand-700">
            Privacy Policy
          </Link>
          .
        </ConsentCheckbox>
      </div>
      <button type="submit" className={cn(buttonClasses("primary", "lg"), "mt-10 w-full sm:w-auto")}>
        Send enquiry
        <Arrow />
      </button>
    </form>
  );
}
