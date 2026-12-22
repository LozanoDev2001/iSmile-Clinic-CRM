import { beforeEach, describe, expect, it, vi } from "vitest";
import { grantsFromAccess, roleTemplate } from "@backend/config/access";
import type { Role } from "@backend/config/permissions";
import { CLINIC_A, CLINIC_B, makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  repo: {
    findMember: vi.fn(),
    findSystemRole: vi.fn(),
    setRole: vi.fn(),
    updateJobTitle: vi.fn(),
    replaceOverrides: vi.fn(),
    setStatus: vi.fn(),
    searchTeam: vi.fn(),
    statusCounts: vi.fn(),
    auditPage: vi.fn(),
    names: vi.fn(),
    photoVersions: vi.fn(),
    findPhoto: vi.fn(),
  },
  findClinicSettings: vi.fn(),
  revokeUserSessions: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@backend/features/users/users.repository", () => ({ usersRepository: mocks.repo }));
vi.mock("@backend/features/settings/settings.repository", () => ({ settingsRepository: { findClinicSettings: mocks.findClinicSettings } }));
vi.mock("@backend/features/auth/auth.repository", () => ({ authRepository: { revokeUserSessions: mocks.revokeUserSessions } }));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));
vi.mock("@backend/lib/prisma", () => ({ prisma: { $transaction: (fn: (tx: unknown) => unknown) => fn({}) } }));
vi.mock("@backend/features/auth/auth.service", () => ({ revokeAllSessionsFor: vi.fn() }));
vi.mock("@backend/features/auth/password-reset.service", () => ({ sendPasswordResetEmail: vi.fn() }));

const { getAccessLogPage, getMemberPhoto, getTeamSummary, searchTeam, updateMember, unlockMember } = await import("@backend/features/users/team.service");

const MEMBER_ID = "00000000-0000-4000-8000-600000000001";

const member = (role: Role = "ACCOUNTS", overrides: Record<string, unknown> = {}) => ({
  id: MEMBER_ID,
  email: "joy@ismile.test",
  fullName: "Joy Ramirez",
  jobTitle: "Patient coordinator",
  staffCode: "FD-003",
  status: "active",
  clinicId: CLINIC_A,
  hasPassword: true,
  userRoles: [{ role: { code: role } }],
  securitySessions: [],
  roleGrants: grantsFromAccess(roleTemplate(role)),
  overrides: [],
  ...overrides,
});

const accessInput = (role: Role) =>
  Object.entries(roleTemplate(role)).map(([module, value]) => ({ module, level: value.level, tabs: value.tabs }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.repo.findMember.mockResolvedValue(member());
  mocks.repo.photoVersions.mockResolvedValue([]);
  mocks.findClinicSettings.mockResolvedValue({ name: "iSmile", settings: {} });
  mocks.repo.findSystemRole.mockImplementation(async (code: Role) => ({ id: `role-${code}`, grants: grantsFromAccess(roleTemplate(code)) }));
});

