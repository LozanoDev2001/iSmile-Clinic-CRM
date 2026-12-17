import type { Metadata } from "next";
import { ClinicGallery } from "@/features/site/components/sections/clinic-gallery";
import { ClosingCta } from "@/features/site/components/sections/closing-cta";
import { PageHero } from "@/features/site/components/sections/page-hero";
import { Section } from "@/features/site/components/ui/section";
import { CLINIC_PHOTOS } from "@/features/site/content/photos";
import { getSite } from "@/features/site/lib/clinic";
import { pageMetadata } from "@/features/site/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { clinic } = await getSite();
  return pageMetadata({
    title: "iSmile Resources",
    description: `Photos of ${clinic.name}: our reception, treatment rooms and equipment.`,
    path: "/ismile-resources",
  });
}

export default async function IsmileResourcesPage() {
  const { clinic } = await getSite();
  return (
    <>
      <PageHero
        title="A quiet, well-kept place to be looked after."
        intro="Take a look around the clinic before your visit: our reception, treatment rooms and equipment."
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "iSmile Resources", path: "/ismile-resources" },
        ]}
      />
      <Section labelledBy="gallery-title">
        <h2 id="gallery-title" className="sr-only">
          Clinic photos
        </h2>
        <ClinicGallery photos={CLINIC_PHOTOS} />
      </Section>
      <ClosingCta clinic={clinic} />
    </>
  );
}
