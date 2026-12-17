import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@backend/generated/prisma/client";
import { CLINIC_A, makeUser, userIdFor } from "../helpers/fixtures";
import { ACTIVITY_ACTIONS, ACTIVITY_MODULES, activityLabel, visibleActions } from "@backend/features/activity/activity-catalog";
import { AUDIT_ACTIONS, audit } from "@backend/lib/logging/audit";
import type { TransactionClient } from "@backend/lib/prisma";

const mocks = vi.hoisted(() => ({
  repo: {
    page: vi.fn(),
    byId: vi.fn(),
    count: vi.fn(),
    people: vi.fn(),
    clinicUsers: vi.fn(),
    userIdsByName: vi.fn(),
    recordIdsByName: vi.fn(),
    leads: vi.fn(),
    contacts: vi.fn(),
    patients: vi.fn(),
    appointments: vi.fn(),
    invoices: vi.fn(),
  },
}));

vi.mock("@backend/features/activity/activity.repository", () => ({ activityRepository: mocks.repo }));

const { getActivityDetail, getActivityPage, getRecentActivity } = await import("@backend/features/activity/activity.service");

const owner = makeUser("OWNER");
const frontDesk = makeUser("FRONT_DESK");
const OWNER_ID = userIdFor("OWNER");
const LEAD_ID = "00000000-0000-4000-8000-300000000001";

const row = (over: Partial<Record<string, unknown>> = {}) => ({
  id: BigInt(7),
  action: "lead.updated",
  actorId: OWNER_ID,
  actorRole: "OWNER",
  entityType: "lead",
  entityId: LEAD_ID,
  afterData: { type: "won" },
  beforeData: null,
  ip: "127.0.0.1",
  occurredAt: new Date("2026-12-17T02:00:00Z"),
  ...over,
});

/** The action list of the `where` passed to the repository. */
const actionsIn = (where: Prisma.AuditLogWhereInput): string[] => {
  const and = (where.AND ?? []) as Prisma.AuditLogWhereInput[];
  const clause = [where, ...and].find((c) => c.action && typeof c.action === "object" && "in" in c.action);
  return ((clause?.action as { in: string[] }) ?? { in: [] }).in;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.page.mockResolvedValue({ rows: [row()], total: 1 });
  mocks.repo.people.mockResolvedValue([{ id: OWNER_ID, fullName: "Test Owner", photo: null, status: "active", userRoles: [{ role: { code: "OWNER" } }] }]);
  mocks.repo.leads.mockResolvedValue([{ id: LEAD_ID, contact: { fullName: "Test Lead" } }]);
  for (const fn of [mocks.repo.contacts, mocks.repo.patients, mocks.repo.appointments, mocks.repo.invoices, mocks.repo.userIdsByName, mocks.repo.recordIdsByName]) fn.mockResolvedValue([]);
});

describe("activity catalog", () => {
  it("describes every action the audit log can write", () => {
    for (const action of Object.values(AUDIT_ACTIONS)) expect(ACTIVITY_ACTIONS[action]).toBeDefined();
  });

  it("words lead steps and appointment statuses from the stored facts", () => {
    expect(activityLabel("lead.updated", { type: "won" })).toBe("Marked a lead as won");
    expect(activityLabel("lead.updated", { via: "website" })).toBe("Website request added to a lead");
    expect(activityLabel("appointment.status_changed", { status: "checked_in" })).toBe("Checked in a patient");
    expect(activityLabel("lead.updated", {})).toBe("Updated a lead");
  });

  it("only offers modules the viewer may read", () => {
    const leadsOnly = visibleActions((p) => p === "leads.read");
    expect(leadsOnly).toContain("lead.created");
    expect(leadsOnly).not.toContain("invoice.issued");
    expect(leadsOnly).not.toContain("patient.medical.updated");
    expect(visibleActions(() => true, { changesOnly: true })).not.toContain("auth.login.succeeded");
  });
});

