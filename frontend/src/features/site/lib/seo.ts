import "server-only";
import type { Metadata } from "next";
import type { PublicSiteData } from "@backend/features/public-site/public-site.types";
import { siteConfig } from "./site-config";

/** Title, description, canonical URL and Open Graph for one page; the root layout adds the clinic name. */
export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website" },
  };
}

const SCHEMA_DAYS = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday" } as const;

/** schema.org Dentist data built only from what the clinic has entered; empty fields are left out. */
export function dentistJsonLd({ clinic }: PublicSiteData) {
  const openDays = clinic.hours.filter((h) => !h.closed);
  return {
    "@context": "https://schema.org",
    "@type": "Dentist",
    name: clinic.name,
    url: siteConfig.url,
    ...(clinic.tagline && { description: clinic.tagline }),
    ...(clinic.phone && { telephone: clinic.phone }),
    ...(siteConfig.email && { email: siteConfig.email }),
    ...(clinic.address && { address: clinic.address }),
    ...(openDays.length && {
      openingHoursSpecification: openDays.map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: SCHEMA_DAYS[h.day], opens: h.open, closes: h.close })),
    }),
    ...(siteConfig.social.length && { sameAs: siteConfig.social.map((s) => s.href) }),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, name: item.name, item: `${siteConfig.url}${item.path}` })),
  };
}

/** Serialises JSON-LD for an inline script; "<" is escaped so CRM text can never close the tag. */
export const jsonLdString = (data: object) => JSON.stringify(data).replace(/</g, "\\u003c");
