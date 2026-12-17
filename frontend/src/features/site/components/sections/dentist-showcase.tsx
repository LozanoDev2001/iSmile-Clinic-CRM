"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { PublicDentist } from "@backend/features/public-site/public-site.types";
import { reveal } from "@/features/site/lib/reveal";
import { DotIndicator } from "@/features/site/components/ui/dot-indicator";
import { NoPhoto, dentistRole } from "./dentist-card";

// The selected dentist's share of the row against 1 for each of the others.
const ACTIVE_GROW = 1.2;
const MAX_AREAS = 3;
const CYCLE_MS = 3000;
const EASE = "duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none";

/** All dentists in one row; the selected one widens and reveals its details, moving on every CYCLE_MS (or via the dots or keyboard focus). */
export function DentistShowcase({ dentists }: { dentists: PublicDentist[] }) {
  const [active, setActive] = useState(0);
  const count = dentists.length;

  // Restarts on every change, so picking a dentist gives it a full turn.
  useEffect(() => {
    if (count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => setActive((i) => (i + 1) % count), CYCLE_MS);
    return () => window.clearTimeout(timer);
  }, [active, count]);
  return (
    <div className="mt-14">
      <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 items-start overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:mx-0 lg:gap-5 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
        {dentists.map((d, i) => {
          const on = i === active;
          const areas = d.treatmentAreas.slice(0, MAX_AREAS).join(" · ");
          return (
            <li
              key={d.id}
              {...reveal()}
              style={{ flexGrow: on ? ACTIVE_GROW : 1 }}
              className={`w-[78%] shrink-0 snap-start transition-[flex-grow] sm:w-[46%] lg:w-auto lg:min-w-0 lg:shrink lg:basis-0 ${EASE}`}
            >
              <Link
                href={`/our-dentists/${d.slug}`}
                onFocus={() => setActive(i)}
                aria-current={on ? "true" : undefined}
                className={`group block transition-transform ${on ? "lg:-translate-y-2" : ""} ${EASE}`}
              >
                <div className="relative aspect-square overflow-hidden rounded-2xl bg-brand-50">
                  {d.photo ? (
                    <Image
                      src={d.photo}
                      alt={`Portrait of ${d.name}`}
                      fill
                      sizes="(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 78vw"
                      className={`object-cover transition-transform ${on ? "lg:scale-105" : ""} ${EASE}`}
                    />
                  ) : (
                    <NoPhoto name={d.name} />
                  )}
                </div>
                <div className="pt-5">
                  <p className="site-label text-clay-ink">{dentistRole(d)}</p>
                  <h3 className={`mt-2 truncate font-editorial text-[1.5rem] leading-tight transition-colors sm:text-[1.75rem] lg:text-[1.4rem] xl:text-[1.75rem] ${on ? "" : "lg:text-ink-soft"} ${EASE}`}>
                    {d.name}
                  </h3>
                  {/* Always in the layout, so revealing it never moves anything below. */}
                  <div className={`transition-[opacity,translate] ${on ? "" : "lg:pointer-events-none lg:translate-y-2 lg:opacity-0"} ${EASE}`}>
                    <p className="mt-2 line-clamp-1 min-h-[1.25rem] text-sm text-subtle">{areas}</p>
                    <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-700">
                      View profile
                      <span className="relative flex items-center">
                        <span className={`h-px bg-current transition-[width] ${on ? "w-6" : "w-3"} group-hover:w-8 ${EASE}`} />
                        <ArrowRight className="-ml-2 size-4" aria-hidden />
                      </span>
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {count > 1 && <DotIndicator labels={dentists.map((d) => `Show ${d.name}`)} current={active} onSelect={setActive} className="mt-10 hidden lg:flex" />}
    </div>
  );
}
