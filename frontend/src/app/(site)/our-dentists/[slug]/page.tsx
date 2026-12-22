import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ClosingCta } from "@/features/site/components/sections/closing-cta";
import { DentistPortrait, dentistRole } from "@/features/site/components/sections/dentist-card";
import { ServiceRow } from "@/features/site/components/sections/service-row";
import { Breadcrumbs } from "@/features/site/components/ui/breadcrumbs";
import { ButtonLink } from "@/features/site/components/ui/button-link";
import { JsonLd } from "@/features/site/components/ui/json-ld";
import { CONTAINER } from "@/features/site/components/ui/section";
import { getDentistOr404 } from "@/features/site/lib/clinic";
import { breadcrumbJsonLd, pageMetadata } from "@/features/site/lib/seo";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { site, dentist } = await getDentistOr404((await params).slug);
  const areas = dentist.treatmentAreas.length ? ` Areas of practice: ${dentist.treatmentAreas.join(", ")}.` : "";
  return pageMetadata({
    title: `${dentist.name}, ${dentistRole(dentist)}`,
    description: `${dentist.name} is a ${dentistRole(dentist).toLowerCase()} at ${site.clinic.name}.${areas}`,
    path: `/our-dentists/${dentist.slug}`,
  });
}

function DetailList({ term, items }: { term: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <Detail term={term}>
      <ul className="flex flex-col gap-2">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </Detail>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-t border-line py-5 sm:grid-cols-[11rem_1fr] sm:gap-6">
      <dt className="site-label pt-1 text-subtle">{term}</dt>
      <dd className="leading-relaxed text-ink-soft">{children}</dd>
    </div>
  );
}

export default async function DentistPage({ params }: Props) {
  const { site, dentist } = await getDentistOr404((await params).slug);
  const services = site.services.filter((s) => dentist.serviceSlugs.includes(s.slug));
  const breadcrumbs = [
    { name: "Home", path: "/" },
    { name: "Our Doctors", path: "/our-dentists" },
    { name: dentist.name, path: `/our-dentists/${dentist.slug}` },
  ];

  return (
    <>
      <JsonLd data={breadcrumbJsonLd(breadcrumbs)} />
      <section className="bg-canvas">
        <div className={`${CONTAINER} pt-10 pb-20 lg:pt-12 lg:pb-28`}>
          <Breadcrumbs items={breadcrumbs} />
          <div className="mt-14 grid gap-12 lg:mt-20 lg:grid-cols-12 lg:gap-8">
            <div className="w-full max-w-md lg:col-span-5 lg:max-w-none">
              <DentistPortrait dentist={dentist} sizes="(min-width: 1024px) 40vw, 100vw" />
            </div>
            <div className="lg:col-span-6 lg:col-start-7">
              <p className="site-label text-clay-ink">{dentistRole(dentist)}</p>
              <h1 className="mt-5 text-[2.4rem] leading-[1.05] sm:text-5xl lg:text-6xl">{dentist.name}</h1>
              {dentist.credentials && <p className="mt-4 text-lg text-subtle">{dentist.credentials}</p>}

              <dl className="mt-12 border-b border-line">
                <DetailList term="Education & training" items={dentist.education} />
                <DetailList term="Memberships & awards" items={dentist.affiliations} />
                {dentist.treatmentAreas.length > 0 && <Detail term="Practice areas">{dentist.treatmentAreas.join(", ")}</Detail>}
              </dl>

              <ButtonLink href={`/book?dentist=${encodeURIComponent(dentist.slug)}`} size="lg" className="mt-10">
                Book with {dentist.name}
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      {services.length > 0 && (
        <section aria-labelledby="treatments" className="border-t border-line bg-white py-20">
          <div className={`${CONTAINER} grid gap-10 lg:grid-cols-12 lg:gap-8`}>
            <div className="lg:col-span-4">
              <p className="site-label text-subtle">{services.length} treatments</p>
              <h2 id="treatments" className="mt-4 text-4xl sm:text-5xl">
                Treatments provided
              </h2>
            </div>
            <div className="border-b border-line lg:col-span-7 lg:col-start-6">
              {services.map((s) => (
                <ServiceRow key={s.id} service={s} />
              ))}
            </div>
          </div>
        </section>
      )}

      <ClosingCta clinic={site.clinic} />
    </>
  );
}
