import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { reveal } from "@/features/site/lib/reveal";

/** The page grid: one container width and gutter for every section. */
export const CONTAINER = "mx-auto w-full max-w-[86rem] px-5 sm:px-8 lg:px-12";

const TONES = { paper: "bg-canvas", white: "bg-white", ink: "bg-brand-900 text-white" } as const;
export type Tone = keyof typeof TONES;

export function Section({ id, tone = "paper", className, children, labelledBy }: { id?: string; tone?: Tone; className?: string; children: ReactNode; labelledBy?: string }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn(TONES[tone], "py-20 sm:py-28", className)}>
      <div className={CONTAINER}>{children}</div>
    </section>
  );
}

/** Section opener: a full-width rule, a numbered label and the heading on the 12-column grid. */
export function SectionHeading({ id, index, label, title, intro, aside, tone = "paper" }: {
  id: string;
  index?: string;
  label: string;
  title: ReactNode;
  intro?: ReactNode;
  aside?: ReactNode;
  tone?: Tone;
}) {
  const dark = tone === "ink";
  return (
    <header className={cn("grid gap-6 border-t pt-6 lg:grid-cols-12 lg:gap-8", dark ? "border-white/25" : "border-ink")}>
      <p {...reveal("fade")} className={cn("site-label lg:col-span-3", dark ? "text-white/60" : "text-subtle")}>
        {index && <span className={cn("mr-3", dark ? "text-clay" : "text-clay-ink")}>{index}</span>}
        {label}
      </p>
      <div {...reveal()} className="lg:col-span-7">
        <h2 id={id} className="text-[2rem] leading-[1.1] sm:text-[2.6rem] lg:text-[3rem]">
          {title}
        </h2>
        {intro && <p className={cn("mt-6 max-w-xl text-lg leading-relaxed", dark ? "text-white/70" : "text-ink-soft")}>{intro}</p>}
      </div>
      {aside && <div {...reveal("fade")} className="lg:col-span-2 lg:flex lg:items-end lg:justify-end">{aside}</div>}
    </header>
  );
}
