import { reveal } from "@/features/site/lib/reveal";
import { Section, SectionHeading, type Tone } from "@/features/site/components/ui/section";

const STEPS = [
  { title: "Consultation", body: "Tell us what brings you in. We take your history and listen to your concerns and goals." },
  { title: "Assessment", body: "A thorough examination, with X-rays or imaging only when they are needed for a diagnosis." },
  { title: "Planning", body: "We explain what we found, your options and the expected number of visits, so you can decide with confidence." },
  { title: "Treatment", body: "Care at a pace that suits you, with every step explained before it begins." },
  { title: "Follow-up", body: "Aftercare guidance for your treatment, and a reminder when your next visit is due." },
];

/** The five-step visit as a horizontal timeline on one rule. */
export function PatientJourney({ index, tone = "paper" }: { index?: string; tone?: Tone }) {
  return (
    <Section tone={tone} labelledBy="journey-title">
      <SectionHeading id="journey-title" index={index} label="Your visit" title="Five steps, always in the same order" tone={tone} />
      <ol className="mt-16 grid gap-y-10 sm:grid-cols-2 lg:grid-cols-5 lg:gap-x-8">
        {STEPS.map((step, i) => (
          <li key={step.title} {...reveal()} className="relative border-t border-line pt-6 lg:pr-4">
            <span className="absolute -top-[5px] left-0 size-[9px] rounded-full bg-clay" aria-hidden="true" />
            <p className="font-editorial text-xl text-clay-ink tabular-nums">{String(i + 1).padStart(2, "0")}</p>
            <h3 className="mt-3 text-lg">
              <span className="sr-only">Step {i + 1}: </span>
              {step.title}
            </h3>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-soft">{step.body}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}
