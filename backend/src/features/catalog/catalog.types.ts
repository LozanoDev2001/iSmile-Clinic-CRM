import type { z } from "zod";
import type { KeyedEntry } from "@backend/lib/keyed-list";
import type { SERVICE_KINDS, TAX_CLASSES, serviceInputSchema, treatmentSearchSchema } from "./catalog.schema";

export type ServiceKind = (typeof SERVICE_KINDS)[number];
export type TaxClass = (typeof TAX_CLASSES)[number];
export type ServiceInput = z.input<typeof serviceInputSchema>;

export const SERVICE_KIND_LABELS: Record<ServiceKind, string> = {
  service: "Dental service",
  medicine: "Medicine",
  product: "Dental product",
};

/** A stored kind as a known type; anything unrecognised is treated as a product, which is never booked. */
export const toServiceKind = (kind: string): ServiceKind => (kind === "service" || kind === "medicine" ? kind : "product");

export const TAX_CLASS_LABELS: Record<TaxClass, string> = {
  vatable: "VAT-able",
  vat_exempt: "VAT-exempt",
};

export interface CatalogService {
  id: string;
  code: string;
  name: string;
  description: string | null;
  /** In pesos; includes VAT for VAT-able items when the clinic is VAT-registered. */
  price: number;
  kind: ServiceKind;
  taxClass: TaxClass;
  hmoCoverable: boolean;
  /** Usual booking length for dental services; null for medicines and products. */
  durationMinutes: number | null;
  /** Key from the clinic's treatment categories; null = uncategorized. */
  categoryKey: string | null;
  /** Offered when booking appointments. */
  bookable: boolean;
  /** Inactive items stay for history but are not offered anywhere. */
  active: boolean;
}

/** Starting list until the clinic saves its own; "Uncategorized" is not an entry but the place for anything not filed under one. */
export const DEFAULT_TREATMENT_CATEGORIES: KeyedEntry[] = [
  { key: "consultation_examination", label: "Consultation & Examination", active: true },
  { key: "preventive_dentistry", label: "Preventive Dentistry", active: true },
  { key: "restorative_dentistry", label: "Restorative Dentistry", active: true },
  { key: "cosmetic_dentistry", label: "Cosmetic Dentistry", active: true },
  { key: "orthodontics", label: "Orthodontics", active: true },
  { key: "endodontics", label: "Endodontics", active: true },
  { key: "periodontics", label: "Periodontics", active: true },
  { key: "prosthodontics", label: "Prosthodontics", active: true },
  { key: "pediatric_dentistry", label: "Pediatric Dentistry", active: true },
  { key: "oral_surgery", label: "Oral Surgery", active: true },
  { key: "implant_dentistry", label: "Implant Dentistry", active: true },
  { key: "diagnostics", label: "Diagnostics & Imaging", active: true },
  { key: "other_dental_services", label: "Other Dental Services", active: true },
];

/** A service as the Services table and its edit dialog need it: no price, tax or HMO fields. */
export type ServiceListing = Pick<CatalogService, "id" | "name" | "description" | "kind" | "durationMinutes" | "categoryKey" | "bookable" | "active">;

export interface ServicesTableRow extends ServiceListing {
  /** Names of the dentists explicitly assigned to the service. */
  dentists: string[];
}

export interface ServicesTable {
  categories: KeyedEntry[];
  services: ServicesTableRow[];
}

export type TreatmentSearchInput = z.input<typeof treatmentSearchSchema>;

export interface TreatmentCategoryTab {
  /** A category key, or "uncategorized". */
  key: string;
  label: string;
  count: number;
}

export interface TreatmentPage {
  items: { id: string; name: string }[];
  hasMore: boolean;
}
