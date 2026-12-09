import { effectiveAccess, grantsFromAccess, permissionsFor, roleTemplate } from "@backend/config/access";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthUser } from "@backend/lib/authorization";
import { CLINIC_A, makeUser } from "../helpers/fixtures";

const mocks = vi.hoisted(() => ({
  currentUser: null as AuthUser | null,
  list: vi.fn(),
  findById: vi.fn(),
  audit: vi.fn(),
  signOut: vi.fn(),
  signIn: vi.fn(),
}));

// Authentication is resolved from a mocked session → user lookup.
vi.mock("@backend/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@backend/lib/authorization")>();
  return {
    ...actual,
    getCurrentUser: async () => mocks.currentUser,
    requireAuth: async () => {
      if (!mocks.currentUser) throw new (await import("@backend/lib/errors/app-error")).AppError("UNAUTHENTICATED");
      return mocks.currentUser;
    },
  };
});
vi.mock("@backend/lib/auth", () => ({ auth: vi.fn(), signIn: mocks.signIn, signOut: mocks.signOut }));
vi.mock("@backend/lib/prisma", () => ({ prisma: {} }));
vi.mock("@backend/features/patients/patients.repository", () => ({
  patientsRepository: { list: mocks.list, findById: mocks.findById },
}));
vi.mock("@backend/lib/logging/audit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@backend/lib/logging/audit")>()),
  audit: mocks.audit,
}));

const { listPatientsHandler, getPatientHandler } = await import("@backend/features/patients/patients.api.controller");
const authActions = await import("@backend/features/auth/auth.controller");
const usersActions = await import("@backend/features/users/users.controller");
const { teamMemberSelect } = await import("@backend/features/users/users.repository");
const { AuthError, CredentialsSignin } = await import("next-auth");

const PATIENT_ID = "00000000-0000-4000-8000-500000000001";
const get = (url: string) => new NextRequest(`http://localhost:3000${url}`);
const ctx = <P>(params: P) => ({ params: Promise.resolve(params) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentUser = null;
  mocks.list.mockResolvedValue({ items: [], total: 0 });
});

