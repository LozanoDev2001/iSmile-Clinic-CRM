"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, BellOff, Check, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { archiveNotificationsAction, markNotificationsReadAction } from "@backend/features/notifications/notifications.controller";
import { VISIBLE_CATEGORIES, type NotificationCategory, type NotificationDto } from "@backend/features/notifications/notifications.types";
import { cn } from "@/lib/utils";
import { CATEGORY_LABELS, badgeText } from "../format";
import { announceChange, useNotificationSummary } from "../notification-store";
import { useNotificationList } from "../use-notification-list";
import { NotificationItem } from "./notification-item";

type View = "all" | "unread" | "archived";
const VIEWS: [View, string][] = [
  ["all", "All"],
  ["unread", "Unread"],
  ["archived", "Archived"],
];

const chip = (on: boolean) => cn("inline-flex h-9 items-center rounded-full border px-3.5 text-[13px]", on ? "border-[#0E2A47] bg-[#0E2A47] font-medium text-white" : "border-[#D5DCE5] bg-white text-[#0E2A47] hover:bg-[#F4F6F9]");
const iconButton = "grid size-8 place-items-center rounded-full text-[#46566B] hover:bg-white hover:text-[#0E2A47] focus-visible:outline-2 focus-visible:outline-[#1D5296]";

/** The notification centre: the signed-in user's own notices, filtered, with read and archive actions. */
export function NotificationCentre() {
  const [view, setView] = useState<View>("all");
  const [category, setCategory] = useState<NotificationCategory | undefined>();
  const { unread } = useNotificationSummary();
  const list = useNotificationList({ status: view, category });

  const act = async (run: () => Promise<{ success: boolean } | null>, failure: string) => {
    const result = await run().catch(() => null);
    if (!result?.success) return toast.error(failure);
    announceChange();
    void list.reload();
  };
  const markRead = (item: NotificationDto) => act(() => markNotificationsReadAction([item.id]), "Couldn't mark it as read.");
  const archive = (item: NotificationDto, archived: boolean) => act(() => archiveNotificationsAction({ ids: [item.id], archived }), archived ? "Couldn't archive it." : "Couldn't restore it.");
  const markAll = () => act(() => markNotificationsReadAction("all"), "Couldn't mark them as read.");

  return (
    <section aria-label="Notification centre" className="glass-card flex flex-col gap-4 rounded-[24px] p-5 max-[720px]:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Show" className="flex rounded-full bg-[#F1F4F8] p-1">
          {VIEWS.map(([v, label]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("rounded-full px-4 py-1.5 text-[13px]", view === v ? "bg-[#0E2A47] font-semibold text-white" : "text-[#46566B] hover:text-[#0E2A47]")}>
              {label}
              {v === "unread" && unread ? ` · ${badgeText(unread)}` : ""}
            </button>
          ))}
        </nav>
        {unread ? (
          <button type="button" onClick={markAll} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] text-[#1D5296] shadow-[0_1px_2px_rgba(14,42,71,0.06)] hover:bg-[#EEF4FC]">
            <CheckCheck className="size-4" aria-hidden />
            Mark all read
          </button>
        ) : null}
      </div>

      <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!category} onClick={() => setCategory(undefined)} className={chip(!category)}>
          All categories
        </button>
        {VISIBLE_CATEGORIES.map((c) => (
          <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={chip(category === c)}>
            {CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      {list.status === "loading" ? (
        <ul aria-busy="true" aria-label="Loading notifications" className="flex flex-col gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="h-16 animate-pulse rounded-2xl bg-[#F1F4F8]" />
          ))}
        </ul>
      ) : list.status === "error" ? (
        <div role="alert" className="flex flex-col items-center gap-3 py-12 text-center text-sm text-[#5E6B7E]">
          Notifications couldn&apos;t load.
          <button type="button" onClick={() => void list.reload()} className="rounded-full bg-[#0E2A47] px-4 py-2 text-[13px] text-white">
            Try again
          </button>
        </div>
      ) : list.items.length ? (
        <>
          <ul className="flex flex-col gap-1">
            {list.items.map((item) => (
              <NotificationItem
                key={item.id}
                item={item}
                busy={list.opening === item.id}
                onOpen={(n) => void list.open(n)}
                actions={
                  <>
                    {!item.read ? (
                      <button type="button" onClick={() => void markRead(item)} aria-label={`Mark "${item.title}" as read`} title="Mark as read" className={iconButton}>
                        <Check className="size-4" aria-hidden />
                      </button>
                    ) : null}
                    <button type="button" onClick={() => void archive(item, !item.archived)} aria-label={`${item.archived ? "Restore" : "Archive"} "${item.title}"`} title={item.archived ? "Restore" : "Archive"} className={iconButton}>
                      {item.archived ? <ArchiveRestore className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
                    </button>
                  </>
                }
              />
            ))}
          </ul>
          {list.nextCursor ? (
            <button type="button" onClick={() => void list.loadMore()} disabled={list.loadingMore} className="self-center rounded-full bg-white px-5 py-2 text-[13px] text-[#0E2A47] shadow-[0_1px_2px_rgba(14,42,71,0.06)] hover:bg-[#F4F6F9] disabled:opacity-60">
              {list.loadingMore ? "Loading…" : "Load more"}
            </button>
          ) : null}
        </>
      ) : (
        <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-[#5E6B7E]">
          <BellOff className="size-7 text-[#A9B6C6]" aria-hidden />
          {view === "unread" ? "You're all caught up." : view === "archived" ? "Nothing archived." : "No notifications here yet."}
        </div>
      )}
    </section>
  );
}
