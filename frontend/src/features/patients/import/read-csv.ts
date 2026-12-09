import { IMPORT_CELL_MAX } from "@backend/features/patients/import/import.schema";
import type { ImportRowInput } from "@backend/features/patients/import/import.types";

const DELIMITERS = [",", ";", "\t"] as const;

/** Picks the delimiter that splits the header line into the most columns. */
function detectDelimiter(firstLine: string) {
  return DELIMITERS.reduce((best, d) => (firstLine.split(d).length > firstLine.split(best).length ? d : best), DELIMITERS[0]);
}

/** RFC 4180 CSV: quoted cells may hold delimiters, line breaks and doubled quotes. Blank lines are dropped. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  const delimiter = detectDelimiter(source.split(/\r?\n/, 1)[0] ?? "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim())) rows.push(row);
    row = [];
    cell = "";
  };

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") endRow();
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) endRow();
  return rows;
}

/** Columns the clinic can match; a full name can also be built from first and last name columns. */
export const COLUMN_FIELDS = [
  {
    key: "fullName",
    label: "Full name",
    pattern: /^(full\s*)?name$|patient\s*name|pangalan|^patient$/i,
  },
  { key: "firstName", label: "First name", pattern: /first|given/i },
  { key: "lastName", label: "Last name", pattern: /last|surname|family/i },
  {
    key: "phone",
    label: "Mobile",
    pattern: /mobile|phone|cell|contact\s*(no|number)|tel/i,
  },
  { key: "email", label: "Email", pattern: /e-?mail/i },
  { key: "dob", label: "Birthday", pattern: /birth|dob|bday|kaarawan/i },
  { key: "sex", label: "Sex", pattern: /^sex$|gender|kasarian/i },
  { key: "address", label: "Address", pattern: /address|tirahan|city/i },
] as const;

export type ColumnField = (typeof COLUMN_FIELDS)[number]["key"];
/** Column index per field; -1 when the file has no such column. */
export type ColumnMap = Record<ColumnField, number>;

export function guessColumns(header: string[]): ColumnMap {
  const taken = new Set<number>();
  const map: ColumnMap = {
    fullName: -1,
    firstName: -1,
    lastName: -1,
    phone: -1,
    email: -1,
    dob: -1,
    sex: -1,
    address: -1,
  };
  for (const field of COLUMN_FIELDS) {
    const index = header.findIndex((h, i) => !taken.has(i) && field.pattern.test(h.trim()));
    map[field.key] = index;
    if (index >= 0) taken.add(index);
  }
  return map;
}

export function toImportRows(body: string[][], map: ColumnMap): ImportRowInput[] {
  const at = (row: string[], index: number) => (index >= 0 ? (row[index] ?? "").trim().slice(0, IMPORT_CELL_MAX) : "");
  return body.map((row) => ({
    fullName: at(row, map.fullName) || [at(row, map.firstName), at(row, map.lastName)].filter(Boolean).join(" "),
    phone: at(row, map.phone),
    email: at(row, map.email),
    dob: at(row, map.dob),
    sex: at(row, map.sex),
    address: at(row, map.address),
  }));
}
