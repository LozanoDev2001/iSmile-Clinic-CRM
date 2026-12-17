import type { MetadataRoute } from "next";
import { siteConfig } from "@/features/site/lib/site-config";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/login"] }, sitemap: `${siteConfig.url}/sitemap.xml`, host: siteConfig.url };
}
