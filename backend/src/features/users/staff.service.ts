import "server-only";
import type { Permission } from "@backend/config/permissions";
import type { NamedRef } from "@backend/features/patients/patients.types";
import { prisma, type TransactionClient } from "@backend/lib/prisma";
import { toStaffAccess, type StaffAccess } from "./staff-access";
import { staffRepository } from "./staff.repository";

export type { StaffAccess } from "./staff-access";

/** Active staff of a clinic (optionally only `ids`) with their current effective permissions. */
export async function activeStaffAccess(clinicId: string, tx: TransactionClient = prisma, ids?: string[]): Promise<StaffAccess[]> {
  const rows = await staffRepository.activeWithAccess(clinicId, tx, ids);
  return rows.flatMap((u) => toStaffAccess(u, clinicId) ?? []);
}

/** Active staff whose access (role plus overrides) includes `permission`, e.g. who a lead or chat can be assigned to. */
export async function staffWithPermission(clinicId: string, permission: Permission, tx: TransactionClient = prisma): Promise<NamedRef[]> {
  const staff = await activeStaffAccess(clinicId, tx);
  return staff.filter((s) => s.permissions.includes(permission)).map((s) => ({ id: s.id, name: s.name }));
}
