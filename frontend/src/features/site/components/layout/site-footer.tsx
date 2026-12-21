import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicSiteData } from "@backend/features/public-site/public-site.types";
import { Placeholder } from "@/features/site/components/ui/placeholder";
import { CONTAINER } from "@/features/site/components/ui/section";
import { groupHours, hasOpeningHours, telHref } from "@/features/site/lib/format";
import { siteConfig } from "@/features/site/lib/site-config";
import { Logo } from "./logo";
import { NAV_ITEMS } from "./nav-items";

const MAX_FOOTER_CATEGORIES = 6;
const CRWD_URL = "https://www.facebook.com/profile.php?id=61593865803158";
const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms & Conditions" },
  { href: "/credits", label: "Photo credits" },
  { href: "/login", label: "Staff login" },
];

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-white/20 pt-5">
      <h2 className="site-label font-ui text-white/50">{title}</h2>
      <div className="mt-5">{children}</div>
    </div>
  );
}

export function SiteFooter({ site }: { site: PublicSiteData }) {
  const { clinic, categories } = site;
  const link = "text-white/75 transition-colors hover:text-white";
  return (
    <footer className="bg-brand-900 text-[0.95rem] text-white">
      <div className={`${CONTAINER} pt-20 pb-10`}>
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Logo name={clinic.name} tone="light" className="h-16 text-4xl" />
            <p className="mt-5 max-w-xs leading-relaxed text-white/65">{clinic.tagline || "Considered, patient-centred dentistry for the whole family."}</p>
          </div>

          <div className="grid gap-10 sm:grid-cols-3 lg:col-span-8">
            <Column title="Explore">
              <ul className="space-y-2.5">
                {NAV_ITEMS.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className={link}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Column>
            <Column title="Services">
              <ul className="space-y-2.5">
                {categories.slice(0, MAX_FOOTER_CATEGORIES).map((c) => (
                  <li key={c.slug}>
                    <Link href={`/services#${c.slug}`} className={link}>
                      {c.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/services" className="text-white underline underline-offset-4">
                    All services
                  </Link>
                </li>
              </ul>
            </Column>
            <Column title="Visit">
              <address className="space-y-2.5 not-italic text-white/75">
                <p>{clinic.address || <Placeholder>Clinic address</Placeholder>}</p>
                <p>
                  {clinic.phone ? (
                    <a href={telHref(clinic.phone)} className={link}>
                      {clinic.phone}
                    </a>
                  ) : (
                    <Placeholder>Phone</Placeholder>
                  )}
                </p>
                <p>
                  {clinic.email ? (
                    <a href={`mailto:${clinic.email}`} className={link}>
                      {clinic.email}
                    </a>
                  ) : (
                    <Placeholder>Clinic email</Placeholder>
                  )}
                </p>
              </address>
              {hasOpeningHours(clinic.hours) && (
                <dl className="mt-6 space-y-1 text-white/75">
                  {groupHours(clinic.hours).map((g) => (
                    <div key={g.days} className="flex justify-between gap-4">
                      <dt>{g.days}</dt>
                      <dd>{g.time}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {siteConfig.social.length > 0 && (
                <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
                  {siteConfig.social.map((s) => (
                    <li key={s.href}>
                      <a href={s.href} rel="noopener noreferrer" target="_blank" className="underline underline-offset-4 hover:text-white">
                        {s.label}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Column>
          </div>
        </div>

        <div className="mt-20 flex flex-col gap-4 border-t border-white/20 pt-6 text-sm text-white/50 md:flex-row md:items-center md:justify-between">
          <p className="flex items-center gap-1.5 text-white/70">
            Designed &amp; Developed by
            <a href={CRWD_URL} target="_blank" rel="noopener noreferrer" aria-label="crwd on Facebook" className="opacity-80 transition-opacity hover:opacity-100">
              <Image src="/brand/crwd-logo-trimmed.png" alt="crwd" width={3430} height={869} unoptimized className="h-3.5 w-auto translate-y-px" />
            </a>
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {LEGAL_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hover:text-white">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
