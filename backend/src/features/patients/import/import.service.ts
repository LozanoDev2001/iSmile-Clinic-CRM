import "server-only";
import { Prisma } from "@backend/generated/prisma/client";
import { assertPermission, recordScope, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { patientInputSchema } from "../patient.schema";
import { patientsRepository } from "../patients.repository";
import type { PatientData } from "../patients.types";
import { cleanDate, cleanName, cleanSex, nameDobKey, phoneKey } from "./import.clean";
import { importPatientsSchema } from "./import.schema";
import type { ImportCheck, ImportOutcome, ImportPatientsInput, ImportRowResult, ImportRowStatus } from "./import.types";

// A large list writes many rows in one transaction; the default 5 s limit is too short.
const IMPORT_TIMEOUT_MS = 120_000;

type CheckedRow = ImportRowResult & { data: PatientData | null };

function blankPatient(assigneeId: string | null | undefined) {
  return {
    civilStatus: null,
    occupation: null,
    preferredChannel: null,
    primaryDentistId: assigneeId ?? null,
    payerId: null,
    hmoMemberNo: null,
    scPwdId: null,
    emergencyName: null,
    emergencyRelationship: null,
    emergencyPhone: null,
    // An old list is not proof of marketing consent.
    marketingOptIn: false,
  };
}

async function checkRows(user: AuthUser, input: ImportPatientsInput, tx: TransactionClient): Promise<CheckedRow[]> {
  const { rows } = importPatientsSchema.parse(input);
  const existing = await patientsRepository.identityKeys(user.clinicId, tx);
  const knownPhones = new Set(existing.map((p) => phoneKey(p.phone)).filter(Boolean));
  const knownNames = new Set(existing.map((p) => nameDobKey(p.fullName, p.dob)).filter(Boolean));
  const seenInFile = new Map<string, number>();
  const { assigneeId } = recordScope(user);

  return rows.map((raw, index) => {
    const row = index + 1;
    const fullName = cleanName(raw.fullName);
    const dob = cleanDate(raw.dob);
    const base = {
      row,
      fullName,
      phone: raw.phone.trim() || null,
      dob: dob || null,
      originalName: fullName !== raw.fullName.trim() ? raw.fullName.trim() : null,
    };
    const skip = (status: ImportRowStatus, reason: string): CheckedRow => ({
      ...base,
      status,
      reason,
      data: null,
    });

    if (!fullName) return skip("invalid", "No name");
    if (dob === null) return skip("invalid", `Birthday "${raw.dob.trim()}" can't be read`);
    const parsed = patientInputSchema.safeParse({
      ...blankPatient(assigneeId),
      fullName,
      dob,
      sex: cleanSex(raw.sex),
      phone: base.phone,
      email: raw.email.trim() || null,
      address: raw.address.trim() || null,
    });
    if (!parsed.success) return skip("invalid", parsed.error.issues[0]?.message ?? "Check this row");

    const keys = [phoneKey(parsed.data.phone), nameDobKey(fullName, parsed.data.dob)].filter((k): k is string => k !== null);
    if (knownPhones.has(phoneKey(parsed.data.phone))) return skip("duplicate", "Already a patient with this mobile");
    if (knownNames.has(nameDobKey(fullName, parsed.data.dob))) return skip("duplicate", "Already a patient with this name and birthday");
    const earlier = keys.map((k) => seenInFile.get(k)).find((r) => r !== undefined);
    if (earlier !== undefined) return skip("duplicate", `Same patient as row ${earlier}`);
    for (const key of keys) seenInFile.set(key, row);
    return { ...base, status: "ready", reason: "", data: parsed.data };
  });
}

function summarise(rows: CheckedRow[]): ImportCheck {
  const counts: Record<ImportRowStatus, number> = {
    ready: 0,
    duplicate: 0,
    invalid: 0,
  };
  for (const r of rows) counts[r.status]++;
  return { rows: rows.map((r) => ({ row: r.row, status: r.status, reason: r.reason, fullName: r.fullName, phone: r.phone, dob: r.dob, originalName: r.originalName })), counts };
}

/** Cleans the rows and reports which would be imported, without saving anything. */
export async function checkPatientImport(user: AuthUser, input: ImportPatientsInput): Promise<ImportCheck> {
  assertPermission(user, "patients.create");
  return summarise(await checkRows(user, input, prisma));
}

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/** Saves every ready row in one transaction; duplicates and unreadable rows are skipped. */
export async function importPatients(user: AuthUser, input: ImportPatientsInput): Promise<ImportOutcome> {
  assertPermission(user, "patients.create");

  const attempt = () =>
    prisma.$transaction(
      async (tx) => {
        const rows = await checkRows(user, input, tx);
        const ready = rows.filter((r): r is CheckedRow & { data: PatientData } => r.data !== null);
        if (!ready.length)
          throw Errors.validation({
            rows: ["No new patients to import. Every row is a duplicate or can't be read."],
          });
        let next = (await patientsRepository.maxPatientNumber(user.clinicId, tx)) + 1;
        for (const r of ready) {
          const patientNo = `P-${String(next++).padStart(4, "0")}`;
          const created = await patientsRepository.create(user.clinicId, patientNo, r.data, null, tx);
          await audit(
            {
              action: AUDIT_ACTIONS.PATIENT_CREATED,
              resourceType: "patient",
              resourceId: created.id,
              actorId: user.id,
              clinicId: user.clinicId,
              metadata: { patientNo, imported: true },
            },
            tx,
          );
        }
        return { imported: ready.length, skipped: rows.length - ready.length };
      },
      { timeout: IMPORT_TIMEOUT_MS },
    );

  // Someone adding a patient during the import can take the next number; retry once like createPatient.
  try {
    return await attempt();
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return attempt();
  }
}
