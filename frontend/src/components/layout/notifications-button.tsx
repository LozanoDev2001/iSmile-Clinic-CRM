"use client";

import { useId, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Bell, BellOff, CheckCheck, X } from "lucide-react";
import { toast } from "sonner";
import { markNotificationsReadAction } from "@backend/features/notifications/notifications.controller";
import { NotificationItem } from "@/features/notifications/components/notification-item";
import { badgeText } from "@/features/notifications/format";
import { announceChange, useNotificationSummary } from "@/features/notifications/notification-store";
import { useNotificationList } from "@/features/notifications/use-notification-list";
import { cn } from "@/lib/utils";

const TRIGGER = {
  topbar: "glass-pill size-11 text-[#0E2A47] sm:size-[52px]",
  rail: "size-[42px] border border-[#3A74B6] text-[#EAF1FA] hover:bg-white/10",
};
const NOTIFICATION_CENTRE = "/settings/notifications";
const DROPDOWN_SIZE = 10;

function Panel({ id, onClose }: { id: string; onClose: () => void }) {
  const [view, setView] = useState<"all" | "unread">("all");
  const { unread } = useNotificationSummary();
  const list = useNotificationList({ status: view, limit: DROPDOWN_SIZE });

  const markAll = async () => {
    const result = await markNotificationsReadAction("all").catch(() => null);
    if (!result?.success) return toast.error("Couldn't mark them as read. Try again.");
    announceChange();
    void list.reload();
  };

  return (
    <section
      id={id}
      aria-label="Notifications"
      className="motion-pop fixed top-[72px] right-3 z-[70] flex max-h-[min(640px,calc(100dvh-96px))] w-[400px] max-w-[calc(100vw-24px)] flex-col gap-2.5 rounded-[20px] bg-white p-4 text-[#0E2A47] shadow-[0_18px_50px_rgba(14,42,71,.25)] sm:top-[82px] sm:right-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] font-semibold">
          Notifications{unread ? <span className="ml-1.5 text-[13px] font-normal text-[#5E6B7E]">· {badgeText(unread)} unread</span> : null}
        </span>
        <span className="flex items-center gap-1.5">
          {unread ? (
            <button type="button" onClick={markAll} className="inline-flex h-[34px] items-center gap-1.5 rounded-full px-3 text-xs text-[#1D5296] hover:bg-[#EEF4FC]">
              <CheckCheck className="size-4" aria-hidden />
              Mark all read
            </button>
          ) : null}
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-[34px] place-items-center rounded-full bg-[#EEF1F5]">
            <X className="size-4" aria-hidden />
          </button>
        </span>
      </div>
      <div role="group" aria-label="Show" className="flex self-start rounded-full bg-[#F1F4F8] p-1">
        {(["all", "unread"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("rounded-full px-3 py-1 text-xs", view === v ? "bg-white font-semibold shadow-sm" : "text-[#5E6B7E]")}>
            {v === "all" ? "All" : "Unread"}
          </button>
        ))}
      </div>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        {list.status === "loading" ? (
          <ul aria-busy="true" aria-label="Loading notifications" className="flex flex-col gap-2">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i} className="h-14 animate-pulse rounded-2xl bg-[#F1F4F8]" />
            ))}
          </ul>
        ) : list.status === "error" ? (
          <div role="alert" className="flex flex-col items-center gap-2 py-6 text-center text-[13px] text-[#5E6B7E]">
            Notifications couldn&apos;t load.
            <button type="button" onClick={() => void list.reload()} className="rounded-full bg-[#EEF1F5] px-3 py-1.5 text-xs text-[#0E2A47]">
              Try again
            </button>
          </div>
        ) : list.items.length ? (
          <ul className="flex flex-col gap-1">
            {list.items.map((item) => (
              <NotificationItem key={item.id} item={item} busy={list.opening === item.id} onOpen={(n) => void list.open(n, onClose)} />
            ))}
          </ul>
        ) : (
          <p className="flex flex-col items-center gap-2 py-8 text-center text-[13px] text-[#5E6B7E]">
            <BellOff className="size-6 text-[#A9B6C6]" aria-hidden />
            {view === "unread" ? "You're all caught up." : "No notifications yet. Requests and alerts for you will show up here."}
          </p>
        )}
      </div>
      <Link href={NOTIFICATION_CENTRE} onClick={onClose} className="rounded-full bg-[#F4F6F9] py-2 text-center text-[13px] font-medium text-[#1D5296] hover:bg-[#EEF1F5]">
        Open notification centre
      </Link>
    </section>
  );
}

/** The bell with a live unread badge; the count and list only ever include what this user may see. */
export function NotificationsButton({ variant = "topbar" }: { variant?: keyof typeof TRIGGER }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { unread } = useNotificationSummary();
  const isRail = variant === "rail";
  const label = unread ? `Notifications, ${unread} unread` : "Notifications";
  const triggerClass = cn("relative grid shrink-0 place-items-center rounded-full", TRIGGER[variant]);
  const bell = (
    <>
      <Bell className={isRail ? "size-[19px]" : "size-5"} strokeWidth={1.8} aria-hidden />
      {unread ? (
        <span className={cn("absolute grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#D9483B] px-1 text-[10px] leading-none font-semibold text-white ring-2", isRail ? "-top-1 -right-1 ring-[#1D5296]" : "top-0.5 right-0.5 ring-white")} aria-hidden>
          {badgeText(unread)}
        </span>
      ) : null}
    </>
  );
  // The sidebar bell goes straight to the full list; the top bar keeps the quick dropdown.
  if (isRail) {
    return (
      <Link href={NOTIFICATION_CENTRE} aria-label={label} className={triggerClass}>
        {bell}
      </Link>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label={label} aria-expanded={open} aria-controls={panelId} className={triggerClass}>
        {bell}
      </button>
      {/* Portalled so the sidebar's stacking context can't let page content paint over the panel. */}
      {open
        ? createPortal(
            <>
              <button type="button" aria-label="Close notifications" className="fixed inset-0 z-[69] cursor-default" onClick={() => setOpen(false)} />
              <Panel id={panelId} onClose={() => setOpen(false)} />
            </>,
            document.body,
          )
        : null}
    </>
  );
}
