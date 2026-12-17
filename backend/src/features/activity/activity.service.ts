import "server-only";
import { CLINIC_TIME_ZONE, addDays, clinicInstant, clinicToday } from "@backend/config/clinic";
import { isRole, type Permission } from "@backend/config/permissions";
import type { Prisma } from "@backend/generated/prisma/client";
import { Errors } from "@backend/lib/errors/app-error";
import { assertPermission, can, type AuthUser } from "@backend/lib/authorization";
import { ACTIVITY_ACTIONS, ACTIVITY_MODULES, activityLabel, visibleActions } from "./activity-catalog";
import { activityRepository, type ActivityRow } from "./activity.repository";
import { activityIdSchema, activityQuerySchema, type ActivityQuery } from "./activity.schema";
import type { ActivityChange, ActivityDetail, ActivityEntry, ActivityPage, ActivityPerson, ActivitySummary } from "./activity.types";

const RECENT_LIMIT = 6;
const DAYS_PER_WEEK = 7;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
// Amounts in a change summary are shown only to people who may read billing.
const MONEY_FIELDS = new Set(["price", "total", "paid", "hmoDue", "amount", "balance", "subtotal", "discount"]);
const FAILED_ACTIONS = Object.entries(ACTIVITY_ACTIONS).filter(([, info]) => info.failed).map(([action]) => action);

type Meta = Record<string, unknown>;
const asMeta = (value: Prisma.JsonValue | null): Meta => (value && typeof value === "object" && !Array.isArray(value) ? (value as Meta) : {});

