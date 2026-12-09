/** Runs once when the server starts: begins the notification scheduler (reminders, email, retention). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startNotificationScheduler } = await import("@backend/features/notifications/notification-scheduler");
  startNotificationScheduler();
}
