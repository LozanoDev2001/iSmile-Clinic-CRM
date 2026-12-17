import Link from "next/link";
import { reveal } from "@/features/site/lib/reveal";
import type { PublicService } from "@backend/features/public-site/public-site.types";

/** One treatment as a row in an index list: name, short description and typical length. */
export function ServiceRow({ service }: { service: PublicService }) {
  return (
    <Link href={`/services/${service.slug}`} {...reveal()} className="group grid grid-cols-[1fr_auto] items-baseline gap-6 border-t border-line py-5 transition-colors hover:border-ink">
      <span>
        <span className="block text-lg font-medium group-hover:text-brand-700">{service.name}</span>
        {service.description && <span className="mt-1 line-clamp-2 block text-[0.95rem] text-subtle">{service.description}</span>}
      </span>
      <span className="flex items-baseline gap-4 text-sm text-subtle">
        {service.durationMinutes ? <span className="hidden tabular-nums sm:inline">~{service.durationMinutes} min</span> : null}
        <span aria-hidden="true" className="text-ink transition-transform duration-200 group-hover:translate-x-1">
          →
        </span>
      </span>
    </Link>
  );
}
