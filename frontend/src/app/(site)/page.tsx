import Link from "next/link";
import type { PublicSiteData } from "@backend/features/public-site/public-site.types";
import { ClosingCta } from "@/features/site/components/sections/closing-cta";
import { DentistShowcase } from "@/features/site/components/sections/dentist-showcase";
import { PatientJourney } from "@/features/site/components/sections/patient-journey";
import { ButtonLink, TextLink } from "@/features/site/components/ui/button-link";
import { FaqList } from "@/features/site/components/ui/faq-list";
import { TypedText, type TypedPart } from "@/features/site/components/ui/typed-text";
import { ImageSlot } from "@/features/site/components/ui/image-slot";
import { Placeholder } from "@/features/site/components/ui/placeholder";
import { reveal } from "@/features/site/lib/reveal";
import { CONTAINER, Section, SectionHeading } from "@/features/site/components/ui/section";
import { categoryCopy } from "@/features/site/content/categories";
import { generalFaqs } from "@/features/site/content/faqs";
import { CARE_TEAM, HOME_HERO } from "@/features/site/content/photos";
import { TESTIMONIALS } from "@/features/site/content/testimonials";
import { TestimonialCarousel } from "@/features/site/components/sections/testimonial-carousel";
import { getSite } from "@/features/site/lib/clinic";

const FEATURED_DENTIST_COUNT = 4;
const HERO_HEADLINE: TypedPart[] = [{ text: "Calm, " }, { text: "careful", accent: true }, { text: " dentistry for every age." }];

function Hero({ site }: { site: PublicSiteData }) {
  const { clinic, categories } = site;
  const intro =
    clinic.tagline ||
    `From first check-ups to ${categories.some((c) => c.key === "orthodontics") ? "orthodontics" : "specialist treatment"}, we explain every option plainly and work at a pace that feels right to you.`;

  return (
    <section aria-labelledby="hero-title" className="bg-canvas">
      <div className={`${CONTAINER} grid gap-y-12 pt-[clamp(2.5rem,1.5rem+3vw,4.5rem)] lg:grid-cols-12 lg:items-center lg:gap-x-8`}>
        <div className="lg:col-span-5">
          <h1 id="hero-title" className="text-display">
            <TypedText parts={HERO_HEADLINE} />
          </h1>
          <p className="mt-6 max-w-[34rem] text-lead text-balance text-ink-soft sm:mt-8">{intro}</p>
          <div className="mt-8 grid gap-3 sm:mt-10 sm:flex sm:flex-wrap sm:gap-4">
            <ButtonLink href="/book" size="lg">
              Book an appointment
            </ButtonLink>
            <ButtonLink href="/services" size="lg" variant="outline" arrow={false}>
              Explore our services
            </ButtonLink>
          </div>
        </div>

        <ImageSlot
          src={HOME_HERO.src}
          alt={HOME_HERO.alt}
          label="Reception"
          // The photo's own 3:2 shape, so none of it is cropped.
          ratio="aspect-[3/2]"
          className="lg:col-span-7 lg:col-start-6"
          frameClassName="rounded-soft"
          priority
          sizes="(min-width: 1024px) 58vw, 100vw"
        />
      </div>
    </section>
  );
}

const PRACTICE_STATEMENT: TypedPart[] = [
  { text: "We listen first. Before any treatment, we explain what we see and walk you through every option, so " },
  { text: "the choice is always yours.", accent: true },
];

// Side by side on large screens, both photos share one height so their tops and bottoms line up.
const PRACTICE_PHOTO_HEIGHT = "lg:aspect-auto lg:h-[clamp(26rem,36vw,34rem)]";

