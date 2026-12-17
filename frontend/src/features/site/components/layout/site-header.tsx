import type { PublicClinic } from "@backend/features/public-site/public-site.types";
import { CONTAINER } from "@/features/site/components/ui/section";
import { AnnouncementBar, type SocialLink } from "./announcement-bar";
import { Logo } from "./logo";
import { SiteNav } from "./site-nav";

export function SiteHeader({ clinic, announcement, social }: { clinic: PublicClinic; announcement: string | null; social: readonly SocialLink[] }) {
  return (
    <>
      <AnnouncementBar clinic={clinic} announcement={announcement} social={social} />
      <header className="sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur-sm">
        <div className={`${CONTAINER} flex h-[4.5rem] items-center justify-between gap-8`}>
          <Logo name={clinic.name} className="h-10 sm:h-12" />
          <SiteNav phone={clinic.phone} />
        </div>
      </header>
    </>
  );
}
