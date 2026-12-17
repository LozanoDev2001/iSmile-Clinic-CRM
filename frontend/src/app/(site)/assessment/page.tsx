import type { Metadata } from "next";
import { Breadcrumbs } from "@/features/site/components/ui/breadcrumbs";
import { CONTAINER } from "@/features/site/components/ui/section";
import { CLINIC } from "@/features/site/content/photos";
import { AssessmentForm } from "@/features/site/forms/assessment-form";
import { getSite } from "@/features/site/lib/clinic";
import { pageMetadata } from "@/features/site/lib/seo";
import { siteConfig } from "@/features/site/lib/site-config";

export async function generateMetadata(): Promise<Metadata> {
  const { clinic } = await getSite();
  return pageMetadata({
    title: "Patient Initial Assessment",
    description: `Complete your initial assessment for ${clinic.name} before your first visit: your details, medical history and dental history, in four short steps.`,
    path: "/assessment",
  });
}

export default async function AssessmentPage() {
  const { clinic } = await getSite();

  return (
    <section className="bg-canvas">
      <div className={`${CONTAINER} pt-10 pb-20 sm:pb-28 lg:pt-12`}>
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Initial Assessment", path: "/assessment" },
          ]}
        />
        <div className="mt-10 lg:mt-14">
          <AssessmentForm photo={CLINIC.reception} phone={clinic.phone} connected={siteConfig.formsConnected} />
        </div>
      </div>
    </section>
  );
}
