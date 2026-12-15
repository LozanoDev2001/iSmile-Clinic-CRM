import { unstable_rethrow } from "next/navigation";
import type { ActionResult, ApiFailure } from "@backend/lib/api/response";

export const NETWORK_ERROR_MESSAGE = "We could not reach the server. Check your connection and try again.";
const SESSION_EXPIRED_PATH = "/api/session/expired";

/**
 * Calls a Server Action from the browser. A call that never produced a result (network drop, server
 * crash, stale deployment) becomes a failed result instead of crashing the page, and an expired session
 * goes to sign-in. Pass `sessionRequired: false` where UNAUTHENTICATED means bad credentials (sign-in).
 */
export async function callAction<R extends ActionResult<unknown> | undefined | void>(
  action: () => Promise<R>,
  { sessionRequired = true }: { sessionRequired?: boolean } = {},
): Promise<R | ApiFailure> {
  let result: R;
  try {
    result = await action();
  } catch (error) {
    // A redirect() thrown by the action is navigation, not a failure.
    unstable_rethrow(error);
    console.error("Server action call failed", error);
    return { success: false, error: { code: "INTERNAL_ERROR", message: NETWORK_ERROR_MESSAGE } };
  }
  if (sessionRequired && result && !result.success && result.error.code === "UNAUTHENTICATED") {
    // A Route Handler that clears the cookie, so it needs a full request, not client routing.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(SESSION_EXPIRED_PATH);
  }
  return result;
}

/** The first field error, else the general message: for forms that show one inline error. */
export function firstErrorMessage(failure: ApiFailure): string {
  return Object.values(failure.error.fields ?? {})[0]?.[0] ?? failure.error.message;
}
