"use client";

import type { ReactNode } from "react";
import type { NotificationDto } from "@backend/features/notifications/notifications.types";
import { cn } from "@/lib/utils";
import { CATEGORY_LABELS, PRIORITY_DOT, PRIORITY_LABEL, relativeTime } from "../format";

/** One notification row: unread marker, priority, title, text and when. Clicking opens it. */
export function NotificationItem({ item, onOpen, busy, actions, compact = false }: { item: NotificationDto; onOpen: (item: NotificationDto) => void; busy?: boolean; actions?: ReactNode; compact?: boolean }) {
  return (
    <li className={cn("group relative flex items-start gap-3 rounded-2xl px-3 py-2.5 transition-colors", item.read ? "hover:bg-[#F4F6F9]" : "bg-[#EEF4FC] hover:bg-[#E4EEFB]")}>
      <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", PRIORITY_DOT[item.priority], item.read && "opacity-40")} aria-hidden />
      <button type="button" onClick={() => onOpen(item)} disabled={busy} className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-[#1D5296]/40 disabled:opacity-60">
        <span className={cn("w-full text-[13px] leading-snug text-[#0E2A47] [overflow-wrap:anywhere]", !item.read && "font-semibold")}>{item.title}</span>
        {item.body && !compact ? <span className="w-full text-xs leading-snug text-[#46566B] [overflow-wrap:anywhere]">{item.body}</span> : null}
        <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#5E6B7E]">
          <time dateTime={new Date(item.createdAt).toISOString()}>{relativeTime(new Date(item.createdAt))}</time>
          <span aria-hidden>·</span>
          <span>{CATEGORY_LABELS[item.category]}</span>
          {item.priority === "high" ? <span className="rounded-full bg-[#FDECEA] px-1.5 py-px text-[10px] font-semibold text-[#B42318]">Priority</span> : null}
        </span>
        <span className="sr-only">
          {item.read ? "Read" : "Unread"}, {PRIORITY_LABEL[item.priority]}
        </span>
      </button>
      {actions ? <span className="flex shrink-0 items-center gap-1">{actions}</span> : null}
    </li>
  );
}
