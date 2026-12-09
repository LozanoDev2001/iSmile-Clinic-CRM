import "server-only";
import { assertPermission, recordScope, type AuthUser } from "@backend/lib/authorization";
import { Errors } from "@backend/lib/errors/app-error";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import { prisma } from "@backend/lib/prisma";
import { patientIdSchema } from "@backend/features/patients/patient.schema";
import { patientsRepository } from "@backend/features/patients/patients.repository";
import { dentalChartRepository } from "./dental-chart.repository";
import { endFindingSchema, findingInputSchema, toothSchema, type Condition, type EndReason, type FindingStatus } from "./dental-chart.schema";
import type { Surface } from "./teeth";
import type { DentalChartData, FindingInput, ToothDetail, ToothMark, ToothState, ToothSummary } from "./dental-chart.types";

const parseSurfaces = (value: string | null) => (value ? (value.split(",") as Surface[]) : []);

/** Reads what a plan item's service does to the tooth from its name. */
function conditionFromService(name: string): ToothMark["condition"] {
  if (/extract/i.test(name)) return "extracted";
  if (/root canal|endodon/i.test(name)) return "root_canal";
  if (/implant/i.test(name)) return "implant";
  if (/crown|pfm|zirconia/i.test(name)) return "crown";
  if (/filling|restoration|composite/i.test(name)) return "filling";
  return "treated";
}

const has = (marks: ToothMark[], conditions: ToothMark["condition"][], test: (m: ToothMark) => boolean = () => true) => marks.some((m) => conditions.includes(m.condition) && test(m));

/** The colour a tooth gets: gone beats planned work, planned beats open problems, then the strongest restoration. */
export function toothState(marks: ToothMark[]): ToothState {
  if (has(marks, ["extracted", "missing"], (m) => m.status !== "planned")) return "extracted";
  if (marks.some((m) => m.status === "planned")) return "planned";
  if (has(marks, ["caries", "fracture"])) return "attention";
  if (has(marks, ["crown"])) return "crown";
  if (has(marks, ["implant"])) return "implant";
  return marks.length ? "treated" : "healthy";
}

const summarize = (marks: ToothMark[]): ToothSummary => ({
  state: toothState(marks),
  marks,
});

/** Builds the chart from open findings and charted plan items. Callers check access first. */
function buildChart(
  findings: {
    tooth: string;
    condition: string;
    status: string;
    surfaces: string | null;
  }[],
  items: {
    toothCode: string | null;
    encounterId: string | null;
    service: { name: string };
  }[],
): DentalChartData {
  const marks = new Map<string, ToothMark[]>();
  const add = (tooth: string, mark: ToothMark) => marks.set(tooth, [...(marks.get(tooth) ?? []), mark]);
  for (const f of findings)
    add(f.tooth, {
      condition: f.condition as Condition,
      status: f.status as FindingStatus,
      surfaces: parseSurfaces(f.surfaces),
      label: null,
    });
  for (const i of items) {
    if (i.toothCode)
      add(i.toothCode, {
        condition: conditionFromService(i.service.name),
        status: i.encounterId ? "completed" : "planned",
        surfaces: [],
        label: i.service.name,
      });
  }
  return Object.fromEntries([...marks].map(([tooth, m]) => [tooth, summarize(m)]));
}

export async function chartForPatient(patientId: string): Promise<DentalChartData> {
  const [findings, items] = await dentalChartRepository.chartSources(patientId);
  return buildChart(findings, items);
}

/** The patient, when the user may see their record; otherwise not found. */
async function scopedPatient(user: AuthUser, rawPatientId: unknown) {
  const patientId = patientIdSchema.parse(rawPatientId);
  const patient = await patientsRepository.findById(recordScope(user), patientId, { includeMedical: false });
  if (!patient) throw Errors.notFound("patient");
  return patient;
}