describe("activity history access", () => {
  it("refuses people without audit.read", async () => {
    await expect(getActivityPage(frontDesk, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getActivityDetail(frontDesk, "7")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.repo.page).not.toHaveBeenCalled();
  });

  it("keeps the query to the viewer's clinic and readable modules", async () => {
    const page = await getActivityPage(owner, {});
    const where = mocks.repo.page.mock.calls[0][0] as Prisma.AuditLogWhereInput;
    expect(where.AND).toEqual(expect.arrayContaining([{ clinicId: CLINIC_A }]));
    const actions = actionsIn(where);
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.every((a) => owner.permissions.includes(ACTIVITY_MODULES[ACTIVITY_ACTIONS[a].module].permission))).toBe(true);
    expect(page.entries[0]).toMatchObject({ text: "Marked a lead as won", roleAtTime: "OWNER", record: { label: "Test Lead", href: `/leads?lead=${LEAD_ID}` }, status: "succeeded" });
    expect(page.people[OWNER_ID]).toMatchObject({ name: "Test Owner", role: "OWNER" });
  });

  it("hides billing activity from viewers without billing.read", async () => {
    const noBilling = makeUser("OWNER", { permissions: owner.permissions.filter((p) => p !== "billing.read") });
    await getActivityPage(noBilling, {});
    expect(actionsIn(mocks.repo.page.mock.calls[0][0])).not.toContain("invoice.issued");
    mocks.repo.byId.mockResolvedValue(row({ action: "invoice.issued", entityType: "invoice" }));
    await expect(getActivityDetail(noBilling, "7")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("filters failed activity and ignores filters it does not know", async () => {
    await getActivityPage(owner, { status: "failed", module: "nope", page: "-3", pageSize: "7" });
    const [where, , skip, take] = mocks.repo.page.mock.calls[0];
    expect(actionsIn(where).every((a: string) => ACTIVITY_ACTIONS[a].failed)).toBe(true);
    expect(skip).toBe(0);
    expect(take).toBe(25);
  });

  it("returns nothing for a search that matches nothing", async () => {
    await getActivityPage(owner, { q: "zzzz-no-match" });
    const and = mocks.repo.page.mock.calls[0][0].AND as Prisma.AuditLogWhereInput[];
    expect(and.at(-1)).toEqual({ OR: [{ id: BigInt(-1) }] });
  });

  it("leaves sign-ins and record views out of the dashboard feed", async () => {
    await getRecentActivity(owner);
    const actions = actionsIn(mocks.repo.page.mock.calls[0][0]);
    expect(actions).not.toContain("auth.login.succeeded");
    expect(actions).not.toContain("patient.medical.viewed");
    expect(actions).toContain("lead.created");
  });
});

describe("activity details", () => {
  it("shows old and new values with people's names and without amounts for viewers without billing", async () => {
    const DENTIST_ID = userIdFor("DENTIST");
    mocks.repo.byId.mockResolvedValue(
      row({ action: "service.updated", entityType: "service", entityId: null, beforeData: { name: "Braces", price: 5000, dentistId: DENTIST_ID }, afterData: { name: "Braces", price: 4000, active: false } }),
    );
    mocks.repo.people.mockImplementation(async (_clinic: string, ids: string[]) =>
      ids.includes(DENTIST_ID) ? [{ id: DENTIST_ID, fullName: "Test Dentist", photo: null, status: "active", userRoles: [] }] : [],
    );
    const noBilling = makeUser("OWNER", { permissions: owner.permissions.filter((p) => p !== "billing.read") });
    const detail = await getActivityDetail(noBilling, "7");
    expect(detail.changes).toEqual([
      { field: "Name", before: "Braces", after: "Braces" },
      { field: "Dentist", before: "Test Dentist", after: null },
      { field: "Active", before: null, after: "No" },
    ]);
  });

  it("rejects ids that are not activity ids", async () => {
    await expect(getActivityDetail(owner, "1; drop table")).rejects.toThrow();
    expect(mocks.repo.byId).not.toHaveBeenCalled();
  });
});

describe("audit role snapshot", () => {
  it("stores the role the actor holds in the database, not one from the request", async () => {
    const create = vi.fn();
    const findFirst = vi.fn().mockResolvedValue({ role: { code: "FRONT_DESK" } });
    const tx = { userRole: { findFirst }, auditLog: { create } } as unknown as TransactionClient;
    await audit({ action: AUDIT_ACTIONS.LEAD_CREATED, resourceType: "lead", resourceId: LEAD_ID, actorId: OWNER_ID, clinicId: CLINIC_A }, tx);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: OWNER_ID } }));
    expect(create.mock.calls[0][0].data).toMatchObject({ actorId: OWNER_ID, actorRole: "FRONT_DESK", action: "lead.created" });
  });

  it("stores no role for events without a signed-in user", async () => {
    const create = vi.fn();
    const findFirst = vi.fn();
    await audit({ action: AUDIT_ACTIONS.LEAD_CREATED, resourceType: "lead", clinicId: CLINIC_A }, { userRole: { findFirst }, auditLog: { create } } as unknown as TransactionClient);
    expect(findFirst).not.toHaveBeenCalled();
    expect(create.mock.calls[0][0].data.actorRole).toBeNull();
  });
});
