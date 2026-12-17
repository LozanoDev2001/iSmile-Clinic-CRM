import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicService, PublicSiteData } from "@backend/features/public-site/public-site.types";
import { ClosingCta } from "@/features/site/components/sections/closing-cta";
import { PageHero } from "@/features/site/components/sections/page-hero";
import { ServiceRow } from "@/features/site/components/sections/service-row";
import { ButtonLink, TextLink } from "@/features/site/components/ui/button-link";
import { FaqList, type Faq } from "@/features/site/components/ui/faq-list";
import { ImageSlot } from "@/features/site/components/ui/image-slot";
import { JsonLd } from "@/features/site/components/ui/json-ld";
import { CONTAINER } from "@/features/site/components/ui/section";
import { categoryCopy } from "@/features/site/content/categories";
import { PHOTOS } from "@/features/site/content/photos";
import { getServiceOr404 } from "@/features/site/lib/clinic";
import { telHref } from "@/features/site/lib/format";
import { reveal } from "@/features/site/lib/reveal";
import { breadcrumbJsonLd, pageMetadata } from "@/features/site/lib/seo";

const RELATED_COUNT = 4;
const META_DESCRIPTION_MAX = 158;

const VISIT_STEPS = [
  { title: "Consultation and assessment", body: "Your dentist examines the area, reviews your history and takes X-rays only if they are needed." },
  { title: "Your options, explained", body: "We explain the treatment, any alternatives, the number of visits and the cost before you decide." },
  { title: "Treatment", body: "The procedure is carried out with each step explained, and you can ask us to pause at any time." },
  { title: "Aftercare and follow-up", body: "You leave with aftercare advice for your treatment and, where needed, a follow-up visit to check on healing." },
];

type Props = { params: Promise<{ slug: string }> };

const truncate = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { site, service } = await getServiceOr404((await params).slug);
  const summary = service.description ?? categoryCopy(service.categoryKey).summary;
  return pageMetadata({
    title: `${service.name} | ${service.categoryLabel}`,
    description: truncate(`${service.name} at ${site.clinic.name}. ${summary}`, META_DESCRIPTION_MAX),
    path: `/services/${service.slug}`,
  });
}

function serviceFaqs(service: PublicService, site: PublicSiteData): Faq[] {
  const name = service.name.toLowerCase();
  return [
    {
      question: `How long does ${name} take?`,
      answer: service.durationMinutes
        ? `Allow about ${service.durationMinutes} minutes for the appointment. The exact time depends on your needs, and your dentist will tell you if more than one visit is required.`
        : "It depends on your needs. Your dentist will tell you how long your appointment will take, and whether more than one visit is required, before you begin.",
    },
    {
      question: `Is ${name} right for me?`,
      answer: "Only an examination can tell. At your consultation your dentist will assess your teeth and gums, explain whether this treatment is suitable, and discuss any alternatives.",
    },
    {
      question: "How much will it cost?",
      answer: `The cost depends on your individual treatment plan. ${site.clinic.name} will explain the cost and your payment options before any treatment starts.`,
    },
    {
      question: "Will it hurt?",
      answer: "Your comfort matters to us. Your dentist will explain what you may feel and the options for numbing the area where appropriate, and you can ask to pause at any time.",
    },
  ];
}

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} {...reveal()} className="grid gap-6 border-t border-ink pt-6 md:grid-cols-[12rem_1fr] md:gap-8">
      <h2 id={id} className="site-label pt-2 font-ui text-subtle">
        {title}
      </h2>
      <div>{children}</div>
    </section>
  );
}

