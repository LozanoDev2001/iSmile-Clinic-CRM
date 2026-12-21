import { z } from "zod";

export const NCR_REGION = "1300000000";

/** The 16 cities and 1 municipality of Metro Manila, then anywhere else. */
export const METRO_MANILA_CITIES = [
  "Caloocan",
  "Las Piñas",
  "Makati",
  "Malabon",
  "Mandaluyong",
  "Manila",
  "Marikina",
  "Muntinlupa",
  "Navotas",
  "Parañaque",
  "Pasay",
  "Pasig",
  "Pateros",
  "Quezon City",
  "San Juan",
  "Taguig",
  "Valenzuela",
] as const;
export const OUTSIDE_METRO_MANILA = "Outside Metro Manila";
export const CITY_OPTIONS = [...METRO_MANILA_CITIES, OUTSIDE_METRO_MANILA] as const;

/** A city from the list; blank clears it, and leaving the field out keeps what is stored. */
export const optionalCity = z
  .union([z.enum(CITY_OPTIONS, "Choose a city from the list"), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v === undefined ? undefined : v || null));
