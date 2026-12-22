import type { z } from "zod";
import type { AccessMap } from "@backend/config/access";
import type { Role } from "@backend/config/permissions";
import type { ProviderSummary, Specialty } from "@backend/features/providers/providers.types";
import type { ACCESS_LOG_TYPES, accessLogQuerySchema, inviteUserSchema, memberIdSchema, setUserActiveSchema, teamSearchSchema, updateMemberSchema } from "./user.schema";

// ─── Inputs ─────────────────────────────────────────────────────────────────

export type InviteUserInput = z.input<typeof inviteUserSchema>;
export type SetUserActiveInput = z.input<typeof setUserActiveSchema>;
export type MemberIdInput = z.infer<typeof memberIdSchema>;
export type UpdateMemberInput = z.input<typeof updateMemberSchema>;
export type TeamSearchInput = z.input<typeof teamSearchSchema>;
export type AccessLogQuery = z.input<typeof accessLogQuerySchema>;
export type AccessLogType = (typeof ACCESS_LOG_TYPES)[number];

// ─── Outputs / DTOs ─────────────────────────────────────────────────────────

export interface InviteOptions {
  roles: Role[];
  /** Switched-on specialties a new dentist can be given. */
  specialties: Specialty[];
  /** Switched-on clinic positions (Head Dentist, Consultant…) a new dentist can be given. */
  positions: Specialty[];
  /** Service categories, in the clinic's order, for naming a new dentist's treatment areas. */
  categories: Specialty[];
}

export interface InviteUserResult {
  emailSent: boolean;
}

/** UI status: `users.status` suspended shows as Active + Locked. */
export type MemberStatus = "ACTIVE" | "INVITED" | "DEACTIVATED";

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: Role;
  jobTitle: string | null;
  /** Label from the clinic position list, for providers that have one. */
  position: string | null;
  /** Versioned photo URL, or null when no photo was uploaded. */
  photoUrl: string | null;
  staffCode: string | null;
  status: MemberStatus;
  locked: boolean;
  lastLoginAt: Date | null;
  /** The viewer may change this member's role, access and account. */
  editable: boolean;
  provider: ProviderSummary | null;
}

export interface TeamOverview {
  members: TeamMember[];
  activeCount: number;
}

/** Account totals counted in the database; locked accounts count as active. */
export interface TeamSummary {
  total: number;
  active: number;
  invited: number;
  deactivated: number;
}

export interface TeamPage {
  members: TeamMember[];
  hasMore: boolean;
}

export interface MemberAccessDetail {
  member: TeamMember;
  access: AccessMap;
  /** Owner access cannot be narrowed. */
  fixedAccess: boolean;
}

export interface AccessLogEntry {
  id: string;
  type: Exclude<AccessLogType, "all">;
  text: string;
  tone: "grant" | "revoke" | "neutral" | "change";
  at: Date;
}

export interface AccessLogPage {
  entries: AccessLogEntry[];
  /** Pass back as `after` for the next page; null on the last page. */
  next: string | null;
}
