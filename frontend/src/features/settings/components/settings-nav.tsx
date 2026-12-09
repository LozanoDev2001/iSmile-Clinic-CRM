"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { badgeText } from "@/features/notifications/format";
import { useNotificationSummary } from "@/features/notifications/notification-store";
import type { SettingsSection } from "./settings-sections";

const NOTIFICATIONS_HREF = "/settings/notifications";

/** The sections this person may open; the shell filters them by permission. */
export function SettingsNav({ sections }: { sections: SettingsSection[] }) {
  const pathname = usePathname();
  const { unread } = useNotificationSummary();
  return (
    <nav aria-label="Settings sections" className="glass-card relative flex gap-1 overflow-x-auto rounded-[24px] p-3 [scrollbar-width:none] xl:flex-col">
      {sections.map((section) => {
        const active = !!section.href && pathname.startsWith(section.href);
        const body = (
          <>
            {section.mia ? (
              <span className="fill-orange grid size-7 shrink-0 place-items-center rounded-full text-xs font-medium text-[#0E2A47]">M</span>
            ) : null}
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-2 text-[15px] whitespace-nowrap">
                {section.title}
                {section.href ? null : <span className="rounded-full bg-[#EEF1F5] px-1.5 text-[10px] text-[#5E6B7E]">Soon</span>}
                {section.href === NOTIFICATIONS_HREF && unread ? (
                  <span className="rounded-full bg-[#F39A1E] px-1.5 text-[11px] font-medium text-[#0E2A47]">
                    {badgeText(unread)}
                    <span className="sr-only"> unread</span>
                  </span>
                ) : null}
              </span>
              <span className="hidden text-xs text-[#5E6B7E] xl:block">{section.description}</span>
            </span>
          </>
        );
        const className = cn(
          "flex shrink-0 items-center gap-2.5 rounded-[18px] px-3.5 py-2.5 xl:py-3",
          active ? "bg-[#DCEAFB]/80" : section.href ? "hover:bg-[#F4F6F9]" : "opacity-60",
        );
        return section.href ? (
          <Link key={section.title} href={section.href} aria-current={active ? "page" : undefined} className={className}>
            {body}
          </Link>
        ) : (
          <div key={section.title} className={className} aria-disabled="true">
            {body}
          </div>
        );
      })}
    </nav>
  );
}
