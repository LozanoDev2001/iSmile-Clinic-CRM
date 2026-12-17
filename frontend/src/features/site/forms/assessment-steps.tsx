import { questionKeys, sectionsFor, type Section } from "@/features/patients/assessment-format";
import { QuestionField, checkAssessment, type Errors, type QuestionTheme, type Values as Answers } from "@/features/patients/components/assessment-questions";
import { cn } from "@/lib/utils";
import { choiceClasses, outlineArea, outlineControl } from "./fields";

const SITE_THEME: QuestionTheme = {
  control: outlineControl,
  area: cn(outlineArea, "min-h-24"),
  chip: choiceClasses,
  box: (on) => cn("grid size-4 shrink-0 place-items-center rounded-[3px] border text-[10px]", on ? "border-brand-800 bg-brand-800 text-white" : "border-ink/60 bg-white"),
  label: "text-sm leading-snug font-semibold text-ink",
  detailLabel: "text-sm text-ink-soft",
  detailRail: "border-l-2 border-brand-200 pl-4",
  error: "text-sm font-medium text-danger",
  checkbox: "flex items-center gap-2 text-sm text-ink-soft [&_input]:size-4 [&_input]:accent-brand-800",
  yesNo: "buttons",
};

export interface AssessmentStep {
  id: "emergency" | "medical" | "dental";
  title: string;
  intro: string;
  sections: Section[];
}

const sectionsOf = (...ids: string[]) => sectionsFor("adult").filter((s) => ids.includes(s.id));

/** The CRM's Initial Assessment questions, split into the steps a patient fills in on the website. */
export const ASSESSMENT_STEPS: AssessmentStep[] = [
  { id: "emergency", title: "Emergency contact", intro: "Who we should contact if something happens during your visit.", sections: sectionsOf("emergency") },
  { id: "medical", title: "Medical history", intro: "Your general health helps your dentist plan safe care. Answer as best you can.", sections: sectionsOf("medical") },
  { id: "dental", title: "Dental history and habits", intro: "Your past dental care and everyday habits.", sections: sectionsOf("dental", "hygiene", "comments") },
];

export const STEP_HEADING = "text-[clamp(1.5rem,1.25rem+1vw,2rem)] leading-tight font-semibold focus:outline-none";

const stepKeys = (step: { sections: Section[] }) => new Set(step.sections.flatMap((s) => s.groups.flatMap((g) => g.questions.flatMap(questionKeys))));

export function stepErrors(step: { sections: Section[] }, answers: Answers): Errors {
  const keys = stepKeys(step);
  return Object.fromEntries(Object.entries(checkAssessment(answers, "complete", "adult")).filter(([k, m]) => m && keys.has(k)));
}

export function SectionQuestions({ section, answers, errors, set }: { section: Section; answers: Answers; errors: Errors; set: (k: string, v: unknown) => void }) {
  return (
    <fieldset className="min-w-0 border-t border-ink pt-6">
      <legend className="float-left w-full text-lg font-semibold">{section.title}</legend>
      <div className="clear-both flex flex-col gap-8 pt-6">
        {section.groups.map((g, i) => (
          <div key={g.title ?? i} className="flex flex-col gap-5">
            {g.title && <h4 className="site-label text-subtle">{g.title}</h4>}
            {/* Notes written for clinic staff stay in the CRM. */}
            {g.note && section.id !== "comments" && <p className="text-sm text-subtle">{g.note}</p>}
            <div className="grid gap-x-8 gap-y-7 md:grid-cols-2">
              {g.questions.map((q) => (
                <QuestionField key={q.key} q={q} values={answers} errors={errors} set={set} theme={SITE_THEME} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

export function ReviewBlock({ title, onEdit, rows }: { title: string; onEdit: () => void; rows: [string, string | null][] }) {
  return (
    <section className="border-t border-ink pt-5">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-lg font-semibold">{title}</h3>
        <button type="button" onClick={onEdit} className="min-h-11 text-sm font-medium text-brand-700 underline underline-offset-4 hover:text-brand-900">
          Edit<span className="sr-only"> {title}</span>
        </button>
      </div>
      <dl className="mt-3">
        {rows.map(([term, detail]) => (
          <div key={term} className="grid gap-1 border-b border-line py-3 text-[0.9375rem] sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6">
            <dt className="text-subtle">{term}</dt>
            <dd className={cn("break-words", !detail && "text-subtle/70")}>{detail ?? "Not answered"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
