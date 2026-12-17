import { readKeyedList } from "@backend/lib/keyed-list";
import { DEFAULT_SPECIALTIES, type Specialty } from "./providers.types";

/** The clinic's specialty list from clinics.settings, or the starting list until one is saved. */
export const specialtiesFrom = (settings: unknown): Specialty[] =>
  readKeyedList((settings as { clinical?: { specialties?: unknown } } | null)?.clinical?.specialties, DEFAULT_SPECIALTIES);