function Practice({ site }: { site: PublicSiteData }) {
  const hasSpecialists = site.dentists.some((d) => d.specialty);
  return (
    <Section labelledBy="practice-title">
      <SectionHeading id="practice-title" index="01" label="The practice" title="Good dentistry starts with listening." />
      <div className="mt-14 grid gap-12 lg:grid-cols-12 lg:gap-x-8">
        <ImageSlot
          src={CARE_TEAM.smile.src}
          alt={CARE_TEAM.smile.alt}
          label="Smile"
          ratio="aspect-[4/5]"
          className="order-last max-w-sm lg:order-none lg:col-span-3 lg:max-w-none lg:pr-6"
          frameClassName="rounded-soft"
          reveal="up"
          sizes="(min-width: 1024px) 22vw, 24rem"
        />
        <div className="lg:col-span-8 lg:col-start-4">
          <p {...reveal("fade")} className="type-words font-editorial text-[1.5rem] leading-[1.35] tracking-[-0.01em] text-balance text-ink sm:text-[1.95rem] lg:text-[2.2rem]">
            <TypedText parts={PRACTICE_STATEMENT} by="word" />
          </p>
          <div {...reveal()} className="mt-14 grid gap-10 sm:grid-cols-2 sm:gap-12">
            <div>
              <h3 className="text-lg font-semibold text-ink">A familiar home for your care</h3>
              <p className="mt-3 leading-relaxed text-ink-soft">
                General dentists{hasSpecialists ? " and specialists" : ""} under one roof, so your care stays in a place you know, with people who know you.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-ink">Your history, always at hand</h3>
              <p className="mt-3 leading-relaxed text-ink-soft">
                Records, X-rays and treatment notes live in one digital file, so you never have to repeat yourself between visits.
              </p>
            </div>
          </div>
          <div {...reveal("fade")} className="mt-12">
            <TextLink href="/about">About the clinic</TextLink>
          </div>
        </div>
      </div>

      <div className="mt-20 grid gap-6 lg:grid-cols-12 lg:gap-8">
        <ImageSlot
          src={CARE_TEAM.team.src}
          alt={CARE_TEAM.team.alt}
          label="Care team"
          ratio={`aspect-[3/2] ${PRACTICE_PHOTO_HEIGHT}`}
          className="lg:col-span-7"
          frameClassName="rounded-soft"
          reveal="left"
          sizes="(min-width: 1024px) 58vw, 100vw"
          caption="Dentists, specialists and assistants working as one team, with you at the centre."
        />
        <ImageSlot
          src={CARE_TEAM.operation.src}
          alt={CARE_TEAM.operation.alt}
          label="Treatment"
          ratio={`aspect-[4/5] ${PRACTICE_PHOTO_HEIGHT}`}
          className="sm:w-2/3 lg:col-span-5 lg:w-auto"
          frameClassName="rounded-soft"
          reveal="right"
          sizes="(min-width: 1024px) 42vw, 66vw"
          caption="Two sets of hands at every chair, so your treatment is careful, steady and unhurried."
        />
      </div>
    </Section>
  );
}

// The closing "all treatments" tile spans whatever is left of the last row, so the grid never ends ragged.
const FILL_SPAN = ["col-span-2", "col-span-1"];
const LG_FILL_SPAN = ["lg:col-span-3", "lg:col-span-2", "lg:col-span-1"];
const XL_FILL_SPAN = ["xl:col-span-4", "xl:col-span-3", "xl:col-span-2", "xl:col-span-1"];

