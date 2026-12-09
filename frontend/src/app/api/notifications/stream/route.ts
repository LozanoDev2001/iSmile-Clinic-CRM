import { streamNotifications } from "@backend/features/notifications/notifications.stream";

// A long-lived per-user stream: never cached or pre-rendered.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = streamNotifications;
