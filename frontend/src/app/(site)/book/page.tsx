import type { Metadata } from "next";
import { Suspense } from "react";
import { clinicToday } from "@backend/config/clinic";
import { Breadcrumbs } from "@/features/site/components/ui/breadcrumbs";
import { CONTAINER } from "@/features/site/components/ui/section";
import { BookingForm } from "@/features/site/forms/booking-form";
import { getSite } from "@/features/site/lib/clinic";
import { hasOpeningHours, mapsSearchUrl } from "@/features/site/lib/format";
import { pageMetadata } from "@/features/site/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { clinic } = await getSite();
  return pageMetadata({
    title: "Book an Appointment",
    description: `Request a dental appointment at ${clinic.name} online. Choose your treatment, preferred dentist, date and time, and our team will contact you to confirm.`,
    path: "/book",
  });
}

export default async function BookPage() {
  const { clinic, categories, services, dentists } = await getSite();
  const serviceGroups = categories.map((c) => ({
    label: c.label,
    services: services.filter((s) => s.categorySlug === c.slug).map((s) => ({ slug: s.slug, name: s.name, dentistSlugs: s.dentistSlugs })),
  }));
  const closedDays = hasOpeningHours(clinic.hours) ? clinic.hours.filter((h) => h.closed).map((h) => h.day) : [];
  const directions = clinic.address ? mapsSearchUrl(`${clinic.name}, ${clinic.address}`) : "";

  return (
    <section aria-labelledby="book-title" className="bg-canvas">
      <div className={`${CONTAINER} pt-10 pb-20 sm:pb-28 lg:pt-12`}>
        <Breadcrumbs
          items={[
            { name: "Home", path: "/" },
            { name: "Book an Appointment", path: "/book" },
          ]}
        />
        <h1 id="book-title" className="sr-only">
          Book an Appointment
        </h1>

        <div className="hero-step mt-10 lg:mt-14 [--reveal-from:none]">
          <Suspense>
            <BookingForm
              serviceGroups={serviceGroups}
              dentists={dentists.map((d) => ({ slug: d.slug, name: d.name }))}
              today={clinicToday()}
              closedDays={closedDays}
              clinic={{ phone: clinic.phone, address: clinic.address, directions }}
            />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
