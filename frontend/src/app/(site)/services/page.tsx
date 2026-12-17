import type { Metadata } from "next";
import { ClosingCta } from "@/features/site/components/sections/closing-cta";
import { PageHero } from "@/features/site/components/sections/page-hero";
import { ServiceRow } from "@/features/site/components/sections/service-row";
import { CONTAINER } from "@/features/site/components/ui/section";
import { categoryCopy } from "@/features/site/content/categories";
import { getSite } from "@/features/site/lib/clinic";
import { reveal } from "@/features/site/lib/reveal";
import { pageMetadata } from "@/features/site/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { clinic, categories } = await getSite();
  return pageMetadata({
    title: "Dental Services",
    description: `Explore dental services at ${clinic.name}: ${categories
      .slice(0, 5)
      .map((c) => c.label.toLowerCase())
      .join(", ")} and more. Request an appointment online.`,
    path: "/services",
  });
}

export default async function ServicesPage() {
  const { clinic, categories, services } = await getSite();
  return (
    <>
      <PageHero
        title="Dental care for every stage of life."
        intro={`${services.length} treatments across ${categories.length} areas of dentistry. Choose a treatment to see what it involves, who it may help and what to expect.`}
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Services", path: "/services" },
        ]}
      />

      <nav aria-label="Service categories" className="sticky top-[4.5rem] z-30 border-b border-line bg-white/95 backdrop-blur-sm">
        <ul className={`${CONTAINER} flex gap-6 overflow-x-auto [scrollbar-width:none]`}>
          {categories.map((c) => (
            <li key={c.slug} className="shrink-0">
              <a href={`#${c.slug}`} className="block border-b-2 border-transparent py-4 text-sm text-ink-soft transition-colors hover:border-clay hover:text-ink">
                {c.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="bg-canvas">
        <div className={CONTAINER}>
          {categories.map((category, i) => {
            const inCategory = services.filter((s) => s.categorySlug === category.slug);
            return (
              <section key={category.slug} id={category.slug} aria-labelledby={`${category.slug}-title`} className="grid scroll-mt-36 gap-8 border-b border-line py-16 lg:grid-cols-12 lg:gap-8 lg:py-20">
                <div {...reveal()} className="lg:sticky lg:top-40 lg:col-span-4 lg:self-start">
                  <p className="text-sm text-clay-ink tabular-nums">{String(i + 1).padStart(2, "0")}</p>
                  <h2 id={`${category.slug}-title`} className="mt-3 text-[2rem] leading-[1.1] sm:text-[2.6rem]">
                    {category.label}
                  </h2>
                  <p className="mt-5 max-w-sm leading-relaxed text-ink-soft">{categoryCopy(category.key).summary}</p>
                </div>
                <div className="border-b border-line lg:col-span-7 lg:col-start-6">
                  {inCategory.map((service) => (
                    <ServiceRow key={service.id} service={service} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <ClosingCta clinic={clinic} title="Not sure which treatment you need?" body="Book a consultation. We will examine your teeth, answer your questions and recommend the right next step." />
    </>
  );
}
