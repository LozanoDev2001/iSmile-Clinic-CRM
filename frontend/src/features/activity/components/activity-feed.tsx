"use client";

import { useState } from "react";
import Link from "next/link";
import { StaffAvatar } from "@/components/shared/staff-avatar";
import { relativeTime } from "@/features/notifications/format";
import { ROLE_LABELS } from "@backend/config/permissions";
import type { ActivityEntry, ActivityPerson } from "@backend/features/activity/activity.types";
import { ActivityDetailDialog } from "./activity-detail-dialog";

interface FeedProps {
  entries: ActivityEntry[];
  people: Record<string, ActivityPerson>;
  canViewTeam: boolean;
}

/** Name and role for an activity: the role it was done under, or today's role for older events. */
export function actorOf(entry: ActivityEntry, people: Record<string, ActivityPerson>) {
  const person = entry.actorId ? people[entry.actorId] : undefined;
  const role = entry.roleAtTime ?? person?.role;
  return { person, name: person?.name ?? "System", roleLabel: role ? ROLE_LABELS[role] : person ? "No role" : "Automatic" };
}

/** Compact activity list for the dashboard; the activity text opens its details. */
export function ActivityFeed({ entries, people, canViewTeam }: FeedProps) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <ol className="flex flex-col">
        {entries.map((entry) => {
          const { person, name, roleLabel } = actorOf(entry, people);
          return (
            <li key={entry.id} className="flex gap-3 rounded-[14px] px-1.5 py-2.5 transition-colors hover:bg-[#F4F6FA]">
              <StaffAvatar name={name} photo={person?.photo ?? null} className="size-9 text-sm" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  {person && canViewTeam ? (
                    <Link href={`/settings/team?member=${person.id}`} className="font-medium hover:underline">
                      {name}
                    </Link>
                  ) : (
                    <span className="font-medium">{name}</span>
                  )}
                  <span className="text-xs text-[#5E6B7E]">{roleLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(entry.id)}
                  className="text-left text-[13px] text-[#0E2A47] hover:underline focus-visible:outline-2 focus-visible:outline-[#1D5296]"
                >
                  {entry.text}
                  {entry.record ? <span className="text-[#46566B]"> – {entry.record.label}</span> : null}
                </button>
                <span className="text-xs text-[#5E6B7E]">
                  <Link href={entry.module.href} className="hover:text-[#0E2A47] hover:underline">
                    {entry.module.label}
                  </Link>
                  {" · "}
                  <time dateTime={new Date(entry.at).toISOString()} suppressHydrationWarning>
                    {relativeTime(new Date(entry.at))}
                  </time>
                  {entry.status === "failed" ? <span className="ml-1.5 text-[#A1301F]">· Failed</span> : null}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      <ActivityDetailDialog id={open} onClose={() => setOpen(null)} canViewTeam={canViewTeam} />
    </>
  );
}
