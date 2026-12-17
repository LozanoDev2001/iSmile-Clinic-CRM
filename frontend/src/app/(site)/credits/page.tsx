import type { Metadata } from "next";
import { PageHero } from "@/features/site/components/sections/page-hero";
import { PHOTOS } from "@/features/site/content/photos";
import { pageMetadata } from "@/features/site/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Photo Credits", description: "Credits and licences for the photographs used on this website.", path: "/credits" });

export default function CreditsPage() {
  const linkClass = "font-medium text-brand-700 underline hover:text-brand-900";
  return (
    <>
      <PageHero
        title="Photo credits"
        intro="Some photographs on this website are openly licensed images by the photographers below."
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Photo Credits", path: "/credits" },
        ]}
      />
      <section className="bg-white py-16 lg:py-24">
        <ul className="mx-auto max-w-3xl divide-y divide-line px-5 sm:px-8">
          {Object.values(PHOTOS).map(({ src, credit }) => (
            <li key={src} className="py-5 leading-relaxed text-ink-soft">
              <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                &ldquo;{credit.title}&rdquo;
              </a>{" "}
              by {credit.creator}, licensed under{" "}
              <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
                {credit.license}
              </a>
              .
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
