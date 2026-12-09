import "server-only";
import { auth } from "@backend/lib/auth";
import { userForSession, type AuthUser } from "@backend/lib/authorization";
import { logger } from "@backend/lib/logging/logger";
import { subscribe } from "./notification-hub";
import { getUnreadSummary } from "./notifications.service";

/** How often each stream re-validates its session and re-reads the count (also the multi-server safety net). */
const RECHECK_MS = 20_000;
const SIGNAL_DEBOUNCE_MS = 250;
const RECONNECT_MS = 5_000;

const encoder = new TextEncoder();

/**
 * GET /api/notifications/stream: Server-Sent Events for the signed-in user only. The user comes from
 * the session cookie (nothing in the URL selects whose stream it is). Events carry just the unread
 * count and a marker for the newest notice; the browser fetches the list through the normal
 * authorised actions. The session is re-validated on a timer: when it is signed out, revoked or the
 * account deactivated, an "end" event is sent and the stream closes.
 */
export async function streamNotifications(request: Request): Promise<Response> {
  const session = await auth();
  const sessionId = session?.sessionId;
  const secret = session?.sessionSecret;
  const user = sessionId && secret ? await userForSession(sessionId, secret) : null;
  if (!sessionId || !secret || !user) return new Response(null, { status: 401 });

  let viewer: AuthUser = user;
  let closed = false;
  let lastSent = "";
  let timer: ReturnType<typeof setInterval> | undefined;
  let unsubscribe: (() => void) | null = null;
  let close = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          close();
        }
      };
      const send = (event: string, data: unknown) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      close = () => {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        unsubscribe?.();
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      };
      const push = async (force: boolean) => {
        const summary = await getUnreadSummary(viewer);
        const key = `${summary.unread}|${summary.latest}`;
        if (!force && key === lastSent) return;
        lastSent = key;
        send("summary", summary);
      };
      const pushSafely = (force: boolean) => push(force).catch((error) => logger.warn("notifications.stream_push_failed", { error: error instanceof Error ? error.message : String(error) }));

      let queued = false;
      unsubscribe = subscribe(user.id, () => {
        if (queued) return;
        queued = true;
        setTimeout(() => {
          queued = false;
          void pushSafely(false);
        }, SIGNAL_DEBOUNCE_MS);
      });
      if (!unsubscribe) {
        send("busy", {});
        close();
        return;
      }

      write(`retry: ${RECONNECT_MS}\n\n`);
      void pushSafely(true);
      timer = setInterval(async () => {
        const fresh = await userForSession(sessionId, secret).catch(() => null);
        if (!fresh) {
          send("end", {});
          close();
          return;
        }
        viewer = fresh;
        write(": ping\n\n");
        await pushSafely(false);
      }, RECHECK_MS);
      request.signal.addEventListener("abort", () => close());
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
