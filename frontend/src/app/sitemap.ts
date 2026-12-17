import type { MetadataRoute } from "next";
import { getSite } from "@/features/site/lib/clinic";
import { siteConfig } from "@/features/site/lib/site-config";

const STATIC_PATHS = ["/", "/about", "/services", "/our-dentists", "/ismile-resources", "/contact", "/book", "/assessment", "/privacy", "/terms", "/credits"];

// Lists the CRM's current services and dentists on every request; never built ahead of time.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { services, dentists } = await getSite();
  const paths = [...STATIC_PATHS, ...services.map((s) => `/services/${s.slug}`), ...dentists.map((d) => `/our-dentists/${d.slug}`)];
  return paths.map((path) => ({ url: `${siteConfig.url}${path}` }));
}
