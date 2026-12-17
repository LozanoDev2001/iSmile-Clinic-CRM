import "server-only";
import { env } from "@backend/lib/env";
import type { SocialNetwork } from "@/features/site/components/layout/social-icon";

/**
 * Website details the CRM does not hold. Clinic name, phone, address, hours,
 * services and dentists come from the CRM; leave a value null until it is confirmed.
 */
export const siteConfig = {
  url: env.APP_URL.replace(/\/+$/, ""),
  email: null as string | null,
  social: [
    { label: "Facebook", href: "https://www.facebook.com/ISmiledentalhome/" },
    { label: "Instagram", href: "https://www.instagram.com/ismiledentalhome/" },
    { label: "YouTube", href: "https://www.youtube.com/@ismilefort1573" },
  ] as { label: SocialNetwork; href: string }[],
  /** Short notice in the bar above the header, e.g. a holiday schedule; null shows opening hours instead. */
  announcement: null as string | null,
  /** False until the booking and contact forms send to the CRM: submissions are only validated, never stored. */
  formsConnected: false,
} as const;
