import type { Metadata } from "next";
import { ClosingCta } from "@/features/site/components/sections/closing-cta";
import { DentistCard } from "@/features/site/components/sections/dentist-card";
import { Breadcrumbs } from "@/features/site/components/ui/breadcrumbs";
import { CONTAINER } from "@/features/site/components/ui/section";
import { TypedText, type TypedPart } from "@/features/site/components/ui/typed-text";
import { getSite } from "@/features/site/lib/clinic";
import { reveal, revealIntro } from "@/features/site/lib/reveal";
import { pageMetadata } from "@/features/site/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { clinic } = await getSite();
  return pageMetadata({
    title: "Our Doctors",
    description: `Meet the dentists and specialists at ${clinic.name}: their qualifications, areas of practice and the treatments they provide.`,
    path: "/our-dentists",
  });
}

const HERO_TITLE: TypedPart[] = [{ text: "Meet Our " }, { text: "Doctors", accent: true }];
const TEAM_TITLE: TypedPart[] = [{ text: "Our Doctors " }, { text: "&", accent: true }, { text: " Specialists" }];

export default async function DentistsPage() {
  const { clinic, dentists } = await getSite();
  return (
    <>
      <section aria-labelledby="doctors-title" className="border-b border-line bg-canvas">
        <div className={`${CONTAINER} pt-10 pb-20 lg:pt-12 lg:pb-28`}>
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "Our Doctors", path: "/our-dentists" },
            ]}
          />
          <div className="mx-auto mt-14 max-w-3xl text-center lg:mt-20">
            <h1 id="doctors-title" className="font-classic text-[2.75rem] leading-[1.1] font-normal tracking-normal text-ink sm:text-6xl lg:text-[4.5rem]">
              <TypedText parts={HERO_TITLE} />
            </h1>
            <div {...revealIntro}>
              <p className="mt-10 text-lg leading-[1.9] text-ink-soft">
                At iSmile Dental Home, our doctors bring together expertise, compassion and a shared commitment to excellence. Each specialist is dedicated to delivering exceptional dental care tailored to
                your individual needs.
              </p>
              <p className="mt-5 text-lg leading-[1.9] text-ink-soft">
                With advanced clinical training and years of professional experience, our team works collaboratively to ensure comprehensive treatment, from preventive and paediatric dentistry to
                orthodontics, oral surgery and complex restorative care.
              </p>
              <p className="mt-5 text-lg leading-[1.9] text-ink-soft">
                We believe dentistry is not only about healthy smiles, but about building lasting relationships founded on trust, comfort and personalised attention. We invite you to meet the
                professionals behind your confident smile.
              </p>
            </div>
          </div>
        </div>
      </section>
      <section aria-labelledby="team-title" className="bg-canvas py-20 lg:py-28">
        <div className={CONTAINER}>
          <header className="mx-auto max-w-2xl text-center">
            <p {...reveal("fade")} className="site-label text-subtle">
              Our team
            </p>
            <h2 {...reveal("fade")} id="team-title" className="type-words mt-4 font-classic text-[2.4rem] leading-[1.15] font-medium tracking-normal text-ink sm:text-5xl">
              <TypedText parts={TEAM_TITLE} by="word" />
            </h2>
            <p {...reveal()} className="mt-6 leading-relaxed text-ink-soft">
              Get the best possible dental care from our team of experienced and dedicated professionals. Each doctor at iSmile combines advanced clinical training with a warm, reassuring approach.
            </p>
            <span aria-hidden="true" className="mx-auto mt-8 block h-px w-14 bg-brand-300" />
          </header>
          {dentists.length ? (
            <div className="mt-16 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {dentists.map((d) => (
                <DentistCard key={d.id} dentist={d} />
              ))}
            </div>
          ) : (
            <p className="mt-16 text-center text-lg text-subtle">Team profiles are coming soon.</p>
          )}
        </div>
      </section>
      <ClosingCta clinic={clinic} title="Choose your dentist when you book." body="Tell us which dentist you would prefer to see when you request an appointment." />
    </>
  );
}