function ServiceIndex({ site }: { site: PublicSiteData }) {
  const total = site.categories.length;
  return (
    <Section tone="white" labelledBy="services-title">
      <SectionHeading id="services-title" index="02" label="Services" title="Complete care, from check-ups to specialist treatment." />
      <ol className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
        {site.categories.map((category, i) => {
          const count = site.services.filter((s) => s.categorySlug === category.slug).length;
          return (
            <li key={category.slug} {...reveal()} className="overflow-hidden rounded-soft border border-line bg-white transition-colors duration-200 hover:border-brand-200">
              <Link href={`/services#${category.slug}`} className="group flex h-full flex-col p-4 sm:p-5 lg:p-6">
                <span className="text-xs text-clay-ink tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <span className="mt-3 mb-4 block">
                  <span className="block text-[0.95rem] leading-snug font-medium transition-colors duration-200 group-hover:text-brand-700 sm:text-base lg:text-lg">{category.label}</span>
                  <span className="mt-2 line-clamp-2 text-sm leading-relaxed text-subtle max-sm:hidden">{categoryCopy(category.key).summary}</span>
                </span>
                <span className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 text-xs text-subtle sm:text-sm">
                  {`${count} ${count === 1 ? "treatment" : "treatments"}`}
                  <span aria-hidden="true" className="text-ink transition-transform duration-200 group-hover:translate-x-1">
                    →
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
        <li {...reveal()} className={`overflow-hidden rounded-soft bg-brand-900 ${FILL_SPAN[total % 2]} ${LG_FILL_SPAN[total % 3]} ${XL_FILL_SPAN[total % 4]}`}>
          <Link href="/services" className="group flex h-full items-end justify-between gap-4 p-4 text-white transition-colors duration-200 hover:bg-brand-800 sm:p-5 lg:p-6">
            <span className="text-base leading-snug font-medium sm:text-lg">{`Browse all ${site.services.length} treatments`}</span>
            <span aria-hidden="true" className="text-xl transition-transform duration-200 group-hover:translate-x-1">
              →
            </span>
          </Link>
        </li>
      </ol>
    </Section>
  );
}

function FullBleedImage() {
  return (
    <div className="bg-canvas">
      <ImageSlot src={CARE_TEAM.checkup.src} alt={CARE_TEAM.checkup.alt} label="Check-up" ratio="h-[min(62.5vw,85svh)]" sizes="100vw" reveal="fade" />
    </div>
  );
}

function Approach({ site }: { site: PublicSiteData }) {
  const specialties = [...new Set(site.dentists.map((d) => d.specialty).filter(Boolean))];
  const principles = [
    {
      title: "An experienced team",
      body: specialties.length ? `General dentists working alongside specialists in ${specialties.join(" and ").toLowerCase()}.` : "A dedicated team of dentists who know your history and follow your care over time.",
    },
    { title: "Plans made for you", body: "Recommendations built around your needs and priorities, with options and next steps explained in plain language." },
    { title: "Comfort comes first", body: "Unhurried appointments, gentle technique, and the freedom to ask questions or pause whenever you need to." },
    { title: "Organised records", body: "Your chart, notes and X-rays kept together in one digital record, so nothing gets lost between visits." },
    { title: "Hygiene and safety", body: <Placeholder>Describe the clinic&apos;s sterilisation and infection-control protocols</Placeholder> },
  ];

  return (
    <Section tone="ink" labelledBy="approach-title">
      <div className="grid gap-14 lg:grid-cols-12 lg:gap-8">
        <div className="lg:sticky lg:top-28 lg:col-span-4 lg:self-start">
          <p {...reveal("fade")} className="site-label text-white/60">
            <span className="mr-3 text-clay">03</span>Our approach
          </p>
          <h2 id="approach-title" {...reveal()} className="mt-6 text-[2rem] leading-[1.1] text-white sm:text-5xl">
            What you can expect, every time.
          </h2>
          <ButtonLink href="/book" variant="outline-light" className="mt-10" {...reveal("fade")}>
            Book a consultation
          </ButtonLink>
        </div>
        <ol className="lg:col-span-7 lg:col-start-6">
          {principles.map((p, i) => (
            <li key={p.title} {...reveal()} className="grid gap-3 border-t border-white/20 py-8 sm:grid-cols-[4rem_1fr] last:border-b">
              <span className="font-editorial text-2xl text-clay tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="font-editorial text-[1.9rem] leading-tight font-normal text-white">{p.title}</h3>
                <p className="mt-3 max-w-lg leading-relaxed text-white/70">{p.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}

function Dentists({ site }: { site: PublicSiteData }) {
  if (!site.dentists.length) return null;
  return (
    <Section tone="white" labelledBy="dentists-title">
      <SectionHeading id="dentists-title" index="04" label="Our doctors" title="The people behind your care." aside={<TextLink href="/our-dentists" className="whitespace-nowrap">Meet the team</TextLink>} />
      <DentistShowcase dentists={site.dentists.slice(0, FEATURED_DENTIST_COUNT)} />
    </Section>
  );
}

function PatientVoice() {
  return (
    <Section labelledBy="voices-title" className="bg-brand-50/70">
      <SectionHeading id="voices-title" index="06" label="What our patients say" title="Your smile, our happiness." intro="Experiences worth sharing." />
      <div className="mt-14">
        <TestimonialCarousel testimonials={TESTIMONIALS} />
      </div>
    </Section>
  );
}

function Gallery() {
  return (
    <Section labelledBy="gallery-title">
      <SectionHeading id="gallery-title" index="07" label="The clinic" title="A quiet, well-kept place to be looked after." />
      <TextLink href="/ismile-resources" className="mt-10">
        See photos of the clinic
      </TextLink>
    </Section>
  );
}

function Questions({ site }: { site: PublicSiteData }) {
  return (
    <Section tone="white" labelledBy="faq-title">
      <div className="grid gap-12 lg:grid-cols-12 lg:gap-8">
        <div {...reveal()} className="lg:col-span-4">
          <p className="site-label text-subtle">
            <span className="mr-3 text-clay-ink">08</span>Questions
          </p>
          <h2 id="faq-title" className="mt-6 text-[2rem] leading-[1.1] sm:text-[2.6rem]">
            Before you visit.
          </h2>
          <p className="mt-6 max-w-sm leading-relaxed text-ink-soft">Can&apos;t find what you need? Call us, or send us a message.</p>
          <TextLink href="/contact" className="mt-8">
            Contact us
          </TextLink>
        </div>
        <div className="lg:col-span-7 lg:col-start-6">
          <FaqList items={generalFaqs(site)} />
        </div>
      </div>
    </Section>
  );
}

export default async function HomePage() {
  const site = await getSite();
  return (
    <>
      <Hero site={site} />
      <Practice site={site} />
      <ServiceIndex site={site} />
      <FullBleedImage />
      <Approach site={site} />
      <Dentists site={site} />
      <PatientJourney index="05" />
      <PatientVoice />
      <Gallery />
      <Questions site={site} />
      <ClosingCta clinic={site.clinic} />
    </>
  );
}
