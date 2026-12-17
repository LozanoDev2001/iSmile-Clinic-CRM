import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Playfair_Display, Poppins } from "next/font/google";
import { SiteFooter } from "@/features/site/components/layout/site-footer";
import { SiteHeader } from "@/features/site/components/layout/site-header";
import { RevealObserver } from "@/features/site/components/ui/reveal-observer";
import { JsonLd } from "@/features/site/components/ui/json-ld";
import { getSite } from "@/features/site/lib/clinic";
import { dentistJsonLd } from "@/features/site/lib/seo";
import { siteConfig } from "@/features/site/lib/site-config";

const text = Poppins({ variable: "--font-site-sans", subsets: ["latin"], weight: ["300", "400", "500", "600"], style: ["normal", "italic"], display: "swap" });
// Classic serif for display headings, e.g. the Our Doctors page.
const classic = Playfair_Display({ variable: "--font-site-serif", subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { clinic } = await getSite();
  const description = clinic.tagline || `${clinic.name}: dental care for the whole family. Explore our services, meet our dentists and request an appointment online.`;
  return {
    metadataBase: new URL(siteConfig.url),
    title: { default: `${clinic.name} | Dental Clinic`, template: `%s | ${clinic.name}` },
    description,
    applicationName: clinic.name,
    // The CRM's root layout blocks indexing; the public website must be indexed.
    robots: { index: true, follow: true },
    alternates: { canonical: "/" },
    openGraph: { type: "website", siteName: clinic.name, locale: "en_PH", title: clinic.name, description, url: "/" },
    twitter: { card: "summary" },
  };
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const site = await getSite();
  return (
    <div className={`site flex flex-1 flex-col ${text.variable} ${classic.variable}`}>
      <a href="#main" className="sr-only z-[100] bg-brand-700 px-5 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <SiteHeader clinic={site.clinic} announcement={siteConfig.announcement} social={siteConfig.social} />
      <RevealObserver />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter site={site} />
      <JsonLd data={dentistJsonLd(site)} />
    </div>
  );
}
