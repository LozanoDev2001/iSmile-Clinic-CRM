"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { listNotificationsAction, openNotificationAction } from "@backend/features/notifications/notifications.controller";
import type { ListQuery } from "@backend/features/notifications/notifications.schema";
import type { NotificationDto } from "@backend/features/notifications/notifications.types";
import { announceChange, useNotificationSummary } from "./notification-store";

type State = { status: "loading" | "ready" | "error"; items: NotificationDto[]; nextCursor: string | null; loadingMore: boolean };

/** The first page for a query, as list state (an error state when it can't be read). */
async function firstPage(key: string): Promise<State | null> {
  const result = await listNotificationsAction(JSON.parse(key) as ListQuery).catch(() => null);
  return result?.success ? { status: "ready", items: result.data.items, nextCursor: result.data.nextCursor, loadingMore: false } : null;
}

/** A list of the signed-in user's notifications for `query`, refreshed when new ones arrive. */
export function useNotificationList(query: Omit<ListQuery, "cursor">) {
  const router = useRouter();
  const { latest } = useNotificationSummary();
  const [state, setState] = useState<State>({ status: "loading", items: [], nextCursor: null, loadingMore: false });
  const [opening, setOpening] = useState<string | null>(null);
  const key = JSON.stringify(query);

  const apply = useCallback((next: State | null) => setState((s) => next ?? { ...s, status: "error" }), []);
  const load = useCallback(async () => apply(await firstPage(key)), [apply, key]);

  // Reloads when the query changes or a new notice arrives (latest moves).
  useEffect(() => {
    let current = true;
    void firstPage(key).then((next) => current && apply(next));
    return () => {
      current = false;
    };
  }, [apply, key, latest]);

  const loadMore = async () => {
    if (!state.nextCursor || state.loadingMore) return;
    setState((s) => ({ ...s, loadingMore: true }));
    const result = await listNotificationsAction({ ...(JSON.parse(key) as ListQuery), cursor: state.nextCursor }).catch(() => null);
    if (!result?.success) {
      toast.error("Couldn't load more notifications.");
      return setState((s) => ({ ...s, loadingMore: false }));
    }
    setState((s) => ({ ...s, items: [...s.items, ...result.data.items], nextCursor: result.data.nextCursor, loadingMore: false }));
  };

  /** Marks it read on the server, then goes to its page; the server decides whether that is still allowed. */
  const open = async (item: NotificationDto, after?: () => void) => {
    setOpening(item.id);
    const result = await openNotificationAction(item.id).catch(() => null);
    setOpening(null);
    if (!result?.success) {
      toast.error("This notification is no longer available.");
      void load();
      return;
    }
    announceChange();
    after?.();
    if (result.data.link) router.push(result.data.link);
    else void load();
  };

  return { ...state, opening, reload: load, loadMore, open };
}
