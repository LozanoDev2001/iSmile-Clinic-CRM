import "server-only";
import { ASSIGNED_RECORDS_ONLY_ROLES, isPermission, type Permission, type Role } from "@backend/config/permissions";
import { scopeWhere as appointmentScope } from "@backend/features/appointments/appointments.repository";
import { scopeWhere as conversationScope } from "@backend/features/messaging/messaging.repository";
import { scopeWhere as patientScope } from "@backend/features/patients/patients.repository";
import type { RecordScope } from "@backend/lib/authorization";
import { prisma, type TransactionClient } from "@backend/lib/prisma";

/** Who is looking: a signed-in user, or a recipient being checked before delivery or email. */
export interface Viewer {
  id: string;
  clinicId: string;
  role: Role;
  permissions: readonly Permission[];
}

/** The columns that decide whether a notification may be shown. */
export interface GatedRow {
  id: string;
  recipientId: string;
  clinicId: string;
  requiredPermission: string | null;
  entityType: string | null;
  entityId: string | null;
  assigneeBound: boolean;
}

export const ENTITY_TYPES = ["invoice", "lead", "appointment", "conversation", "user", "installment"] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

const scopeOf = (viewer: Viewer): RecordScope => ({
  clinicId: viewer.clinicId,
  assigneeId: ASSIGNED_RECORDS_ONLY_ROLES.includes(viewer.role) ? viewer.id : undefined,
});

/** IDs of `ids` the viewer can open right now, using the same scope rules as the screens that show them. */
async function reachable(viewer: Viewer, type: EntityType, ids: string[], bound: boolean, tx: TransactionClient): Promise<Set<string>> {
  const scope = scopeOf(viewer);
  const pick = (rows: { id: string }[]) => new Set(rows.map((r) => r.id));
  const mine = { id: { in: ids } };
  switch (type) {
    case "invoice":
      return pick(await tx.invoice.findMany({ where: { ...mine, clinicId: scope.clinicId, ...(scope.assigneeId ? { dentistId: scope.assigneeId } : {}) }, select: { id: true } }));
    case "lead":
      return pick(await tx.lead.findMany({ where: { ...mine, clinicId: scope.clinicId, ...(bound ? { assignedToId: viewer.id, status: "open" } : {}) }, select: { id: true } }));
    case "appointment":
      return pick(await tx.appointment.findMany({ where: { AND: [appointmentScope(scope), mine, bound ? { dentistId: viewer.id } : {}] }, select: { id: true } }));
    case "conversation":
      return pick(await tx.conversation.findMany({ where: { AND: [conversationScope(scope), mine, bound ? { assignedToId: viewer.id } : {}] }, select: { id: true } }));
    case "user":
      return pick(await tx.user.findMany({ where: { ...mine, clinicId: scope.clinicId }, select: { id: true } }));
    case "installment":
      return pick(await tx.paymentInstallment.findMany({ where: { ...mine, status: "due", plan: { clinicId: scope.clinicId, patient: patientScope(scope) } }, select: { id: true } }));
  }
}

/**
 * The rows of `rows` the viewer may see right now: their own, in their clinic, still holding the
 * permission the notice needs, and (for notices about a record) still able to open that record.
 * Anything else is hidden, so losing access or a reassignment takes a notice out of the list,
 * the count, the stream and email alike.
 */
export async function visibleRowIds(viewer: Viewer, rows: GatedRow[], tx: TransactionClient = prisma): Promise<Set<string>> {
  const allowed = rows.filter(
    (r) => r.recipientId === viewer.id && r.clinicId === viewer.clinicId && (r.requiredPermission === null || (isPermission(r.requiredPermission) && viewer.permissions.includes(r.requiredPermission))),
  );
  const visible = new Set(allowed.filter((r) => !r.entityType).map((r) => r.id));
  const groups = new Map<string, GatedRow[]>();
  for (const r of allowed) {
    if (!r.entityType || !r.entityId) continue;
    if (!(ENTITY_TYPES as readonly string[]).includes(r.entityType)) continue;
    const key = `${r.entityType}|${r.assigneeBound}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  for (const [key, group] of groups) {
    const [type, bound] = key.split("|");
    const ok = await reachable(viewer, type as EntityType, [...new Set(group.map((r) => r.entityId as string))], bound === "true", tx);
    for (const r of group) if (ok.has(r.entityId as string)) visible.add(r.id);
  }
  return visible;
}
