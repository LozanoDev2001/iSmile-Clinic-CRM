/** FDI tooth anatomy shared by validation and the chart. Pure data, safe on the client. */

const quadrant = (q: number, count: number) => Array.from({ length: count }, (_, i) => `${q}${i + 1}`);
const fromMidline = (q: number, count: number) => quadrant(q, count);
const toMidline = (q: number, count: number) => quadrant(q, count).reverse();

// Chart rows, drawn from the patient's right (viewer's left) to the patient's left.
export const PERMANENT_UPPER = [...toMidline(1, 8), ...fromMidline(2, 8)];
export const PERMANENT_LOWER = [...toMidline(4, 8), ...fromMidline(3, 8)];
export const PRIMARY_UPPER = [...toMidline(5, 5), ...fromMidline(6, 5)];
export const PRIMARY_LOWER = [...toMidline(8, 5), ...fromMidline(7, 5)];

export const ALL_TEETH = [...PERMANENT_UPPER, ...PERMANENT_LOWER, ...PRIMARY_UPPER, ...PRIMARY_LOWER] as const;
const TOOTH_SET = new Set<string>(ALL_TEETH);
export const isTooth = (value: string) => TOOTH_SET.has(value);

export const DENTITIONS = ["permanent", "mixed", "primary"] as const;
export type Dentition = (typeof DENTITIONS)[number];

const PRIMARY_UNTIL_AGE = 6;
const MIXED_UNTIL_AGE = 13;

/** Primary teeth under 6, mixed from 6 to 12, permanent from 13 or when the age is unknown. */
export function dentitionForAge(age: number | null): Dentition {
  if (age === null) return "permanent";
  if (age < PRIMARY_UNTIL_AGE) return "primary";
  return age < MIXED_UNTIL_AGE ? "mixed" : "permanent";
}

export const SURFACES = ["mesial", "distal", "occlusal", "incisal", "buccal", "labial", "lingual", "palatal"] as const;
export type Surface = (typeof SURFACES)[number];

export type ToothKind = "incisor" | "canine" | "premolar" | "molar";

const q = (tooth: string) => Number(tooth[0]);
/** Place in the quadrant, 1 (central incisor) to 8 (third molar). */
export const position = (tooth: string) => Number(tooth[1]);

export const isPrimary = (tooth: string) => q(tooth) >= 5;
export const isUpper = (tooth: string) => [1, 2, 5, 6].includes(q(tooth));
/** Patient's right side, which the chart draws on the viewer's left. */
export const isPatientRight = (tooth: string) => [1, 4, 5, 8].includes(q(tooth));

export function toothKind(tooth: string): ToothKind {
  const p = position(tooth);
  if (p <= 2) return "incisor";
  if (p === 3) return "canine";
  // Primary teeth have no premolars: positions 4 and 5 are molars.
  if (isPrimary(tooth)) return "molar";
  return p <= 5 ? "premolar" : "molar";
}

const isAnterior = (tooth: string) => position(tooth) <= 3;

/** The five surfaces that apply to a tooth, in M, D, occlusal/incisal, facial, oral order. */
export function surfacesFor(tooth: string): Surface[] {
  return ["mesial", "distal", isAnterior(tooth) ? "incisal" : "occlusal", isAnterior(tooth) ? "labial" : "buccal", isUpper(tooth) ? "palatal" : "lingual"];
}

const PERMANENT_NAMES = ["Central incisor", "Lateral incisor", "Canine", "First premolar", "Second premolar", "First molar", "Second molar", "Third molar"];
const PRIMARY_NAMES = ["Central incisor", "Lateral incisor", "Canine", "First molar", "Second molar"];
const QUADRANT_NAMES = ["Upper right", "Upper left", "Lower left", "Lower right"];

export const toothName = (tooth: string) => (isPrimary(tooth) ? PRIMARY_NAMES : PERMANENT_NAMES)[position(tooth) - 1];
export const quadrantName = (tooth: string) => QUADRANT_NAMES[(q(tooth) - 1) % 4];