describe("protected API routes", () => {
  it("returns 401 without a session", async () => {
    const res = await listPatientsHandler(get("/api/patients"), ctx({}));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHENTICATED");
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("returns 403 for a user whose Patients window is set to No access", async () => {
    mocks.currentUser = makeUser("FRONT_DESK", {
      permissions: permissionsFor(
        effectiveAccess("FRONT_DESK", grantsFromAccess(roleTemplate("FRONT_DESK")), [{ grant: "patients:view", decision: "deny" }]),
        "FRONT_DESK",
      ),
    });
    const res = await listPatientsHandler(get("/api/patients"), ctx({}));
    expect(res.status).toBe(403);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("scopes the query to the caller's clinic and branches", async () => {
    mocks.currentUser = makeUser("FRONT_DESK");
    const res = await listPatientsHandler(get("/api/patients?page=2&pageSize=10&search=smi"), ctx({}));
    expect(res.status).toBe(200);
    expect(mocks.list).toHaveBeenCalledWith(
      { clinicId: CLINIC_A, assigneeId: undefined },
      { page: 2, pageSize: 10, search: "smi", filter: "all" },
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    );
  });

  it("rejects invalid query input and identifiers before hitting the database", async () => {
    mocks.currentUser = makeUser("FRONT_DESK");
    const bad = await listPatientsHandler(get("/api/patients?pageSize=5000"), ctx({}));
    expect(bad.status).toBe(400);
    const badId = await getPatientHandler(get("/api/patients/1%20OR%201=1"), ctx({ id: "1 OR 1=1" }));
    expect(badId.status).toBe(400);
    expect(mocks.findById).not.toHaveBeenCalled();
  });

  it("returns 404 for records outside the caller's scope", async () => {
    mocks.currentUser = makeUser("FRONT_DESK");
    mocks.findById.mockResolvedValue(null);
    const res = await getPatientHandler(get(`/api/patients/${PATIENT_ID}`), ctx({ id: PATIENT_ID }));
    expect(res.status).toBe(404);
  });
});

describe("medical record permission enforcement", () => {
  it("does not request medical fields for non-clinical roles", async () => {
    mocks.currentUser = makeUser("FRONT_DESK");
    mocks.findById.mockResolvedValue({ id: PATIENT_ID, clinicId: CLINIC_A, fullName: "Maria Lopez" });
    const res = await getPatientHandler(get(`/api/patients/${PATIENT_ID}`), ctx({ id: PATIENT_ID }));
    expect(res.status).toBe(200);
    expect(mocks.findById).toHaveBeenCalledWith(expect.anything(), PATIENT_ID, { includeMedical: false });
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("includes medical fields for dentists, scoped to their patients, and audits the read", async () => {
    const dentist = makeUser("DENTIST");
    mocks.currentUser = dentist;
    mocks.findById.mockResolvedValue({ id: PATIENT_ID, clinicId: CLINIC_A, medicalAlerts: "Penicillin" });
    const res = await getPatientHandler(get(`/api/patients/${PATIENT_ID}`), ctx({ id: PATIENT_ID }));
    expect(res.status).toBe(200);
    expect(mocks.findById).toHaveBeenCalledWith(
      { clinicId: CLINIC_A, assigneeId: dentist.id },
      PATIENT_ID,
      { includeMedical: true },
    );
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "patient.medical.viewed", resourceId: PATIENT_ID }));
  });
});

describe("protected Server Actions", () => {
  it("refuse to run without a session", async () => {
    const profile = await authActions.updateProfileAction({ name: "Mallory" });
    expect(profile).toMatchObject({ success: false, error: { code: "UNAUTHENTICATED" } });
    const invite = await usersActions.inviteUserAction({ name: "Eve", email: "eve@x.test", role: "DENTIST" });
    expect(invite).toMatchObject({ success: false, error: { code: "UNAUTHENTICATED" } });
    const revoke = await authActions.revokeAllSessionsAction();
    expect(revoke).toMatchObject({ success: false, error: { code: "UNAUTHENTICATED" } });
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("refuse users lacking the permission", async () => {
    mocks.currentUser = makeUser("FRONT_DESK");
    const invite = await usersActions.inviteUserAction({ name: "Eve", email: "eve@x.test", role: "DENTIST" });
    expect(invite).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
    const toggle = await usersActions.setUserActiveAction({ userId: "00000000-0000-4000-8000-100000000009", active: false });
    expect(toggle).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
  });

  it("refuse privilege escalation (an owner creating another owner)", async () => {
    mocks.currentUser = makeUser("OWNER");
    const invite = await usersActions.inviteUserAction({ name: "Eve", email: "eve@x.test", role: "OWNER" });
    expect(invite).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
  });

  it("validate input on the server", async () => {
    mocks.currentUser = makeUser("DENTIST");
    const profile = await authActions.updateProfileAction({ name: "" });
    expect(profile).toMatchObject({ success: false, error: { code: "VALIDATION_ERROR", fields: { name: expect.any(Array) } } });
  });

  it.each([
    ["a non-image data URL", "data:text/html;base64,PHNjcmlwdD4="],
    ["a remote URL", "https://example.test/me.jpg"],
    ["an oversized photo", `data:image/jpeg;base64,${"A".repeat(200_001)}`],
  ])("reject %s as a profile photo", async (_label, photo) => {
    mocks.currentUser = makeUser("DENTIST");
    const result = await authActions.updateProfilePhotoAction({ photo });
    expect(result).toMatchObject({ success: false, error: { code: "VALIDATION_ERROR", fields: { photo: expect.any(Array) } } });
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("refuse a profile photo change without a session", async () => {
    const result = await authActions.updateProfilePhotoAction({ photo: null });
    expect(result).toMatchObject({ success: false, error: { code: "UNAUTHENTICATED" } });
  });
});

describe("DTOs", () => {
  it("never select password hashes for user listings", () => {
    expect(Object.keys(teamMemberSelect)).not.toContain("passwordHash");
  });
});

describe("loginAction outcomes", () => {
  const valid = { email: "dana@ismile.test", password: "anything" };

  it("validates input before contacting Auth.js", async () => {
    const result = await authActions.loginAction({ email: "bad", password: "" });
    expect(result).toMatchObject({ success: false, error: { code: "VALIDATION_ERROR" } });
    expect(mocks.signIn).not.toHaveBeenCalled();
  });

  it("returns a generic message for bad credentials", async () => {
    mocks.signIn.mockRejectedValueOnce(new CredentialsSignin());
    await expect(authActions.loginAction(valid)).resolves.toMatchObject({
      success: false,
      error: { code: "UNAUTHENTICATED", message: "Invalid email or password." },
    });
  });

  it("reports throttling", async () => {
    const limited = new CredentialsSignin();
    limited.code = "rate_limited";
    mocks.signIn.mockRejectedValueOnce(limited);
    await expect(authActions.loginAction(valid)).resolves.toMatchObject({ success: false, error: { code: "RATE_LIMITED" } });
  });

  it("does not blame the password when the system fails", async () => {
    mocks.signIn.mockRejectedValueOnce(new AuthError("CallbackRouteError"));
    await expect(authActions.loginAction(valid)).resolves.toMatchObject({ success: false, error: { code: "DATABASE_ERROR" } });
  });

  it("passes only safe callback URLs to Auth.js", async () => {
    mocks.signIn.mockResolvedValueOnce(undefined);
    await authActions.loginAction({ ...valid, callbackUrl: "https://evil.example/phish" });
    expect(mocks.signIn).toHaveBeenCalledWith("credentials", expect.objectContaining({ redirectTo: "/dashboard" }));
  });
});
