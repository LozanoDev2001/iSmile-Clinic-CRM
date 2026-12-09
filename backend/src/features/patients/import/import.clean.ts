/** Clean-up rules for patient lists exported from old clinic systems. Pure functions, shared by the check and the import. */

const MONTH_DAY_MAX = 12;
const PHONE_KEY_DIGITS = 10;

/** Collapses spaces; rewrites ALL-CAPS or all-lowercase names in title case. */
export function cleanName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name !== name.toUpperCase() && name !== name.toLowerCase()) return name;
  return name.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase());
}

/** ISO or slash/dot/dash dates, month-first when ambiguous (PH convention); "" when empty, null when unreadable. */
export function cleanDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "";
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(value);
  const local = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(value);
  let year: number, month: number, day: number;
  if (iso) [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (local) {
    const [a, b] = [Number(local[1]), Number(local[2])];
    year = Number(local[3]);
    [month, day] = a > MONTH_DAY_MAX ? [b, a] : [a, b];
  } else return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

/** Maps common spellings (including Filipino) to the stored values; "" when unknown. */
export function cleanSex(raw: string): "female" | "male" | "" {
  const value = raw.trim().toLowerCase();
  if (["f", "female", "babae", "woman"].includes(value)) return "female";
  if (["m", "male", "lalaki", "man"].includes(value)) return "male";
  return "";
}

/** Last 10 digits, so 0917…, +63 917… and 63917… match as one number. */
export function phoneKey(phone: string | null): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= PHONE_KEY_DIGITS ? digits.slice(-PHONE_KEY_DIGITS) : null;
}

export function nameDobKey(fullName: string, dob: string | null): string | null {
  return dob ? `${fullName.toLowerCase()}|${dob}` : null;
}
