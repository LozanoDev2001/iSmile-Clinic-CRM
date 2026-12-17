import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Restrained outlined control for the booking and assessment forms.
export const outlineControl =
  "h-12 w-full min-w-0 rounded-soft border border-ink/60 bg-white px-4 text-base text-ink transition-[border-color,box-shadow] placeholder:text-subtle/70 hover:border-ink focus-visible:border-brand-700 focus-visible:ring-3 focus-visible:ring-brand-700/15 focus-visible:outline-none disabled:opacity-50 aria-invalid:border-danger";

export const outlineArea =
  "w-full rounded-soft border border-ink/60 bg-white px-4 py-3 text-base text-ink transition-[border-color,box-shadow] placeholder:text-subtle/70 hover:border-ink focus-visible:border-brand-700 focus-visible:ring-3 focus-visible:ring-brand-700/15 focus-visible:outline-none aria-invalid:border-danger";

// A selectable option (radio, checkbox or time slot) at a 44px touch target.
export const choiceClasses = (on: boolean) =>
  cn(
    "inline-flex min-h-11 items-center gap-2.5 rounded-soft border px-3.5 py-2 text-left text-[0.9375rem] transition-colors",
    on ? "border-brand-700 bg-brand-50 text-ink" : "border-ink/60 bg-white text-ink-soft hover:border-ink",
  );

export const LEGEND = "mb-3 block text-sm font-semibold text-ink";

/** One set of radio options styled as selectable boxes. */
export function Choices({ name, legend, options, value, onChange, error, required }: { name: string; legend: string; options: readonly { id: string; label: string }[]; value: string; onChange: (v: string) => void; error?: string; required?: boolean }) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend id={`${name}-legend`} className={LEGEND}>
        {legend}
        {required && (
          <span className="text-danger" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o, i) => (
          <label key={o.id} className={cn(choiceClasses(value === o.id), "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-700")}>
            <input id={i === 0 ? name : undefined} type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
      {error && (
        <p id={`${name}-error`} className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

// Underline-style control for lighter forms; pair with LineControl, whose brand line is the focus indicator.
export const lineControlClasses = (invalid: boolean) =>
  cn(
    "peer block w-full appearance-none rounded-none border-0 border-b bg-transparent px-0 py-3 text-base text-ink transition-colors placeholder:text-subtle/70 focus-visible:outline-none",
    invalid ? "border-danger" : "border-ink/30 hover:border-ink/60",
  );

// Wraps one underline control; the line grows from the left while the control has focus.
export function LineControl({ invalid, children }: { invalid: boolean; children: ReactNode }) {
  return (
    <span className="relative block">
      {children}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 transition-transform duration-300 ease-out peer-focus:scale-x-100",
          invalid ? "bg-danger" : "bg-brand-700",
        )}
      />
    </span>
  );
}

// Label, hint and error wiring for one control; the control gets aria-describedby from `describedBy`.
export function Field({ id, label, required, hint, error, className, children }: {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-ink">
        {label}
        {required ? (
          <span className="text-danger" aria-hidden="true">
            {" "}
            *
          </span>
        ) : (
          <span className="font-normal text-subtle"> (optional)</span>
        )}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-subtle">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export const describedBy = (id: string, error?: string, hint?: string) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

export function ConsentCheckbox({ id = "consent", checked, onChange, error, children }: { id?: string; checked: boolean; onChange: (checked: boolean) => void; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-ink-soft">
        <input
          id={id}
          name={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5 size-5 shrink-0 cursor-pointer accent-ink"
        />
        <span>{children}</span>
      </label>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function FormNotConnectedNotice({ phone }: { phone: string }) {
  return (
    <p className="mt-8 border-l-2 border-clay pl-4 text-sm leading-relaxed text-clay-ink">
      Online requests are not connected yet, so this request has not been sent. {phone ? `Please call ${phone} to arrange your visit.` : "Please contact the clinic by phone to arrange your visit."}
    </p>
  );
}