const instant = new Intl.DateTimeFormat("en-PH", { timeZone: CLINIC_TIME_ZONE, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

function readable(user: AuthUser) {
  assertPermission(user, "audit.read");
  return (permission: Permission) => can(user, permission);
}

/** The filters as a database condition, always limited to the viewer's clinic and the modules they may read. */
async function whereFor(user: AuthUser, query: ActivityQuery, canRead: (p: Permission) => boolean): Promise<Prisma.AuditLogWhereInput> {
  let actions = visibleActions(canRead, { module: query.module || undefined });
  if (query.action) actions = actions.filter((a) => a === query.action);
  if (query.status === "failed") actions = actions.filter((a) => FAILED_ACTIONS.includes(a));
  if (query.status === "succeeded") actions = actions.filter((a) => !FAILED_ACTIONS.includes(a));

  const and: Prisma.AuditLogWhereInput[] = [{ clinicId: user.clinicId }, { action: { in: actions } }];
  if (query.user) and.push({ actorId: query.user });
  if (query.role) and.push({ actorRole: query.role });
  if (query.from) and.push({ occurredAt: { gte: clinicInstant(query.from) } });
  if (query.to) and.push({ occurredAt: { lt: clinicInstant(addDays(query.to, 1)) } });
  if (query.q) and.push({ OR: await searchConditions(user.clinicId, query.q, actions) });
  return { AND: and };
}

/** A search matches the person who acted, the activity's wording or module, the record's name, or a record id. */
async function searchConditions(clinicId: string, q: string, actions: string[]): Promise<Prisma.AuditLogWhereInput[]> {
  const needle = q.toLowerCase();
  const [actorIds, recordIds] = await Promise.all([activityRepository.userIdsByName(clinicId, q), activityRepository.recordIdsByName(clinicId, q)]);
  const matchingActions = actions.filter((a) => {
    const info = ACTIVITY_ACTIONS[a];
    return info.label.toLowerCase().includes(needle) || ACTIVITY_MODULES[info.module].label.toLowerCase().includes(needle);
  });
  const entityIds = [...recordIds, ...actorIds, ...(UUID.test(q) ? [q.toLowerCase()] : [])];
  return [
    ...(actorIds.length ? [{ actorId: { in: actorIds } }] : []),
    ...(matchingActions.length ? [{ action: { in: matchingActions } }] : []),
    ...(entityIds.length ? [{ entityId: { in: entityIds } }] : []),
    // Nothing matched: an impossible condition keeps the result empty instead of unfiltered.
    ...(actorIds.length || matchingActions.length || entityIds.length ? [] : [{ id: BigInt(-1) }]),
  ];
}

type RecordRef = { label: string; href: string | null };

/** Names for the records the rows point at, read with one query per record type. */
async function recordRefs(clinicId: string, rows: ActivityRow[], people: Map<string, ActivityPerson>): Promise<Map<string, RecordRef>> {
  const idsOf = (type: string) => [...new Set(rows.filter((r) => r.entityType === type && r.entityId).map((r) => r.entityId as string))];
  // Assessments are logged against their own id; the patient is in the stored facts.
  const assessmentPatients = rows.filter((r) => r.entityType === "patient_assessment").map((r) => asMeta(r.afterData).patientId).filter((id): id is string => typeof id === "string");
  const [leads, contacts, patients, appointments, invoices] = await Promise.all([
    activityRepository.leads(clinicId, idsOf("lead")),
    activityRepository.contacts(clinicId, idsOf("contact")),
    activityRepository.patients(clinicId, [...new Set([...idsOf("patient"), ...assessmentPatients])]),
    activityRepository.appointments(clinicId, idsOf("appointment")),
    activityRepository.invoices(clinicId, idsOf("invoice")),
  ]);
  const refs = new Map<string, RecordRef>();
  for (const l of leads) refs.set(`lead:${l.id}`, { label: l.contact.fullName, href: `/leads?lead=${l.id}` });
  for (const c of contacts) refs.set(`contact:${c.id}`, { label: c.fullName, href: `/contacts?id=${c.id}` });
  for (const p of patients) refs.set(`patient:${p.id}`, { label: `${p.contact.fullName} (${p.patientNo})`, href: `/patients/${p.id}` });
  for (const a of appointments) refs.set(`appointment:${a.id}`, { label: a.patient.contact.fullName, href: "/calendar" });
  for (const i of invoices) refs.set(`invoice:${i.id}`, { label: i.number, href: `/billing/invoices/${i.id}` });
  for (const [id, person] of people) refs.set(`user:${id}`, { label: person.name, href: `/settings/team?member=${id}` });
  return refs;
}

function refFor(row: ActivityRow, refs: Map<string, RecordRef>): RecordRef | null {
  const patientId = asMeta(row.afterData).patientId;
  if (row.entityType === "patient_assessment" && typeof patientId === "string") return refs.get(`patient:${patientId}`) ?? null;
  return row.entityId ? (refs.get(`${row.entityType}:${row.entityId}`) ?? null) : null;
}

async function peopleFor(clinicId: string, ids: string[]): Promise<Map<string, ActivityPerson>> {
  const rows = await activityRepository.people(clinicId, [...new Set(ids)]);
  return new Map(
    rows.map((u) => {
      const code = u.userRoles[0]?.role.code ?? "";
      return [u.id, { id: u.id, name: u.fullName, photo: u.photo, role: isRole(code) ? code : null, deactivated: u.status === "disabled" }];
    }),
  );
}

async function toEntries(user: AuthUser, rows: ActivityRow[]) {
  const userEntityIds = rows.filter((r) => r.entityType === "user" && r.entityId).map((r) => r.entityId as string);
  const people = await peopleFor(user.clinicId, [...rows.flatMap((r) => (r.actorId ? [r.actorId] : [])), ...userEntityIds]);
  const refs = await recordRefs(user.clinicId, rows, people);
  const entries: ActivityEntry[] = rows.map((row) => {
    const info = ACTIVITY_ACTIONS[row.action];
    const area = ACTIVITY_MODULES[info.module];
    return {
      id: row.id.toString(),
      at: row.occurredAt,
      actorId: row.actorId,
      roleAtTime: row.actorRole && isRole(row.actorRole) ? row.actorRole : null,
      action: row.action,
      text: activityLabel(row.action, asMeta(row.afterData)),
      module: { key: info.module, label: area.label, href: area.href },
      record: refFor(row, refs),
      status: info.failed ? "failed" : "succeeded",
    };
  });
  return { entries, people };
}

/** The activity history: filtered, searched and paged in the database, limited to modules the viewer may read. */
export async function getActivityPage(user: AuthUser, rawQuery: unknown): Promise<ActivityPage> {
  const canRead = readable(user);
  const query = activityQuerySchema.parse(rawQuery ?? {});
  const where = await whereFor(user, query, canRead);
  const { rows, total } = await activityRepository.page(where, query.sort === "oldest" ? "asc" : "desc", (query.page - 1) * query.pageSize, query.pageSize);
  const { entries, people } = await toEntries(user, rows);
  return { entries, people: Object.fromEntries(people), total, page: query.page, pageSize: query.pageSize };
}

/** The dashboard feed: the latest changes, leaving out sign-ins and record views. */
export async function getRecentActivity(user: AuthUser): Promise<Pick<ActivityPage, "entries" | "people">> {
  const canRead = readable(user);
  const where = { clinicId: user.clinicId, action: { in: visibleActions(canRead, { changesOnly: true }) } };
  const { rows } = await activityRepository.page(where, "desc", 0, RECENT_LIMIT);
  const { entries, people } = await toEntries(user, rows);
  return { entries, people: Object.fromEntries(people) };
}

/** People to filter by, including deactivated accounts whose activity stays in the history. */
export async function getActivityUsers(user: AuthUser): Promise<{ id: string; name: string }[]> {
  readable(user);
  return (await activityRepository.clinicUsers(user.clinicId)).map((u) => ({ id: u.id, name: u.fullName }));
}

export async function getActivitySummary(user: AuthUser): Promise<ActivitySummary> {
  const canRead = readable(user);
  const today = clinicInstant(clinicToday());
  const weekAgo = clinicInstant(addDays(clinicToday(), 1 - DAYS_PER_WEEK));
  const base = { clinicId: user.clinicId };
  const [all, changes, failedSignIns] = await Promise.all([
    activityRepository.count({ ...base, occurredAt: { gte: today }, action: { in: visibleActions(canRead) } }),
    activityRepository.count({ ...base, occurredAt: { gte: today }, action: { in: visibleActions(canRead, { changesOnly: true }) } }),
    activityRepository.count({ ...base, occurredAt: { gte: weekAgo }, action: { in: visibleActions(canRead).filter((a) => FAILED_ACTIONS.includes(a)) } }),
  ]);
  return { today: all, changesToday: changes, failedSignInsThisWeek: failedSignIns };
}

const fieldLabel = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

function valueText(value: unknown, people: Map<string, ActivityPerson>): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string" && UUID.test(value)) return people.get(value)?.name ?? null;
  if (typeof value === "string" && ISO_INSTANT.test(value)) return instant.format(new Date(value));
  if (typeof value === "string" || typeof value === "number") return String(value).replace(/_/g, " ");
  if (Array.isArray(value)) return value.map((v) => valueText(v, people) ?? "").filter(Boolean).join(", ") || null;
  return JSON.stringify(value);
}

/** Old and new values side by side; ids that are not people, and amounts the viewer may not see, are left out. */
function changesOf(before: Meta, after: Meta, people: Map<string, ActivityPerson>, canSeeMoney: boolean): ActivityChange[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => canSeeMoney || !MONEY_FIELDS.has(key))
    .map((key) => ({ field: fieldLabel(key.replace(/Id$/, "")), before: valueText(before[key], people), after: valueText(after[key], people) }))
    .filter((c) => c.before !== null || c.after !== null);
}

export async function getActivityDetail(user: AuthUser, rawId: unknown): Promise<ActivityDetail> {
  const canRead = readable(user);
  const row = await activityRepository.byId(user.clinicId, BigInt(activityIdSchema.parse(rawId)));
  const info = row ? ACTIVITY_ACTIONS[row.action] : undefined;
  // Activity in a module the viewer cannot read is reported as missing, not forbidden.
  if (!row || !info || !canRead(ACTIVITY_MODULES[info.module].permission)) throw Errors.notFound("Activity");

  const before = asMeta(row.beforeData);
  const after = asMeta(row.afterData);
  const mentioned = [...Object.values(before), ...Object.values(after)].filter((v): v is string => typeof v === "string" && UUID.test(v));
  const { entries, people } = await toEntries(user, [row]);
  const others = await peopleFor(user.clinicId, mentioned);
  for (const [id, person] of others) people.set(id, person);
  return {
    entry: entries[0],
    person: row.actorId ? (people.get(row.actorId) ?? null) : null,
    changes: changesOf(before, after, people, canRead("billing.read")),
    ip: row.ip,
  };
}
