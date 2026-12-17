import type { Role } from "@backend/config/permissions";
import type { ActivityModule } from "./activity-catalog";

export interface ActivityPerson {
  id: string;
  name: string;
  photo: string | null;
  /** Role today, from Users & Roles. */
  role: Role | null;
  deactivated: boolean;
}

export interface ActivityEntry {
  id: string;
  at: Date;
  /** Null for events with no signed-in user, such as website requests. */
  actorId: string | null;
  /** Role the actor held when it happened; null for events logged before roles were recorded. */
  roleAtTime: Role | null;
  action: string;
  text: string;
  module: { key: ActivityModule; label: string; href: string };
  record: { label: string; href: string | null } | null;
  status: "succeeded" | "failed";
}

export interface ActivityPage {
  entries: ActivityEntry[];
  people: Record<string, ActivityPerson>;
  total: number;
  page: number;
  pageSize: number;
}

export interface ActivityChange {
  field: string;
  before: string | null;
  after: string | null;
}

export interface ActivityDetail {
  entry: ActivityEntry;
  person: ActivityPerson | null;
  changes: ActivityChange[];
  ip: string | null;
}

export interface ActivitySummary {
  today: number;
  changesToday: number;
  failedSignInsThisWeek: number;
}
