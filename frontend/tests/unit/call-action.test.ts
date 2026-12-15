import { redirect } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionResult, ApiFailure } from "@backend/lib/api/response";
import { NETWORK_ERROR_MESSAGE, callAction, firstErrorMessage } from "@/lib/call-action";

const failure = (code: ApiFailure["error"]["code"], fields?: Record<string, string[]>): ApiFailure => ({
  success: false,
  error: { code, message: "Server message", ...(fields ? { fields } : {}) },
});

describe("callAction", () => {
  const assign = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("window", { location: { assign } });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    assign.mockReset();
  });

  it("passes results through unchanged", async () => {
    const ok: ActionResult<number> = { success: true, data: 1 };
    await expect(callAction(async () => ok)).resolves.toBe(ok);
    await expect(callAction(async () => failure("CONFLICT"))).resolves.toEqual(failure("CONFLICT"));
    expect(assign).not.toHaveBeenCalled();
  });

  it("turns a call that never returned into a failed result instead of throwing", async () => {
    const result = await callAction(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(result).toEqual({ success: false, error: { code: "INTERNAL_ERROR", message: NETWORK_ERROR_MESSAGE } });
  });

  it("lets Next.js redirects through", async () => {
    await expect(callAction(async () => redirect("/dashboard"))).rejects.toThrow("NEXT_REDIRECT");
  });

  it("sends an expired session to sign-in", async () => {
    await callAction(async () => failure("UNAUTHENTICATED"));
    expect(assign).toHaveBeenCalledWith("/api/session/expired");
  });

  it("does not redirect where UNAUTHENTICATED means bad credentials", async () => {
    await callAction(async () => failure("UNAUTHENTICATED"), { sessionRequired: false });
    expect(assign).not.toHaveBeenCalled();
  });
});

describe("firstErrorMessage", () => {
  it("prefers the first field error, else the general message", () => {
    expect(firstErrorMessage(failure("VALIDATION_ERROR", { amount: ["Enter an amount."], date: ["Pick a date."] }))).toBe("Enter an amount.");
    expect(firstErrorMessage(failure("CONFLICT"))).toBe("Server message");
    expect(firstErrorMessage(failure("CONFLICT", {}))).toBe("Server message");
  });
});
