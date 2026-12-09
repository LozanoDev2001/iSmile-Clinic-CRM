"use client";

import { cn } from "@/lib/utils";
import { GuardedLink } from "./team-workspace";

interface TabNavProps {
  label: string;
  items: { key: string; label: string; href: string }[];
  active: string;
  size?: "md" | "sm";
}

/** Horizontal section navigation; each tab is a link so the server renders only the active section. */
export function TabNav({ label, items, active, size = "md" }: TabNavProps) {
  return (
    <nav aria-label={label} className="flex gap-1.5 overflow-x-auto rounded-full bg-white/60 p-1 [scrollbar-width:none]">
      {items.map((item) => {
        const current = item.key === active;
        return (
          <GuardedLink
            key={item.key}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "flex shrink-0 grow items-center justify-center rounded-full px-3.5 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#1D5296]",
              size === "md" ? "h-10 text-sm" : "h-9 text-[13px]",
              current ? "btn-navy text-white" : "bg-[#F4F6F9] text-[#46566B] hover:text-[#0E2A47]",
            )}
          >
            {item.label}
          </GuardedLink>
        );
      })}
    </nav>
  );
}
