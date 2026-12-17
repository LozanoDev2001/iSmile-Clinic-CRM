import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Breadcrumbs } from "@/features/site/components/ui/breadcrumbs";
import { Arrow } from "@/features/site/components/ui/button-link";
import { ImageSlot } from "@/features/site/components/ui/image-slot";
import { Placeholder } from "@/features/site/components/ui/placeholder";
import { CONTAINER } from "@/features/site/components/ui/section";
import { CLINIC } from "@/features/site/content/photos";
import { ContactForm } from "@/features/site/forms/contact-form";
import { getSite } from "@/features/site/lib/clinic";
import { groupHours, hasOpeningHours, mapsEmbedUrl, mapsSearchUrl, telHref } from "@/features/site/lib/format";
import { reveal } from "@/features/site/lib/reveal";
import { pageMetadata } from "@/features/site/lib/seo";
import { siteConfig } from "@/features/site/lib/site-config";

export async function generateMetadata(): Promise<Metadata> {
  const { clinic } = await getSite();
  return pageMetadata({
    title: "Contact Us",
    description: `Contact ${clinic.name}${clinic.address ? ` at ${clinic.address}` : ""}. Phone, opening hours, directions and a contact form.`,
    path: "/contact",
  });
}

// Entrance order for the contact rows, continuing the headline's sequence (see .hero-step in site.css).
const ROW_STEPS = ["[--step:350ms]", "[--step:430ms]", "[--step:510ms]", "[--step:590ms]"];
const underlined = "underline decoration-ink/30 underline-offset-[6px] transition-colors hover:text-brand-700 hover:decoration-current";
const arrowLink = "group inline-flex items-center gap-2 font-medium transition-colors hover:text-brand-700";

