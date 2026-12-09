import Link from "next/link";
import { CalendarDays, Clock3 } from "lucide-react";
import { avatarTone, initials } from "../format";

export interface VisitHeroProps {
  /** "In the chair now", "Up next · in 25 min", "Next appointment". */
  kicker: string;
  name: string;
  service: string | null;
  about: string;
  when: string;
  minutes: number;
  href: string;
  cta: string;
  recordHref?: string;
}

/** The patient card on the right rail: who, what, when, and one way into the visit. */
export function VisitHero({ kicker, name, service, about, when, minutes, href, cta, recordHref }: VisitHeroProps) {
  return (
    <>
      <span className="text-[13px] font-medium text-[#46566B]">{kicker}</span>
      <div className="flex items-center gap-3.5">
        <span className="grid size-12 shrink-0 place-items-center rounded-full text-base font-medium text-[#0E2A47]" style={{ background: avatarTone(name) }} aria-hidden>
          {initials(name)}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-xl leading-tight font-semibold">{name}</span>
          {service ? <span className="truncate text-[13px] text-[#46566B]">{service}</span> : null}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 rounded-xl bg-[#F4F6FA] px-3.5 py-2.5 text-[13px] text-[#0E2A47]">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="size-4 text-[#1D5296]" aria-hidden />
          {when}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock3 className="size-4 text-[#1D5296]" aria-hidden />
          {minutes} minutes
        </span>
      </div>
      {about ? <p className="text-xs leading-relaxed text-[#46566B]">{about}</p> : null}
      <Link href={href} className="inline-flex h-11 items-center justify-center rounded-full bg-[#0E2A47] text-sm font-medium text-white hover:bg-[#14325F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296]">
        {cta}
      </Link>
      {recordHref ? (
        <Link href={recordHref} className="text-center text-[13px] text-[#1D5296] underline underline-offset-2">
          Open patient record
        </Link>
      ) : null}
    </>
  );
}
