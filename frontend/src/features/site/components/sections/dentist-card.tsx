import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PublicDentist } from "@backend/features/public-site/public-site.types";
import { reveal } from "@/features/site/lib/reveal";

const MAX_AREA_CHIPS = 3;

/** The plain default profile picture shown when a dentist has no photo. */
export function NoPhoto({ name }: { name: string }) {
  return (
    <svg role="img" aria-label={`No photo yet for ${name}`} viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" className="absolute inset-0 size-full bg-neutral-200 fill-neutral-400">
      <circle cx="50" cy="40" r="17" />
      <path d="M16 100c0-22 15-36 34-36s34 14 34 36z" />
    </svg>
  );
}

export function DentistPortrait({ dentist, sizes }: { dentist: PublicDentist; sizes: string }) {
  return (
    <div className="relative aspect-square overflow-hidden rounded-2xl bg-brand-50">
      {dentist.photo ? (
        <Image src={dentist.photo} alt={`Portrait of ${dentist.name}`} fill sizes={sizes} className="object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
      ) : (
        <NoPhoto name={dentist.name} />
      )}
    </div>
  );
}

export const dentistRole = (d: PublicDentist) => [d.position, d.specialty].filter(Boolean).join(" · ") || d.designation || "Dentist";

export function DentistCard({ dentist }: { dentist: PublicDentist }) {
  const areas = dentist.treatmentAreas.slice(0, MAX_AREA_CHIPS);
  const more = dentist.treatmentAreas.length - areas.length;
  return (
    <article {...reveal()} className="group relative flex flex-col rounded-3xl border border-line bg-white p-3 transition duration-300 hover:-translate-y-1 hover:border-brand-200 hover:shadow-[0_24px_50px_-30px_rgba(30,35,110,0.45)]">
      <DentistPortrait dentist={dentist} sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" />
      <div className="flex flex-1 flex-col px-3 pt-5 pb-3">
        <p className="self-start rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold tracking-wide text-brand-700">{dentistRole(dentist)}</p>
        <h3 className="mt-3 text-xl leading-tight font-bold text-ink">
          <Link href={`/our-dentists/${dentist.slug}`} className="after:absolute after:inset-0 group-hover:text-brand-700">
            {dentist.name}
          </Link>
        </h3>
        {dentist.credentials && <p className="mt-1 text-sm text-subtle">{dentist.credentials}</p>}
        {areas.length > 0 && (
          <ul aria-label="Treatment areas" className="mt-3 flex flex-wrap gap-1.5">
            {areas.map((a) => (
              <li key={a} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-subtle">
                {a}
              </li>
            ))}
            {more > 0 && <li className="rounded-full px-1 py-0.5 text-xs text-subtle">+{more} more</li>}
          </ul>
        )}
        <span className="mt-auto flex items-center gap-1.5 pt-5 text-sm font-semibold text-brand-700" aria-hidden="true">
          View profile
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </article>
  );
}
