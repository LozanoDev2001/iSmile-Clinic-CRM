"use client";

import { useState } from "react";
import Link from "next/link";
import { Pill } from "@/components/shared/pill";
import { StaffAvatar } from "@/components/shared/staff-avatar";
import { CLINIC_TIME_ZONE } from "@/config/clinic";
import type { ActivityEntry, ActivityPerson } from "@backend/features/activity/activity.types";
import { ActivityDetailDialog } from "./activity-detail-dialog";
import { ActivityFeed, actorOf } from "./activity-feed";

const when = new Intl.DateTimeFormat("en-PH", { timeZone: CLINIC_TIME_ZONE, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const link = "text-[#1D5296] hover:text-[#0E2A47] hover:underline";

/** The activity history as a table on wide screens and the compact feed on small ones. */
export function ActivityTable({ entries, people, canViewTeam }: { entries: ActivityEntry[]; people: Record<string, ActivityPerson>; canViewTeam: boolean }) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <div className="md:hidden">
        <ActivityFeed entries={entries} people={people} canViewTeam={canViewTeam} />
      </div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[880px] text-left text-[13px]">
          <thead className="border-b border-[#EDF0F4] text-xs text-[#5E6B7E]">
            <tr>
              {["User", "Role", "Action", "Module", "Record", "Date & time", "Status"].map((h) => (
                <th key={h} scope="col" className="px-2 py-2.5 font-normal">
                  {h}
                </th>
              ))}
              <th scope="col" className="px-2 py-2.5 font-normal">
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const { person, name, roleLabel } = actorOf(entry, people);
              return (
                <tr key={entry.id} className="border-b border-[#EDF0F4] align-middle transition-colors last:border-0 hover:bg-[#F4F6FA]">
                  <td className="px-2 py-2.5">
                    <span className="flex items-center gap-2.5">
                      <StaffAvatar name={name} photo={person?.photo ?? null} className="size-8 text-sm" />
                      {person && canViewTeam ? (
                        <Link href={`/settings/team?member=${person.id}`} className="font-medium hover:underline">
                          {name}
                        </Link>
                      ) : (
                        <span className="font-medium">{name}</span>
                      )}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 whitespace-nowrap text-[#46566B]">{roleLabel}</td>
                  <td className="px-2 py-2.5">{entry.text}</td>
                  <td className="px-2 py-2.5 whitespace-nowrap">
                    <Link href={entry.module.href} className={link}>
                      {entry.module.label}
                    </Link>
                  </td>
                  <td className="max-w-[200px] px-2 py-2.5 [overflow-wrap:anywhere]">
                    {entry.record?.href ? (
                      <Link href={entry.record.href} className={link}>
                        {entry.record.label}
                      </Link>
                    ) : (
                      (entry.record?.label ?? <span className="text-[#5E6B7E]">—</span>)
                    )}
                  </td>
                  <td className="px-2 py-2.5 whitespace-nowrap text-[#46566B]">
                    <time dateTime={new Date(entry.at).toISOString()}>{when.format(new Date(entry.at))}</time>
                  </td>
                  <td className="px-2 py-2.5">
                    <Pill tone={entry.status === "failed" ? "red" : "green"}>{entry.status === "failed" ? "Failed" : "Succeeded"}</Pill>
                  </td>
                  <td className="px-2 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setOpen(entry.id)}
                      className="h-8 rounded-full border border-[#D5DCE5] bg-white px-3 text-xs text-[#0E2A47] hover:bg-[#F4F6F9] focus-visible:outline-2 focus-visible:outline-[#1D5296]"
                    >
                      View<span className="sr-only"> details: {entry.text}</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ActivityDetailDialog id={open} onClose={() => setOpen(null)} canViewTeam={canViewTeam} />
    </>
  );
}