export default async function ServicePage({ params }: Props) {
  const { site, service } = await getServiceOr404((await params).slug);
  const copy = categoryCopy(service.categoryKey);
  const dentists = site.dentists.filter((d) => service.dentistSlugs.includes(d.slug));
  const related = site.services.filter((s) => s.categorySlug === service.categorySlug && s.id !== service.id).slice(0, RELATED_COUNT);
  const breadcrumbs = [
    { name: "Home", path: "/" },
    { name: "Services", path: "/services" },
    { name: service.name, path: `/services/${service.slug}` },
  ];
  const bookHref = `/book?service=${encodeURIComponent(service.slug)}`;

  return (
    <>
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />
      <PageHero title={service.name} intro={service.description ?? copy.summary} breadcrumbs={breadcrumbs}>
        <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5">
          <ButtonLink href={bookHref} size="lg">
            Book this treatment
          </ButtonLink>
          {site.clinic.phone && (
            <a href={telHref(site.clinic.phone)} className="border-b border-current pb-1 font-medium hover:text-brand-700">
              Ask us on {site.clinic.phone}
            </a>
          )}
        </div>
      </PageHero>

      <div className="bg-canvas">
        <ImageSlot src={PHOTOS.procedureCloseup.src} alt={PHOTOS.procedureCloseup.alt} label={service.categoryLabel} ratio="aspect-[16/9] lg:aspect-[21/7]" sizes="100vw" />
      </div>

      <div className="bg-canvas">
        <div className={`${CONTAINER} grid gap-16 py-20 lg:grid-cols-12 lg:gap-8 lg:py-28`}>
          <div className="min-w-0 space-y-20 lg:col-span-8">
            <Block id="overview" title="Overview">
              <div className="prose-clinic max-w-2xl">
                <p className="font-editorial text-[1.7rem] leading-[1.3]">{service.description ?? copy.summary}</p>
                {service.description && <p className="text-lg leading-relaxed text-ink-soft">{copy.summary}</p>}
              </div>
            </Block>

            <Block id="benefit" title="Who may benefit">
              <ul className="max-w-2xl border-b border-line">
                {copy.mayHelpWith.map((item) => (
                  <li key={item} className="border-t border-line py-4 text-lg first:border-t-0 first:pt-0">
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-sm text-subtle">Your dentist will confirm whether this treatment is suitable for you after an examination.</p>
            </Block>

            <Block id="process" title="What to expect">
              <ol className="max-w-2xl space-y-8">
                {VISIT_STEPS.map((step, i) => (
                  <li key={step.title} className="grid grid-cols-[3rem_1fr] gap-2">
                    <span className="font-editorial text-2xl text-clay-ink tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <h3 className="text-lg">{step.title}</h3>
                      <p className="mt-1.5 leading-relaxed text-ink-soft">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Block>

            <Block id="aftercare" title="Aftercare">
              <p className="max-w-2xl border-l-2 border-clay pl-6 text-lg leading-relaxed text-ink-soft">
                Aftercare depends on your treatment and your own health, so your dentist will give you instructions written for you before you leave. If you have pain, swelling or bleeding that
                worries you, contact the clinic straight away.
              </p>
            </Block>

            <Block id="service-faq" title="Questions">
              <FaqList items={serviceFaqs(service, site)} />
            </Block>
          </div>

          <aside className="lg:sticky lg:top-28 lg:col-span-3 lg:col-start-10 lg:self-start" aria-label="Treatment summary">
            <div className="border-t border-ink pt-6">
              <p className="site-label text-subtle">At a glance</p>
              <dl className="mt-5 divide-y divide-line border-y border-line text-[0.95rem]">
                <div className="flex justify-between gap-4 py-3">
                  <dt className="text-subtle">Area</dt>
                  <dd className="text-right">{service.categoryLabel}</dd>
                </div>
                {service.durationMinutes && (
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-subtle">Typical visit</dt>
                    <dd>About {service.durationMinutes} min</dd>
                  </div>
                )}
                {dentists.length > 0 && (
                  <div className="py-3">
                    <dt className="text-subtle">Performed by</dt>
                    <dd className="mt-2 space-y-1">
                      {dentists.map((d) => (
                        <Link key={d.slug} href={`/our-dentists/${d.slug}`} className="block underline-offset-4 hover:text-brand-700 hover:underline">
                          {d.name}
                        </Link>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
              <ButtonLink href={bookHref} className="mt-6 w-full">
                Request an appointment
              </ButtonLink>
            </div>
          </aside>
        </div>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related" className="border-t border-line bg-white py-20">
          <div className={`${CONTAINER} grid gap-10 lg:grid-cols-12 lg:gap-8`}>
            <div className="lg:col-span-4">
              <p className="site-label text-clay-ink">{service.categoryLabel}</p>
              <h2 id="related" className="mt-4 text-4xl">
                Related treatments
              </h2>
              <TextLink href={`/services#${service.categorySlug}`} className="mt-8">
                All {service.categoryLabel.toLowerCase()}
              </TextLink>
            </div>
            <div className="border-b border-line lg:col-span-7 lg:col-start-6">
              {related.map((s) => (
                <ServiceRow key={s.id} service={s} />
              ))}
            </div>
          </div>
        </section>
      )}

      <ClosingCta clinic={site.clinic} title={`Ready to talk about ${service.name.toLowerCase()}?`} />
    </>
  );
}
