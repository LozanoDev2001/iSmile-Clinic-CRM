"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Two or more panels in one card, switched by small tabs, so the card stays short. */
export function CardTabs({ label, tabs }: { label: string; tabs: { id: string; title: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label={label} className="flex self-start rounded-full bg-[#F1F4F8] p-1 print:hidden">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${label}-${t.id}-tab`}
            aria-selected={active === t.id}
            aria-controls={`${label}-${t.id}-panel`}
            onClick={() => setActive(t.id)}
            className={cn(
              "rounded-full px-3 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-[#1D5296]/40",
              active === t.id ? "bg-white font-semibold text-[#0E2A47] shadow-sm" : "text-[#5E6B7E] hover:text-[#0E2A47]",
            )}
          >
            {t.title}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        // The PDF shows every panel under its title, not only the one picked on screen.
        <div key={t.id} role="tabpanel" id={`${label}-${t.id}-panel`} aria-labelledby={`${label}-${t.id}-tab`} className={cn(active !== t.id && "hidden", "print:flex print:flex-col print:gap-1.5")}>
          <span className="hidden text-[11px] font-semibold tracking-[0.06em] text-[#5E6B7E] uppercase print:block">{t.title}</span>
          {t.content}
        </div>
      ))}
    </div>
  );
}
