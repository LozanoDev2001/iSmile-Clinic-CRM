import { z } from "zod";
import { Errors } from "@backend/lib/errors/app-error";

/** One entry of a clinic-configured list (specialties, treatment categories); the key never changes, so records keep pointing at it. */
export interface KeyedEntry {
  key: string;
  label: string;
  active: boolean;
}

const MAX_KEY_LENGTH = 40;
export const MAX_LABEL_LENGTH = 60;

export const entryKeySchema = z.string().regex(/^[a-z0-9_]{2,40}$/, "Invalid entry");

const storedListSchema = z.array(z.object({ key: entryKeySchema, label: z.string(), active: z.boolean() }));

/** What an editor sends: saved entries keep their key, new ones arrive without one. */
export const keyedListInputSchema = (noun: string, max: number) =>
  z
    .array(
      z.object({
        key: entryKeySchema.optional(),
        label: z.string().trim().min(2, `Name each ${noun}`).max(MAX_LABEL_LENGTH, `${noun[0].toUpperCase()}${noun.slice(1)} name is too long`),
        active: z.boolean(),
      }),
    )
    .max(max, `Keep the list to ${max} entries`)
    .refine((list) => new Set(list.map((e) => e.label.toLowerCase())).size === list.length, `Each ${noun} needs a different name`);

export type KeyedListInput = z.input<ReturnType<typeof keyedListInputSchema>>;

/** The stored list, or the defaults until the clinic saves its own. */
export function readKeyedList(stored: unknown, defaults: KeyedEntry[]): KeyedEntry[] {
  const parsed = storedListSchema.safeParse(stored);
  return parsed.success ? parsed.data : defaults;
}

function keyFor(label: string, taken: Set<string>): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, MAX_KEY_LENGTH - 3) || "entry";
  let key = base.length >= 2 ? base : `${base}_x`;
  for (let n = 2; taken.has(key); n++) key = `${base}_${n}`;
  taken.add(key);
  return key;
}

/** Applies an edit: saved entries can be renamed or switched off but never dropped, and new ones get a key from their label. */
export function mergeKeyedList(before: KeyedEntry[], entries: { key?: string; label: string; active: boolean }[], field: string): KeyedEntry[] {
  const known = new Set(before.map((e) => e.key));
  if (entries.some((e) => e.key && !known.has(e.key))) throw Errors.validation({ [field]: ["This list is out of date. Reload and try again."] });
  const kept = new Set(entries.flatMap((e) => (e.key ? [e.key] : [])));
  if (before.some((e) => !kept.has(e.key))) {
    throw Errors.validation({ [field]: ["Switch an entry off instead of removing it."] }, "Switch an entry off instead of removing it; records may still use it.");
  }
  const taken = new Set(known);
  return entries.map((e) => ({ key: e.key ?? keyFor(e.label, taken), label: e.label, active: e.active }));
}
