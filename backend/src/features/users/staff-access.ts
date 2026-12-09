import { effectiveAccess, grantKey, permissionsFor } from "@backend/config/access";
import { isRole, type Permission, type Role } from "@backend/config/permissions";

/** An active staff member with the access they have right now (role grants plus overrides), as at sign-in. */
export interface StaffAccess {
  id: string;
  name: string;
  email: string;
  role: Role;
  clinicId: string;
  permissions: Permission[];
}

type Grant = { permission: { resource: string; action: string } };

export interface StaffAccessRow {
  id: string;
  fullName: string;
  email: string;
  userRoles: { role: { code: string; rolePermissions: Grant[] } }[];
  userPermissionOverrides: (Grant & { decision: string })[];
}

/** Works out a staff member's effective permissions from their stored role and overrides; null for an unknown role. */
export function toStaffAccess(u: StaffAccessRow, clinicId: string): StaffAccess | null {
  const code = u.userRoles[0]?.role.code;
  if (!code || !isRole(code)) return null;
  const grants = u.userRoles[0].role.rolePermissions.map((rp) => grantKey(rp.permission.resource, rp.permission.action));
  const overrides = u.userPermissionOverrides.map((o) => ({ grant: grantKey(o.permission.resource, o.permission.action), decision: o.decision === "deny" ? ("deny" as const) : ("allow" as const) }));
  return { id: u.id, name: u.fullName, email: u.email, role: code, clinicId, permissions: permissionsFor(effectiveAccess(code, grants, overrides), code) };
}
