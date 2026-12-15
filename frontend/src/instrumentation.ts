import type { Instrumentation } from "next";

/** Page render failures go to the structured log with the request id and the digest shown to the user. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { logRequestError } = await import("@backend/lib/errors/api-error-handler");
  logRequestError(error, request, context);
};

/** Runs once when the server starts: begins the notification scheduler (reminders, email, retention). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startNotificationScheduler } = await import("@backend/features/notifications/notification-scheduler");
  startNotificationScheduler();
}
