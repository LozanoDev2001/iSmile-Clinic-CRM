"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";

// How close to the bottom still counts as "reading the latest messages".
const NEAR_BOTTOM_PX = 120;

const pinToBottom = (el: HTMLElement, behavior: ScrollBehavior = "auto") =>
  el.scrollTo({ top: el.scrollHeight, behavior });

/** Chat history that opens at the latest message and follows new ones only while the reader is at the bottom; mount with key={conversationId}. */
export function ChatScroller({
  latestId,
  latestOutbound,
  className,
  children,
}: {
  latestId: string | null;
  latestOutbound: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const shownLatest = useRef(latestId);
  const [away, setAway] = useState(false);
  const [seenId, setSeenId] = useState(latestId);

  useLayoutEffect(() => {
    if (ref.current) pinToBottom(ref.current);
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || latestId === shownLatest.current) return;
    shownLatest.current = latestId;
    if (latestOutbound || atBottom.current) pinToBottom(el, "smooth");
  }, [latestId, latestOutbound]);

  // The composer and Mia's draft change the history's height; keep the reader at the bottom if they were there.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (atBottom.current) pinToBottom(el);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    atBottom.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    setAway(!atBottom.current);
    if (atBottom.current) setSeenId(latestId);
  };

  const unread = away && latestId !== seenId;
  return (
    <div className="relative flex min-h-0 flex-col inbox:flex-1">
      <div
        ref={ref}
        onScroll={onScroll}
        className={cn(
          "flex min-h-0 flex-col overflow-y-auto overscroll-contain",
          className,
        )}
      >
        {children}
      </div>
      {away ? (
        <button
          type="button"
          onClick={() => ref.current && pinToBottom(ref.current, "smooth")}
          className="absolute bottom-3 left-1/2 inline-flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#0E2A47] px-4 text-sm text-white shadow-[0_6px_18px_rgba(14,42,71,.25)]"
        >
          <ArrowDown className="size-4" aria-hidden />
          {unread ? "New messages" : "Jump to latest"}
        </button>
      ) : null}
    </div>
  );
}
