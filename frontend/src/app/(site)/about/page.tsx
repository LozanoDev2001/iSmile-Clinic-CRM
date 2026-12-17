import type { Metadata } from "next";
import { ClinicTourVideo } from "@/features/site/components/sections/clinic-tour-video";
import { ClosingCta } from "@/features/site/components/sections/closing-cta";
import { PageHero } from "@/features/site/components/sections/page-hero";
import { TextLink } from "@/features/site/components/ui/button-link";
import { ImageSlot } from "@/features/site/components/ui/image-slot";
import { Section, SectionHeading } from "@/features/site/components/ui/section";
import { ACCOMPLISHMENTS, CLINIC } from "@/features/site/content/photos";
import { getSite } from "@/features/site/lib/clinic";
import { reveal } from "@/features/site/lib/reveal";
import { pageMetadata } from "@/features/site/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { clinic } = await getSite();
  return pageMetadata({
    title: "About Us",
    description: `Learn about ${clinic.name}: our story, our approach to patient-centred dental care, our team and our clinic.`,
    path: "/about",
  });
}

const VALUES = [
  { title: "Clarity", body: "We explain what we see and what we recommend in plain language, and we welcome questions." },
  { title: "Compassion", body: "Many people feel anxious about the dentist. We go at your pace and treat you with patience and respect." },
  { title: "Integrity", body: "We recommend only the treatment we believe you need, and we are open about your options and their costs." },
  { title: "Safety", body: "Careful clinical standards and attention to detail, from sterilisation to record-keeping." },
];

export default async function AboutPage() {
  const { clinic } = await getSite();

  return (
    <>
      <PageHero
        title="Dentistry that starts with listening."
        intro={clinic.tagline || "A patient-centred dental clinic caring for children, adults and families, with general and specialist care under one roof."}
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "About Us", path: "/about" },
        ]}
        media={<ClinicTourVideo />}
      />

      <Section labelledBy="story-title">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-8">
          <ImageSlot src={CLINIC.reception.src} alt={CLINIC.reception.alt} label="Reception" ratio="aspect-[4/5]" sizes="(min-width: 1024px) 42vw, 100vw" className="lg:col-span-5" reveal="left" />
          <div {...reveal("right")} className="lg:col-span-6 lg:col-start-7 lg:pt-10">
            <p className="site-label text-subtle">
              <span className="mr-3 text-clay-ink">01</span>Welcome message
            </p>
            <h2 id="story-title" className="mt-6 text-[2rem] leading-[1.1] sm:text-[2.6rem]">
              A clinic that feels safe, warm and truly yours.
            </h2>
            <div className="mt-8 space-y-5 text-lg leading-relaxed text-ink-soft">
              <p>
                At iSmile, we place a high priority on patient comfort and care. We offer exceptional service to ensure positive in-clinic experiences from the moment you enter our doors. Our clinic is
                thoughtfully designed to be a welcoming space where children can play, make friends and learn about dental care.
              </p>
              <p>
                For adults, we strive to provide a worry-free and exclusive experience. Our warm, caring and professional dental team is committed to meeting all your dental needs with their extensive
                expertise and dedication.
              </p>
              <p>
                We strongly advocate preventive dental treatment, as it provides lasting benefits for both oral health and overall wellness. To support this, we offer customised dental health plans
                tailored to each patient&apos;s needs, alongside individual treatments and services that are clear, safe and effective.
              </p>
            </div>
          </div>
        </div>
      </Section>

      <Section labelledBy="team-title">
        <SectionHeading
          id="team-title"
          index="02"
          label="Meet the team"
          title="Highly trained. Deeply caring."
          aside={
            <TextLink href="/our-dentists" className="whitespace-nowrap">
              Our doctors
            </TextLink>
          }
        />
        <div {...reveal()} className="mt-12 space-y-5 text-lg leading-relaxed text-ink-soft lg:ml-[25%] lg:max-w-[46rem] lg:pl-2">
          <p>
            Every team member at iSmile Dental Home boasts quality education and solid clinical training. Our in-house specialists have studied and trained locally and abroad, bringing global
            standards of dentistry to a truly home-grown practice.
          </p>
          <p>
            We also maintain a high quality of service by keeping our dental team abreast of cutting-edge technology and the latest research on dental health. Continuous learning allows us to offer
            modern, evidence-based care in a manner that is gentle, respectful and personalised.
          </p>
          <p className="font-editorial text-[1.4rem] leading-[1.4] text-ink sm:text-[1.6rem]">
            We can&apos;t wait to let you experience what we have worked hard for: a dental team that treats you not just as a case, but as family.
          </p>
        </div>
      </Section>

      <Section tone="ink" labelledBy="values-title">
        <SectionHeading id="values-title" index="03" label="Values" title="What guides every appointment." tone="ink" />
        <ol className="mt-14 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
          {VALUES.map((v, i) => (
            <li key={v.title} {...reveal()} className="border-t border-white/20 py-8">
              <span className="font-editorial text-xl text-clay tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-4 font-editorial text-3xl font-normal">{v.title}</h3>
              <p className="mt-3 leading-relaxed text-white/70">{v.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section labelledBy="commitment-title">
        <SectionHeading id="commitment-title" index="04" label="Our commitment" title="Safety, comfort and privacy." />
        <div className="mt-12 grid gap-10 lg:ml-[25%] lg:grid-cols-2 lg:gap-12 lg:pl-2">
          <p {...reveal()} className="text-lg leading-relaxed text-ink-soft">
            Your safety and privacy are extremely important to us. You can take comfort in knowing that all health and safety protocols are in place and consistently observed.
          </p>
          <p {...reveal()} className="text-lg leading-relaxed text-ink-soft">
            We operate strictly by appointment to manage patient flow and keep the clinic calm and organised (our sincere apologies to walk-in clients). We pride ourselves on genuine compassion, clear
            communication and clinical excellence.
          </p>
          <p {...reveal()} className="font-editorial text-[1.4rem] leading-[1.4] text-ink sm:text-[1.6rem] lg:col-span-2">
            Most of all, we take time to listen to your questions, your concerns and your goals for your smile.
          </p>
        </div>
      </Section>

      <Section tone="white" labelledBy="standards-title">
        <SectionHeading
          id="standards-title"
          index="05"
          label="Accomplishments"
          title="Credentials earned at home and abroad."
          intro="Our dentists are licensed to practise and keep their skills current through continuing education, fellowships and professional memberships."
        />
        <div className="mt-14 grid gap-6 lg:grid-cols-12 lg:gap-8">
          <ImageSlot
            src={ACCOMPLISHMENTS[0].src}
            alt={ACCOMPLISHMENTS[0].alt}
            label="Accomplishments"
            ratio="aspect-[3/2]"
            className="lg:col-span-8"
            frameClassName="rounded-soft"
            caption={ACCOMPLISHMENTS[0].caption}
            sizes="(min-width: 1024px) 66vw, 100vw"
            reveal="left"
          />
          <div className="grid gap-6 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1 lg:gap-8">
            {ACCOMPLISHMENTS.slice(1).map((photo) => (
              <ImageSlot
                key={photo.src}
                src={photo.src}
                alt={photo.alt}
                label="Accomplishments"
                ratio="aspect-[3/2]"
                frameClassName="rounded-soft"
                caption={photo.caption}
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                reveal="right"
              />
            ))}
          </div>
        </div>
      </Section>

      <ClosingCta clinic={clinic} title="Come and meet us." body="Book a consultation to see the clinic, meet your dentist and talk through any questions you have." />
    </>
  );
}