describe("updateMember", () => {
  it("stores only the allow/deny overrides that differ from the role, and audits each change", async () => {
    const access = accessInput("ACCOUNTS").map((a) => (a.module === "dash_dentist" ? { ...a, level: "VIEW" as const } : a));
    await updateMember(makeUser("OWNER"), { userId: MEMBER_ID, role: "ACCOUNTS", jobTitle: "Patient coordinator", access });

    expect(mocks.repo.replaceOverrides).toHaveBeenCalledWith(MEMBER_ID, [{ grant: "dash_dentist:view", decision: "allow" }], {});
    expect(mocks.repo.setRole).not.toHaveBeenCalled();
    expect(mocks.audit).toHaveBeenCalledTimes(1);
    expect(mocks.audit.mock.calls[0][0]).toMatchObject({ action: "user.access.changed", metadata: { module: "dash_dentist", from: "NONE", to: "VIEW" } });
  });

  it("changes the role through user_roles and ends the member's sessions", async () => {
    await updateMember(makeUser("OWNER"), { userId: MEMBER_ID, role: "FRONT_DESK", jobTitle: "Patient coordinator", access: accessInput("FRONT_DESK") });
    expect(mocks.repo.setRole).toHaveBeenCalledWith(MEMBER_ID, "role-FRONT_DESK", {});
    expect(mocks.revokeUserSessions).toHaveBeenCalledWith(MEMBER_ID, {});
    expect(mocks.repo.replaceOverrides).toHaveBeenCalledWith(MEMBER_ID, [], {});
    expect(mocks.audit.mock.calls[0][0]).toMatchObject({ action: "user.role.changed", metadata: { from: "ACCOUNTS", to: "FRONT_DESK" } });
  });

  it("refuses to let someone edit their own access", async () => {
    const owner = makeUser("OWNER", { id: MEMBER_ID });
    await expect(updateMember(owner, { userId: MEMBER_ID, role: "ACCOUNTS", access: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("stops a general manager from editing an owner or another manager", async () => {
    const manager = makeUser("GENERAL_MANAGER");
    mocks.repo.findMember.mockResolvedValue(member("OWNER"));
    await expect(updateMember(manager, { userId: MEMBER_ID, role: "DENTIST", access: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    mocks.repo.findMember.mockResolvedValue(member("GENERAL_MANAGER"));
    await expect(updateMember(manager, { userId: MEMBER_ID, role: "DENTIST", access: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("does not let a manager hand out more than they hold", async () => {
    // Managers only have View on the owner dashboard.
    const access = accessInput("ACCOUNTS").map((a) => (a.module === "dash_owner" ? { ...a, level: "FULL" as const } : a));
    await expect(updateMember(makeUser("GENERAL_MANAGER"), { userId: MEMBER_ID, role: "ACCOUNTS", access })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mocks.repo.replaceOverrides).not.toHaveBeenCalled();
  });

  it("hides members of other clinics", async () => {
    mocks.repo.findMember.mockResolvedValue(member("ACCOUNTS", { clinicId: CLINIC_B }));
    await expect(updateMember(makeUser("OWNER"), { userId: MEMBER_ID, role: "ACCOUNTS", access: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("requires users.update", async () => {
    await expect(updateMember(makeUser("ACCOUNTS"), { userId: MEMBER_ID, role: "ACCOUNTS", access: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("unlockMember", () => {
  it("reactivates a suspended account and records who unlocked it", async () => {
    mocks.repo.findMember.mockResolvedValue(member("ACCOUNTS", { status: "suspended" }));
    await unlockMember(makeUser("OWNER"), { userId: MEMBER_ID });
    expect(mocks.repo.setStatus).toHaveBeenCalledWith(MEMBER_ID, "active", {});
    expect(mocks.audit.mock.calls[0][0]).toMatchObject({ action: "user.unlocked", resourceId: MEMBER_ID });
  });

  it("does nothing for an account that is not locked", async () => {
    await unlockMember(makeUser("OWNER"), { userId: MEMBER_ID });
    expect(mocks.repo.setStatus).not.toHaveBeenCalled();
  });
});

describe("updateMember stale-write protection", () => {
  const expected = { role: "ACCOUNTS" as const, jobTitle: "Patient coordinator", access: accessInput("ACCOUNTS") };

  it("saves when the editor saw the current account", async () => {
    await updateMember(makeUser("OWNER"), { userId: MEMBER_ID, role: "ACCOUNTS", jobTitle: "Billing lead", access: accessInput("ACCOUNTS"), expected });
    expect(mocks.repo.updateJobTitle).toHaveBeenCalledWith(MEMBER_ID, "Billing lead", {});
  });

  it("refuses when someone else changed the account in between", async () => {
    const stale = { ...expected, access: accessInput("ACCOUNTS").map((a) => (a.module === "dash_dentist" ? { ...a, level: "VIEW" as const } : a)) };
    await expect(updateMember(makeUser("OWNER"), { userId: MEMBER_ID, role: "ACCOUNTS", access: accessInput("ACCOUNTS"), expected: stale })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(updateMember(makeUser("OWNER"), { userId: MEMBER_ID, role: "ACCOUNTS", access: accessInput("ACCOUNTS"), expected: { ...expected, role: "FRONT_DESK" } })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(mocks.repo.replaceOverrides).not.toHaveBeenCalled();
  });
});

describe("searchTeam", () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => member("ACCOUNTS", { id: `00000000-0000-4000-8000-7000000000${String(i).padStart(2, "0")}` }));

  it("pages in the database and asks for one extra row to know whether more exist", async () => {
    mocks.repo.searchTeam.mockResolvedValue(rows(31));
    const page = await searchTeam(makeUser("OWNER"), { page: 1 });
    expect(mocks.repo.searchTeam).toHaveBeenCalledWith(CLINIC_A, { q: "", statuses: null, roles: [], skip: 30, take: 31 });
    expect(page.members).toHaveLength(30);
    expect(page.hasMore).toBe(true);
  });

  it("maps status filters to stored statuses and matches role labels", async () => {
    mocks.repo.searchTeam.mockResolvedValue([]);
    await searchTeam(makeUser("OWNER"), { q: " desk ", status: "ACTIVE" });
    expect(mocks.repo.searchTeam).toHaveBeenCalledWith(CLINIC_A, expect.objectContaining({ q: "desk", statuses: ["active", "suspended"], roles: ["FRONT_DESK"] }));
  });

  it("labels a dentist's position and links photos instead of inlining them", async () => {
    const dentist = member("DENTIST", { dentistProfile: { bookable: true, position: "head_dentist", _count: { services: 2 } } });
    mocks.repo.searchTeam.mockResolvedValue([dentist, member("ACCOUNTS", { id: "00000000-0000-4000-8000-700000000099" })]);
    mocks.repo.photoVersions.mockResolvedValue([{ id: MEMBER_ID, updatedAt: new Date(1000) }]);
    const { members } = await searchTeam(makeUser("OWNER"), {});
    expect(members[0]).toMatchObject({ position: "Head Dentist", photoUrl: `/api/team/${MEMBER_ID}/photo?v=1000` });
    expect(members[1]).toMatchObject({ position: null, photoUrl: null });
  });

  it("requires users.read", async () => {
    await expect(searchTeam(makeUser("FRONT_DESK"), {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getMemberPhoto", () => {
  it("reads only within the viewer's clinic, and needs users.read for someone else", async () => {
    mocks.repo.findPhoto.mockResolvedValue({ photo: "data:image/jpeg;base64,AA==" });
    await expect(getMemberPhoto(makeUser("OWNER"), MEMBER_ID)).resolves.toBe("data:image/jpeg;base64,AA==");
    expect(mocks.repo.findPhoto).toHaveBeenCalledWith(CLINIC_A, MEMBER_ID);
    await expect(getMemberPhoto(makeUser("FRONT_DESK"), MEMBER_ID)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("getTeamSummary", () => {
  it("counts accounts per status in the database, with locked accounts as active", async () => {
    mocks.repo.statusCounts.mockResolvedValue([
      { status: "active", _count: 7 },
      { status: "suspended", _count: 1 },
      { status: "invited", _count: 2 },
      { status: "disabled", _count: 3 },
    ]);
    await expect(getTeamSummary(makeUser("OWNER"))).resolves.toEqual({ total: 13, active: 8, invited: 2, deactivated: 3 });
  });
});

describe("getAccessLogPage", () => {
  const row = (id: number, action = "user.invited") => ({ id: BigInt(id), action, actorId: null, entityId: MEMBER_ID, afterData: { role: "DENTIST" }, occurredAt: new Date("2026-12-01T02:00:00Z") });

  beforeEach(() => mocks.repo.names.mockResolvedValue([{ id: MEMBER_ID, fullName: "Joy Ramirez" }]));

  it("returns one page and a cursor when older events exist", async () => {
    mocks.repo.auditPage.mockResolvedValue(Array.from({ length: 26 }, (_, i) => row(100 - i)));
    const page = await getAccessLogPage(makeUser("OWNER"), {});
    expect(page.entries).toHaveLength(25);
    expect(page.next).toBe("76");
    expect(page.entries[0]).toMatchObject({ type: "invitations", text: "Someone invited Joy Ramirez as Dentist" });
    expect(mocks.repo.names).toHaveBeenCalledWith(CLINIC_A, [MEMBER_ID]);
  });

  it("filters by event type, clinic-local dates and continues after a cursor", async () => {
    mocks.repo.auditPage.mockResolvedValue([row(5, "user.access.changed")]);
    const page = await getAccessLogPage(makeUser("OWNER"), { type: "permissions", from: "2026-12-01", to: "2026-12-02", after: "42" });
    const [where, take, after] = mocks.repo.auditPage.mock.calls[0];
    expect(where).toMatchObject({ clinicId: CLINIC_A, action: { in: ["user.access.changed"] } });
    expect(where.occurredAt.gte).toBeInstanceOf(Date);
    expect(where.occurredAt.lt.getTime() - where.occurredAt.gte.getTime()).toBe(2 * 86_400_000);
    expect(take).toBe(26);
    expect(after).toBe(42n);
    expect(page.next).toBeNull();
  });

  it("requires audit.read", async () => {
    await expect(getAccessLogPage(makeUser("FRONT_DESK"), {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
