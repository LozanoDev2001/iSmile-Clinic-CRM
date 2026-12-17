import type { Metadata } from "next";
import { PageHero } from "@/features/site/components/sections/page-hero";
import { Placeholder } from "@/features/site/components/ui/placeholder";
import { getSite } from "@/features/site/lib/clinic";
import { pageMetadata } from "@/features/site/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Privacy Policy", description: "How the clinic collects, uses and protects your personal information.", path: "/privacy" });

export default async function PrivacyPage() {
  const { clinic } = await getSite();
  return (
    <>
      <PageHero title="Privacy Policy" breadcrumbs={[{ name: "Home", path: "/" }, { name: "Privacy Policy", path: "/privacy" }]} />
      <section className="bg-white py-16 lg:py-24">
        <div className="mx-auto max-w-3xl space-y-8 px-5 text-lg leading-relaxed text-subtle sm:px-8 [&_h2]:font-normal [&_h2]:text-3xl [&_h2]:text-ink">
          <p>
            <Placeholder>Full privacy notice to be supplied by the clinic&apos;s Data Protection Officer or legal adviser before launch</Placeholder>
          </p>
          <h2>Who we are</h2>
          <p>{clinic.name} is the personal information controller for the details you share through this website.</p>
          <h2>What we collect and why</h2>
          <p>
            When you request an appointment or send a message, we collect the details you enter (such as your name, contact number, email address and preferred appointment) to respond to you and
            arrange your visit. Please do not include detailed medical information in website forms.
          </p>
          <h2>Your rights</h2>
          <p>
            Under the Data Privacy Act of 2012 (Republic Act No. 10173), you may ask to access, correct or delete your personal information, and object to its processing.{" "}
            <Placeholder>How to contact the Data Protection Officer</Placeholder>
          </p>
          <h2>Retention</h2>
          <p>
            <Placeholder>How long enquiry and appointment request data is kept</Placeholder>
          </p>
        </div>
      </section>
    </>
  );
}
