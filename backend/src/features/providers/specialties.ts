import { readKeyedList } from "@backend/lib/keyed-list";
import { DEFAULT_POSITIONS, DEFAULT_SPECIALTIES, type Specialty } from "./providers.types";

type ClinicalSettings = { clinical?: { specialties?: unknown; positions?: unknown } } | null;

/** The clinic's specialty list from clinics.settings, or the starting list until one is saved. */
export const specialtiesFrom = (settings: unknown): Specialty[] => readKeyedList((settings as ClinicalSettings)?.clinical?.specialties, DEFAULT_SPECIALTIES);

/** The clinic's position list (Head Dentist, Consultant…), or the starting list until one is saved. */
export const positionsFrom = (settings: unknown): Specialty[] => readKeyedList((settings as ClinicalSettings)?.clinical?.positions, DEFAULT_POSITIONS);
