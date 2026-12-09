"use client";

import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

// List/detail pages that show one screen at a time on small widths (Patients, Messaging).
const scrollKey = (listUrl: string) => `list-scroll:${listUrl}`;
const currentUrl = () => `${window.location.pathname}${window.location.search}`;

interface ListScreenProps {
  /** Media query for the widths where list and detail are separate screens. */
  singleScreen: string;
  /** Animation class added when returning from a detail screen (a literal, so Tailwind generates it). */
  returnClass: string;
  className?: string;
  children: ReactNode;
}

/** The list as its own screen: remembers where it was scrolled and slides back in on return. */
export function ListScreen({ singleScreen, returnClass, className, children }: ListScreenProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const key = scrollKey(currentUrl());
    const saved = sessionStorage.getItem(key);
    if (saved === null) return;
    sessionStorage.removeItem(key);
    if (!window.matchMedia(singleScreen).matches) return;
    window.scrollTo(0, Number(saved) || 0);
    ref.current?.classList.add(returnClass);
  }, [singleScreen, returnClass]);

  const rememberScroll = (event: MouseEvent<HTMLDivElement>) => {
    if (!window.matchMedia(singleScreen).matches) return;
    if (!(event.target as Element).closest("a[data-detail-link]")) return;
    sessionStorage.setItem(scrollKey(currentUrl()), String(window.scrollY));
  };

  return (
    <div ref={ref} onClickCapture={rememberScroll} className={cn("min-w-0", className)}>
      {children}
    </div>
  );
}

/** Sticky back bar over a detail screen; its presence also hides the phone's bottom menu. */
export function BackToList({ href, label, className }: { href: string; label: string; className: string }) {
  // Opened by a direct link: there is no remembered position, so the list starts at the top.
  const ensureScroll = () => {
    if (sessionStorage.getItem(scrollKey(href)) === null) sessionStorage.setItem(scrollKey(href), "0");
  };

  return (
    <div data-hides-phone-nav className={cn("glass-card sticky top-[env(safe-area-inset-top)] z-30 rounded-full p-1 backdrop-blur-md", className)}>
      <Link href={href} scroll={false} onClick={ensureScroll} className="inline-flex h-11 items-center gap-2 rounded-full pr-4 pl-2 text-[15px] font-medium text-[#0E2A47] hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-[#1D5296] active:bg-white/80">
        <ArrowLeft className="size-5" aria-hidden />
        {label}
      </Link>
    </div>
  );
}
