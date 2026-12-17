import type { Metadata } from "next";
import { PageHero } from "@/features/site/components/sections/page-hero";
import { Placeholder } from "@/features/site/components/ui/placeholder";
import { getSite } from "@/features/site/lib/clinic";
import { pageMetadata } from "@/features/site/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Terms and Conditions", description: "Terms for using the clinic's website and online appointment requests.", path: "/terms" });

export default async function TermsPage() {
  const { clinic } = await getSite();
  return (
    <>
      <PageHero title="Terms and Conditions" breadcrumbs={[{ name: "Home", path: "/" }, { name: "Terms and Conditions", path: "/terms" }]} />
      <section className="bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-3xl space-y-8 px-5 text-lg leading-relaxed text-subtle sm:px-8 [&_h2]:font-normal [&_h2]:text-3xl [&_h2]:text-ink">
          <p>
            <Placeholder>Full terms to be supplied by the clinic&apos;s legal adviser before launch</Placeholder>
          </p>
          <h2>General information only</h2>
          <p>
            The information on this website is general and is not a substitute for an examination or advice from a dentist. Whether a treatment is suitable for you can only be decided after a
            consultation.
          </p>
          <h2>Appointment requests</h2>
          <p>An online request is not a confirmed appointment. {clinic.name} will contact you to confirm a date and time, and your appointment is booked only once we confirm it.</p>
          <h2>Contact</h2>
          <p>Questions about these terms can be sent through our contact page.</p>
        </div>
      </section>
    </>
  );
}
