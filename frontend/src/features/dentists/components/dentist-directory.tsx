import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Avatar } from "@/components/shared/avatar";
import { cn } from "@/lib/utils";
import type { DentistSummary } from "@backend/features/dentists/dentists.types";
import { boardHref, cardClass, focusRing, plural, type BoardLocation } from "./dentists-ui";

interface DirectoryProps {
  dentists: DentistSummary[];
  location: BoardLocation;
}

function DentistList({ dentists, location }: DirectoryProps) {
  return (
    <ul className="flex flex-col gap-1 p-2">
      {dentists.map((d) => {
        const selected = d.id === location.dentist;
        return (
          <li key={d.id}>
            <Link
              href={boardHref({ ...location, dentist: d.id })}
              aria-current={selected ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border px-2.5 py-2 transition-colors duration-150 motion-reduce:transition-none",
                focusRing,
                selected ? "border-[#A8C9F2] bg-[#EAF2FF]" : "border-transparent hover:bg-[#F3F6FA]",
              )}
            >
              <Avatar name={d.name} letters={2} className="size-9 text-xs" />
              <span className="flex min-w-0 flex-col">
                <span className="line-clamp-2 text-sm leading-snug font-semibold" title={d.name}>
                  {d.name}
                </span>
                <span className="truncate text-xs text-[#64748B]">{d.designation ?? "Designation not set"}</span>
                <span className="truncate text-xs text-[#64748B]">
                  {plural(d.serviceCount, "service")} · {plural(d.appointmentCount, "appointment")}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Permanent panel on desktop; a collapsible dentist picker below the lg breakpoint. */
export function DentistDirectory({ dentists, location }: DirectoryProps) {
  const selected = dentists.find((d) => d.id === location.dentist);
  return (
    <div className="min-w-0">
      <details className={cn(cardClass, "group lg:hidden")}>
        <summary className={cn("flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5", focusRing)}>
          <span className="flex min-w-0 flex-col">
            <span className="text-[13px] font-medium text-[#64748B]">Dentist</span>
            <span className="truncate text-[15px] font-semibold">{selected?.name ?? "Choose a dentist"}</span>
          </span>
          <span className="flex items-center gap-1.5 text-sm font-medium text-[#205B99]">
            Change
            <ChevronDown className="size-4 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
          </span>
        </summary>
        <div className="border-t border-[#E1E7EF]">
          <DentistList dentists={dentists} location={location} />
        </div>
      </details>

      <section aria-labelledby="dental-team-heading" className={cn(cardClass, "hidden lg:block")}>
        <div className="flex items-baseline justify-between gap-2 border-b border-[#E1E7EF] px-4 py-3.5">
          <h2 id="dental-team-heading" className="text-[15px] font-semibold">
            Dental team
          </h2>
          <span className="text-xs text-[#64748B]">{plural(dentists.length, "dentist")}</span>
        </div>
        <div className="max-h-[calc(100vh-240px)] overflow-y-auto">
          <DentistList dentists={dentists} location={location} />
        </div>
      </section>
    </div>
  );
}
