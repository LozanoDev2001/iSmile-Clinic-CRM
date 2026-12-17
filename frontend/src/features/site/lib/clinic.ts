import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getPublicSiteData } from "@backend/features/public-site/public-site.service";

/** The clinic's public data, loaded once per render. */
export const getSite = cache(async () => {
  const clinicId = process.env.SITE_CLINIC_ID;
  if (!clinicId) throw new Error("SITE_CLINIC_ID is not set: add the clinic's id to the shared .env file.");
  return getPublicSiteData(clinicId);
});

export async function getServiceOr404(slug: string) {
  const site = await getSite();
  const service = site.services.find((s) => s.slug === slug);
  if (!service) notFound();
  return { site, service };
}

export async function getDentistOr404(slug: string) {
  const site = await getSite();
  const dentist = site.dentists.find((d) => d.slug === slug);
  if (!dentist) notFound();
  return { site, dentist };
}