export async function getToothDetail(user: AuthUser, rawPatientId: unknown, rawTooth: unknown): Promise<ToothDetail> {
  assertPermission(user, "treatments.read");
  const patient = await scopedPatient(user, rawPatientId);
  const tooth = toothSchema.parse(rawTooth);
  const [findings, items, files] = await dentalChartRepository.toothRecords(user.clinicId, patient.id, tooth);
  const open = findings.filter((f) => !f.endedAt);
  return {
    tooth,
    summary: buildChart(
      open.map((f) => ({ ...f, tooth })),
      items.map((i) => ({
        toothCode: tooth,
        encounterId: i.encounter ? "done" : null,
        service: i.service,
      })),
    )[tooth] ?? { state: "healthy", marks: [] },
    findings: findings.map((f) => ({
      id: f.id,
      condition: f.condition as Condition,
      status: f.status as FindingStatus,
      surfaces: parseSurfaces(f.surfaces),
      diagnosis: f.diagnosis,
      notes: f.notes,
      recordedBy: f.recordedBy?.fullName ?? null,
      recordedAt: f.recordedAt,
      endedAt: f.endedAt,
      endedBy: f.endedBy?.fullName ?? null,
      endReason: f.endReason as EndReason | null,
    })),
    treatments: items.map((i) => ({
      id: i.id,
      service: i.service.name,
      done: !!i.encounter,
      doneAt: i.encounter?.occurredAt ?? null,
      dentist: i.encounter?.dentist?.fullName ?? null,
    })),
    files: files.map((f) => ({
      id: f.id,
      filename: f.filename,
      mimeType: f.mimeType,
      uploadedAt: f.uploadedAt,
      uploadedBy: f.uploadedBy?.fullName ?? null,
    })),
  };
}

export async function recordFinding(user: AuthUser, rawPatientId: unknown, input: FindingInput): Promise<{ id: string }> {
  assertPermission(user, "treatments.update");
  const patient = await scopedPatient(user, rawPatientId);
  const data = findingInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const row = await dentalChartRepository.create(
      {
        clinicId: user.clinicId,
        patientId: patient.id,
        ...data,
        surfaces: data.surfaces.join(",") || null,
        recordedById: user.id,
      },
      tx,
    );
    // Identifiers and codes only: clinical notes stay out of the audit log.
    await audit(
      {
        action: AUDIT_ACTIONS.TOOTH_FINDING_RECORDED,
        resourceType: "tooth_finding",
        resourceId: row.id,
        actorId: user.id,
        clinicId: user.clinicId,
        metadata: {
          patientId: patient.id,
          tooth: data.tooth,
          condition: data.condition,
          status: data.status,
        },
      },
      tx,
    );
    return row;
  });
}

/** Closes an open finding. Marking planned work done also records the completed treatment. */
export async function endFinding(user: AuthUser, rawPatientId: unknown, input: { findingId: string; reason: EndReason }): Promise<void> {
  assertPermission(user, "treatments.update");
  const patient = await scopedPatient(user, rawPatientId);
  const { findingId, reason } = endFindingSchema.parse(input);
  await prisma.$transaction(async (tx) => {
    const finding = await dentalChartRepository.findOpen(user.clinicId, patient.id, findingId, tx);
    if (!finding) throw Errors.conflict("This finding was already closed or no longer exists. Refresh to see the latest chart.");
    if (reason === "completed" && finding.status !== "planned")
      throw Errors.validation({
        reason: ["Only planned work can be marked done."],
      });
    if (reason === "resolved" && finding.status === "planned")
      throw Errors.validation({
        reason: ["Planned work is marked done, not resolved."],
      });
    if (!(await dentalChartRepository.end(finding.id, user.id, reason, tx))) throw Errors.conflict("Someone else just updated this finding. Refresh to see the latest chart.");
    if (reason === "completed") {
      const { tooth, condition, surfaces, diagnosis, notes } = finding;
      await dentalChartRepository.create(
        {
          clinicId: user.clinicId,
          patientId: patient.id,
          tooth,
          condition: condition as Condition,
          status: "completed",
          surfaces,
          diagnosis,
          notes,
          recordedById: user.id,
        },
        tx,
      );
    }
    await audit(
      {
        action: AUDIT_ACTIONS.TOOTH_FINDING_ENDED,
        resourceType: "tooth_finding",
        resourceId: finding.id,
        actorId: user.id,
        clinicId: user.clinicId,
        metadata: { patientId: patient.id, tooth: finding.tooth, reason },
      },
      tx,
    );
  });
}