function DetailRow({ term, step, children }: { term: string; step: string; children: ReactNode }) {
  return (
    <div className={`hero-step grid gap-1.5 border-b border-line py-5 sm:grid-cols-[8.5rem_1fr] sm:gap-6 ${step}`}>
      <dt className="text-sm text-subtle sm:pt-0.5">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function DirectionsLink({ href, className }: { href: string; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${arrowLink} ${className ?? ""}`}>
      Get directions
      <span className="sr-only"> (opens Google Maps in a new tab)</span>
      <Arrow />
    </a>
  );
}

export default async function ContactPage() {
  const { clinic, categories } = await getSite();
  const mapQuery = clinic.address ? `${clinic.name}, ${clinic.address}` : "";
  const directions = mapQuery ? mapsSearchUrl(mapQuery) : "";

  return (
    <section aria-labelledby="contact-title" className="bg-canvas">
      <div className={`${CONTAINER} pt-10 pb-20 sm:pb-28 lg:pt-12`}>
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Contact", path: "/contact" },
          ]}
        />

        {/* Source order is the mobile order (heading, details, form, photo, map); large screens place each block on a 45:55 grid. */}
        <div className="mt-10 grid gap-y-14 lg:mt-14 lg:grid-cols-[45fr_55fr] lg:grid-rows-[auto_auto_1fr] lg:gap-x-[clamp(3rem,6vw,6rem)] lg:gap-y-16">
          <div className="lg:col-start-2 lg:row-start-1 lg:flex lg:flex-col lg:justify-between lg:gap-10">
            <div>
              <h1 id="contact-title" className="text-[clamp(2rem,1.5rem+2.6vw,4rem)] leading-[1.04] font-semibold">
                <span className="hero-step block [--step:100ms]">Let&apos;s take care </span>
                <span className="hero-step block [--step:200ms]">of your smile.</span>
              </h1>
              <p className="hero-step mt-6 max-w-[30rem] text-lead text-balance text-ink-soft [--step:300ms]">
                Whether you&apos;re ready to book your next appointment or have a question about our dental services, our team is here to help.
              </p>
            </div>
          </div>

          <section aria-labelledby="details-title" className="lg:col-start-1 lg:row-start-2">
            <h2 id="details-title" className="hero-step site-label border-t border-ink pt-6 text-subtle [--reveal-from:none] [--step:300ms]">
              Contact details
            </h2>
            <dl className="mt-2">
              <DetailRow term="Visit" step={ROW_STEPS[0]}>
                {clinic.address ? (
                  <>
                    <address className="text-lg not-italic">{clinic.address}</address>
                    <DirectionsLink href={directions} className="mt-2 text-sm" />
                  </>
                ) : (
                  <Placeholder>Address (CRM › Settings › Clinic profile)</Placeholder>
                )}
              </DetailRow>
              <DetailRow term="Call" step={ROW_STEPS[1]}>
                {clinic.phone ? (
                  <a href={telHref(clinic.phone)} className={`text-lg ${underlined}`}>
                    {clinic.phone}
                  </a>
                ) : (
                  <Placeholder>Phone (CRM › Settings › Clinic profile)</Placeholder>
                )}
              </DetailRow>
              <DetailRow term="Email" step={ROW_STEPS[2]}>
                {siteConfig.email ? (
                  <a href={`mailto:${siteConfig.email}`} className={`text-lg break-all ${underlined}`}>
                    {siteConfig.email}
                  </a>
                ) : (
                  <Placeholder>Clinic email address</Placeholder>
                )}
              </DetailRow>
              <DetailRow term="Opening hours" step={ROW_STEPS[3]}>
                {hasOpeningHours(clinic.hours) ? (
                  <dl className="max-w-xs space-y-1">
                    {groupHours(clinic.hours).map((g) => (
                      <div key={g.days} className="flex justify-between gap-6">
                        <dt>{g.days}</dt>
                        <dd className="text-right text-ink-soft tabular-nums">{g.time}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <Placeholder>Opening hours (CRM › Settings › Clinic profile)</Placeholder>
                )}
              </DetailRow>
            </dl>
            <div className="hero-step mt-8 max-w-md border-l-2 border-danger pl-5 [--reveal-from:none] [--step:670ms]">
              <h3 className="text-[0.95rem] font-semibold">Dental emergencies</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                During opening hours, call us and we will advise you or see you as soon as we can. For facial swelling that affects breathing or swallowing, uncontrolled bleeding
                or a facial injury, go to the nearest hospital emergency department.
              </p>
            </div>
          </section>

          <div id="contact-form" className="hero-step scroll-mt-28 lg:col-start-2 lg:row-span-2 lg:row-start-2 [--reveal-from:none] [--step:400ms]">
            <ContactForm phone={clinic.phone} connected={siteConfig.formsConnected} services={categories.map((c) => c.label)} />
          </div>

          <ImageSlot
            src={CLINIC.waitingArea.src}
            alt={CLINIC.waitingArea.alt}
            label="Waiting area"
            ratio="aspect-[4/3] lg:aspect-[3/2]"
            className="lg:col-start-1 lg:row-start-1 lg:self-end"
            priority
            reveal={false}
            sizes="(min-width: 1024px) 45vw, 100vw"
          />

          <section aria-labelledby="map-title" className="lg:col-start-1 lg:row-start-3 lg:flex lg:flex-col">
            <h2 {...reveal()} id="map-title" className="site-label border-t border-ink pt-6 text-subtle">
              Find the clinic
            </h2>
            {/* Fills the column beside the form; if the map cannot load, the sand background and the directions link in the details remain. */}
            <div {...reveal("fade")} className="mt-6 h-[320px] bg-sand lg:h-auto lg:min-h-[220px] lg:flex-1">
              {mapQuery ? (
                <iframe
                  title={`Map showing ${clinic.name}`}
                  src={mapsEmbedUrl(mapQuery)}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="block size-full"
                />
              ) : (
                <div className="flex size-full items-center p-6">
                  <Placeholder>The map appears once the clinic address is added in the CRM</Placeholder>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
