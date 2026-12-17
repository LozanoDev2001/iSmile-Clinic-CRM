import type { PublicClinic } from "@backend/features/public-site/public-site.types";
import { CONTAINER } from "@/features/site/components/ui/section";
import { MapPin, Phone } from "lucide-react";
import { groupHours, hasOpeningHours, mapsSearchUrl, telHref } from "@/features/site/lib/format";
import { SocialIcon, type SocialNetwork } from "./social-icon";
import { TopBarLinks } from "./top-bar-links";

export type SocialLink = { label: SocialNetwork; href: string };

// On phones a link shows as a round icon button; from md up it shows its text.
const ICON_BUTTON = "flex size-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 md:size-auto md:rounded-none md:bg-transparent md:underline-offset-4 md:hover:bg-transparent md:hover:underline";

export function AnnouncementBar({ clinic, announcement, social }: { clinic: PublicClinic; announcement: string | null; social: readonly SocialLink[] }) {
  const hours = hasOpeningHours(clinic.hours) ? groupHours(clinic.hours).filter((g) => g.time !== "Closed") : [];
  return (
    <div className="bg-brand-900 text-[0.8rem] text-white/75">
      <div className={`${CONTAINER} flex h-9 items-center justify-between gap-6`}>
        <p className="truncate">{announcement ?? (hours.length ? `Open ${hours.map((g) => `${g.days}, ${g.time}`).join(" · ")}` : "Opening hours coming soon")}</p>
        <TopBarLinks>
          {clinic.address && (
            <a
              href={mapsSearchUrl(`${clinic.name}, ${clinic.address}`)}
              rel="noopener noreferrer"
              target="_blank"
              aria-label={`${clinic.address}, open in Google Maps (opens in a new tab)`}
              className={`${ICON_BUTTON} md:max-w-xs md:justify-start md:gap-1.5 md:text-white/75 md:hover:text-white`}
            >
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden truncate md:inline">{clinic.address}</span>
            </a>
          )}
          {clinic.phone && (
            <a href={telHref(clinic.phone)} aria-label={`Call ${clinic.phone}`} className={ICON_BUTTON}>
              <Phone className="size-3.5 md:hidden" aria-hidden="true" />
              <span className="hidden md:inline">{clinic.phone}</span>
            </a>
          )}
          {social.length > 0 && (
            <ul className="flex items-center gap-2 md:gap-3">
              {social.map((s) => (
                <li key={s.href}>
                  <a href={s.href} rel="noopener noreferrer" target="_blank" aria-label={`${s.label} (opens in a new tab)`} className={`${ICON_BUTTON} md:text-white/75 md:hover:text-white`}>
                    <SocialIcon network={s.label} className="size-3.5 md:size-4" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </TopBarLinks>
      </div>
    </div>
  );
}
