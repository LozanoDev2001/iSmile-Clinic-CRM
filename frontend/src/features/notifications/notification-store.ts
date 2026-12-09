"use client";

import { useSyncExternalStore } from "react";
import { getUnreadSummaryAction } from "@backend/features/notifications/notifications.controller";

/**
 * The unread count for this browser tab, shared by every bell on the page (one stream per tab).
 * Live updates come from the server stream; if it can't connect, the count is polled instead and the
 * stream retried. Tabs tell each other when something was read so all bells agree straight away.
 * Only counts travel here; the list itself is always fetched through the authorised actions.
 */
export interface NotificationSummary {
  unread: number;
  /** Marker of the newest unread notice; a change means lists should be refreshed. */
  latest: string | null;
  mode: "connecting" | "live" | "polling" | "ended";
}

const STREAM_URL = "/api/notifications/stream";
const POLL_MS = 30_000;
const STREAM_RETRY_MS = 120_000;
const CHANNEL = "ismile-notifications";

let summary: NotificationSummary = { unread: 0, latest: null, mode: "connecting" };
const listeners = new Set<() => void>();
let source: EventSource | null = null;
let pollTimer: ReturnType<typeof setInterval> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let channel: BroadcastChannel | null = null;

function set(next: Partial<NotificationSummary>) {
  summary = { ...summary, ...next };
  listeners.forEach((l) => l());
}

/** Reads the count once through the authorised action (fallback mode, and after local changes). */
export async function refreshSummary() {
  const result = await getUnreadSummaryAction().catch(() => null);
  if (!result) return;
  if (!result.success) {
    if (result.error.code === "UNAUTHENTICATED") stop("ended");
    return;
  }
  set({ unread: result.data.unread, latest: result.data.latest });
}

/** Call after this tab changed read or archive state, so the other tabs update too. */
export function announceChange() {
  channel?.postMessage("changed");
  void refreshSummary();
}

function startPolling() {
  if (pollTimer) return;
  set({ mode: "polling" });
  void refreshSummary();
  pollTimer = setInterval(() => void refreshSummary(), POLL_MS);
  retryTimer = setTimeout(() => {
    stopPolling();
    openStream();
  }, STREAM_RETRY_MS);
}

function stopPolling() {
  clearInterval(pollTimer);
  clearTimeout(retryTimer);
  pollTimer = undefined;
  retryTimer = undefined;
}

function openStream() {
  if (typeof EventSource === "undefined") return startPolling();
  source = new EventSource(STREAM_URL);
  source.addEventListener("summary", (event) => {
    const data = JSON.parse((event as MessageEvent<string>).data) as { unread: number; latest: string | null };
    set({ unread: data.unread, latest: data.latest, mode: "live" });
  });
  // Signed out, revoked or deactivated: stop for good; the next page load handles sign-in.
  source.addEventListener("end", () => stop("ended"));
  // Too many open tabs for this user: count by polling in this one.
  source.addEventListener("busy", () => {
    closeStream();
    startPolling();
  });
  source.onerror = () => {
    // The browser retries by itself while CONNECTING; CLOSED means it gave up (e.g. 401 or server down).
    if (source?.readyState === EventSource.CLOSED) {
      closeStream();
      startPolling();
    }
  };
}

function closeStream() {
  source?.close();
  source = null;
}

function stop(mode: NotificationSummary["mode"]) {
  closeStream();
  stopPolling();
  set({ mode, unread: 0, latest: null });
}

function start() {
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => void refreshSummary();
  }
  openStream();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    closeStream();
    stopPolling();
    channel?.close();
    channel = null;
    summary = { unread: 0, latest: null, mode: "connecting" };
  };
}

const serverSnapshot: NotificationSummary = { unread: 0, latest: null, mode: "connecting" };

export function useNotificationSummary(): NotificationSummary {
  return useSyncExternalStore(subscribe, () => summary, () => serverSnapshot);
}
