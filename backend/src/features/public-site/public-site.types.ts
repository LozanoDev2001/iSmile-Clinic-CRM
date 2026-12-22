import type { OpeningHours } from "@backend/features/settings/settings.types";

/** Clinic details safe to publish; empty strings mean the clinic has not filled them in yet. */
export interface PublicClinic {
  name: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  hours: OpeningHours[];
}

export interface PublicCategory {
  key: string;
  slug: string;
  label: string;
}

/** A treatment as patients see it: never price, tax or HMO data. */
export interface PublicService {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  durationMinutes: number | null;
  /** CRM category key; empty for services not filed under a switched-on category. */
  categoryKey: string;
  categorySlug: string;
  categoryLabel: string;
  dentistSlugs: string[];
}

export interface PublicDentist {
  id: string;
  slug: string;
  name: string;
  /** Post-nominal letters, e.g. "DMD, FPPDSI". */
  credentials: string | null;
  /** Label from the clinic position list, e.g. "Head Dentist". */
  position: string | null;
  designation: string | null;
  specialty: string | null;
  education: string[];
  affiliations: string[];
  /** A validated data:image URL, or null when no photo was uploaded. */
  photo: string | null;
  treatmentAreas: string[];
  serviceSlugs: string[];
}

export interface PublicSiteData {
  clinic: PublicClinic;
  categories: PublicCategory[];
  services: PublicService[];
  dentists: PublicDentist[];
}
