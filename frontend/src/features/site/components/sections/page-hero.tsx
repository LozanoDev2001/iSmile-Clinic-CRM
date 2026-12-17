import type { ReactNode } from "react";
import { Breadcrumbs } from "@/features/site/components/ui/breadcrumbs";
import { cn } from "@/lib/utils";
import { revealIntro } from "@/features/site/lib/reveal";
import { CONTAINER } from "@/features/site/components/ui/section";

/** Inner-page opener: breadcrumbs and a large flush-left title on the grid. */
// media: shown beside the title on large screens, below it on small ones.
export function PageHero({ title, intro, breadcrumbs, media, children }: {
  title: ReactNode;
  intro?: ReactNode;
  breadcrumbs?: { name: string; path: string }[];
  media?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="border-b border-line bg-canvas">
      <div className={`${CONTAINER} pt-10 pb-16 lg:pt-12 lg:pb-24`}>
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
        <div {...revealIntro} className="mt-14 grid gap-6 lg:mt-20 lg:grid-cols-12 lg:gap-8">
          <div className={media ? "lg:col-span-5" : "lg:col-span-9"}>
            <h1 className={cn("max-w-4xl text-[2.4rem] leading-[1.05] sm:text-5xl", media ? "lg:text-[3.5rem]" : "lg:text-[4.25rem]")}>{title}</h1>
            {intro && <p className="mt-8 max-w-2xl text-lg leading-relaxed text-ink-soft sm:text-xl">{intro}</p>}
            {children}
          </div>
          {media && <div className="mt-6 lg:col-span-7 lg:mt-0 lg:self-center">{media}</div>}
        </div>
      </div>
    </section>
  );
}
