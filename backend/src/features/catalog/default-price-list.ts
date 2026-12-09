import type { ServiceKind } from "./catalog.types";

export interface DefaultService {
  code: string;
  name: string;
  kind: ServiceKind;
  hmoCoverable: boolean;
  durationMinutes: number | null;
  /** VAT-inclusive peso price, as charged to the patient. */
  price: number;
  /** Suggested category; the restore never overwrites a category staff chose. */
  categoryKey: string | null;
}

const service = (code: string, name: string, hmoCoverable: boolean, durationMinutes: number, price: number, categoryKey: string): DefaultService => ({
  code,
  name,
  kind: "service",
  hmoCoverable,
  durationMinutes,
  price,
  categoryKey,
});
const item = (kind: "medicine" | "product", code: string, name: string, price: number): DefaultService => ({ code, name, kind, hmoCoverable: false, durationMinutes: null, price, categoryKey: null });

/** The clinic's standard price list (from the iSmile demo); "Restore the default price list" and the seed both use it. */
export const DEFAULT_PRICE_LIST: readonly DefaultService[] = [
  service("CONS", "Consultation and oral examination", true, 30, 500, "consultation_examination"),
  service("PROPH", "Oral prophylaxis (cleaning)", true, 60, 1300, "preventive_dentistry"),
  service("PPROPH", "Pediatric oral prophylaxis", true, 60, 1500, "pediatric_dentistry"),
  service("FLUOR", "Fluoride varnish application", true, 30, 800, "preventive_dentistry"),
  service("SEAL", "Pit and fissure sealant", true, 30, 700, "preventive_dentistry"),
  service("FIL1", "Composite restoration, 1 surface", true, 60, 1500, "restorative_dentistry"),
  service("FIL2", "Composite restoration, 2 surfaces", true, 60, 2200, "restorative_dentistry"),
  service("EXT", "Simple extraction", true, 60, 1200, "oral_surgery"),
  service("SXT", "Surgical extraction, impacted tooth", false, 90, 9000, "oral_surgery"),
  service("RCT", "Root canal treatment, molar", false, 90, 14000, "endodontics"),
  service("PFM", "Porcelain-fused-to-metal crown", false, 90, 14500, "prosthodontics"),
  service("PAX", "Periapical X-ray", true, 15, 500, "diagnostics"),
  service("PANO", "Panoramic X-ray", false, 15, 1500, "diagnostics"),
  service("EMER", "Emergency consultation", true, 30, 1000, "consultation_examination"),
  service("OCON", "Orthodontic consultation and records", false, 60, 800, "orthodontics"),
  service("OADJ", "Orthodontic treatment, monthly adjustment", false, 30, 3500, "orthodontics"),
  service("ALN", "Clear aligner treatment, monthly", false, 30, 5000, "orthodontics"),
  service("RET", "Orthodontic retainer, per arch", false, 30, 6500, "orthodontics"),
  service("WHT", "In-office teeth whitening", false, 90, 12000, "cosmetic_dentistry"),
  service("VEN", "Porcelain veneer, per unit", false, 120, 15000, "cosmetic_dentistry"),
  item("medicine", "MED", "Prescribed medicine, pain relief", 450),
  item("medicine", "ABX", "Prescribed medicine, antibiotic course", 1000),
  item("product", "KIT", "Post-surgery aftercare kit", 560),
  item("product", "OCK", "iSmile oral care kit", 280),
];

/** A suggested dental service, added inactive at ₱0 with no dentists until an administrator prices, assigns and switches it on. */
export interface DraftService {
  code: string;
  name: string;
  categoryKey: string;
  durationMinutes: number;
}

const draft = (categoryKey: string, durationMinutes: number, names: string[]): DraftService[] =>
  names.map((name) => ({ code: `DEF-${name.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "")}`.slice(0, 60), name, categoryKey, durationMinutes }));

export const DEFAULT_DRAFT_SERVICES: readonly DraftService[] = [
  ...draft("consultation_examination", 30, ["Initial dental consultation", "Comprehensive oral examination", "Follow-up consultation", "Emergency dental consultation"]),
  ...draft("preventive_dentistry", 45, ["Oral prophylaxis (cleaning)", "Fluoride application", "Pit and fissure sealants"]),
  ...draft("restorative_dentistry", 60, ["Composite filling", "Temporary filling", "Tooth restoration"]),
  ...draft("cosmetic_dentistry", 60, ["Teeth whitening", "Composite veneers", "Porcelain veneers", "Dental bonding"]),
  ...draft("orthodontics", 60, ["Metal braces installation", "Ceramic braces installation", "Clear aligners", "Braces adjustment", "Braces removal", "Retainers"]),
  ...draft("endodontics", 90, ["Root canal treatment", "Root canal retreatment"]),
  ...draft("periodontics", 60, ["Deep cleaning", "Scaling and root planing", "Gum treatment", "Gum surgery"]),
  ...draft("prosthodontics", 60, ["Dental crowns", "Dental bridges", "Complete dentures", "Partial dentures", "Denture repair"]),
  ...draft("pediatric_dentistry", 45, ["Pediatric dental consultation", "Pulpotomy", "Pulpectomy", "Pediatric dental crowns", "Space maintainers"]),
  ...draft("oral_surgery", 60, ["Simple tooth extraction", "Surgical tooth extraction", "Impacted wisdom tooth removal"]),
  ...draft("implant_dentistry", 60, ["Dental implant consultation", "Dental implant placement", "Implant-supported crown", "Bone grafting"]),
  ...draft("diagnostics", 15, ["Periapical X-ray", "Panoramic X-ray", "Bitewing X-ray", "CBCT scan"]),
];
