import "server-only";
import { NCR_REGION } from "./city";
import data from "./ph-localities.json";

/** A Philippine city or municipality, keyed by its 10-digit PSGC code. */
export interface Locality {
  psgc: string;
  name: string;
  province: string;
  region: string;
  regionName: string;
  inside: boolean;
  lon: number;
  lat: number;
}

const REGIONS: Record<string, string> = data.regions;

export const LOCALITIES: Locality[] = data.localities.map(([psgc, name, province, region, lon, lat]) => ({
  psgc: String(psgc),
  name: String(name),
  province: String(province),
  region: String(region),
  regionName: REGIONS[String(region)] ?? "",
  inside: region === NCR_REGION,
  lon: Number(lon),
  lat: Number(lat),
}));

const BY_PSGC = new Map(LOCALITIES.map((l) => [l.psgc, l]));
const METRO_BY_NAME = new Map(LOCALITIES.filter((l) => l.inside).map((l) => [l.name, l]));

export const findLocality = (psgc: string | null | undefined) => (psgc ? (BY_PSGC.get(psgc) ?? null) : null);

/** Where a contact lives: its PSGC code first, else an older Metro Manila name; null for no city or one outside Metro Manila never named. */
export const localityOf = (contact: { city: string | null; cityPsgc: string | null }) =>
  findLocality(contact.cityPsgc) ?? (contact.city ? (METRO_BY_NAME.get(contact.city) ?? null) : null);

/** Contact columns for a chosen city, keeping its PSGC code in step for the map; not given leaves both as they are. */
export function contactCityData(city: string | null | undefined) {
  if (city === undefined) return {};
  return { city, cityPsgc: (city && METRO_BY_NAME.get(city)?.psgc) || null };
}
