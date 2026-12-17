import { ButtonLink } from "@/features/site/components/ui/button-link";
import { reveal } from "@/features/site/lib/reveal";
import { CONTAINER } from "@/features/site/components/ui/section";
import { groupHours, hasOpeningHours, telHref } from "@/features/site/lib/format";
import type { PublicClinic } from "@backend/features/public-site/public-site.types";

/** Last section before the footer: a large serif invitation on the left, the practical details on the right. */
export function ClosingCta({ clinic, title = "Your next visit starts with a conversation.", body = "Send a request online in about two minutes. We will contact you to agree a time that suits you." }: {
  clinic: PublicClinic;
  title?: string;
  body?: string;
}) {
  return (
    <section aria-labelledby="closing-title" className="border-b border-white/15 bg-brand-900 text-white">
      <div className={`${CONTAINER} grid gap-12 py-20 sm:py-28 lg:grid-cols-12 lg:gap-8`}>
        <h2 id="closing-title" {...reveal()} className="text-[2.25rem] leading-[1.05] sm:text-5xl lg:col-span-7 lg:text-[3.75rem]">
          {title}
        </h2>
        <div {...reveal("fade")} className="lg:col-span-4 lg:col-start-9 lg:self-end">
          <p className="text-lg leading-relaxed text-white/70">{body}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
            <ButtonLink href="/book" variant="light" size="lg">
              Book a visit
            </ButtonLink>
            {clinic.phone && (
              <a href={telHref(clinic.phone)} className="inline-flex h-14 items-center justify-center rounded-soft border border-white/50 px-8 font-medium hover:border-white hover:bg-white hover:text-ink">
                {clinic.phone}
              </a>
            )}
          </div>
          {hasOpeningHours(clinic.hours) && (
            <dl className="mt-10 space-y-1 border-t border-white/20 pt-5 text-sm text-white/65">
              {groupHours(clinic.hours).map((g) => (
                <div key={g.days} className="flex justify-between gap-4">
                  <dt>{g.days}</dt>
                  <dd>{g.time}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </section>
  );
}
