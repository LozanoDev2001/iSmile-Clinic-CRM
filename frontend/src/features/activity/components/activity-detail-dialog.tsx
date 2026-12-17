"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Modal } from "@/components/shared/modal";
import { Pill } from "@/components/shared/pill";
import { StaffAvatar } from "@/components/shared/staff-avatar";
import { CLINIC_TIME_ZONE } from "@/config/clinic";
import { callAction } from "@/lib/call-action";
import { ROLE_LABELS } from "@backend/config/permissions";
import { getActivityDetailAction } from "@backend/features/activity/activity.controller";
import type { ActivityDetail } from "@backend/features/activity/activity.types";

const exact = new Intl.DateTimeFormat("en-PH", { timeZone: CLINIC_TIME_ZONE, weekday: "short", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });

type Loaded = { status: "error"; message: string } | { status: "ready"; detail: ActivityDetail };
type State = { status: "loading" } | Loaded;

/** One activity in full, read when opened; `canViewTeam` decides whether the person links to their account. */
export function ActivityDetailDialog({ id, onClose, canViewTeam }: { id: string | null; onClose: () => void; canViewTeam: boolean }) {
  const [attempt, setAttempt] = useState(0);
  // A result belongs to one activity and one attempt; anything else still counts as loading.
  const key = `${id}:${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; value: Loaded } | null>(null);
  const state: State = loaded?.key === key ? loaded.value : { status: "loading" };

  useEffect(() => {
    if (!id) return;
    let current = true;
    void callAction(() => getActivityDetailAction(id)).then((result) => {
      if (!current) return;
      setLoaded({ key, value: result.success ? { status: "ready", detail: result.data } : { status: "error", message: result.error.message } });
    });
    return () => {
      current = false;
    };
  }, [id, key]);

  return (
    <Modal open={id !== null} onClose={onClose} title="Activity details" className="w-[min(600px,calc(100vw-24px))]">
      {state.status === "loading" ? (
        <p role="status" className="py-8 text-center text-sm text-[#5E6B7E]">
          Loading activity…
        </p>
      ) : state.status === "error" ? (
        <div role="alert" className="flex flex-col items-center gap-3 py-8 text-center text-sm text-[#5E6B7E]">
          <p>{state.message}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="h-9 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm text-[#0E2A47] hover:bg-[#F4F6F9]">
            Try again
          </button>
        </div>
      ) : (
        <DetailBody detail={state.detail} canViewTeam={canViewTeam} />
      )}
    </Modal>
  );
}

function DetailBody({ detail, canViewTeam }: { detail: ActivityDetail; canViewTeam: boolean }) {
  const { entry, person, changes, ip } = detail;
  const name = person?.name ?? "System";
  const facts: [string, ReactNode][] = [
    ["Action", entry.text],
    [
      "Module",
      <Link key="module" href={entry.module.href} className="text-[#1D5296] underline underline-offset-2 hover:text-[#0E2A47]">
        {entry.module.label}
      </Link>,
    ],
    [
      "Record",
      entry.record?.href ? (
        <Link key="record" href={entry.record.href} className="text-[#1D5296] underline underline-offset-2 hover:text-[#0E2A47]">
          {entry.record.label}
        </Link>
      ) : (
        (entry.record?.label ?? "—")
      ),
    ],
    ["Date & time", exact.format(new Date(entry.at))],
    ["Role at the time", entry.roleAtTime ? ROLE_LABELS[entry.roleAtTime] : "Not recorded"],
    ["Result", <Pill key="result" tone={entry.status === "failed" ? "red" : "green"}>{entry.status === "failed" ? "Failed" : "Succeeded"}</Pill>],
    ...(ip ? ([["IP address", ip]] as [string, string][]) : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <StaffAvatar name={name} photo={person?.photo ?? null} className="size-11" />
        <div className="flex min-w-0 flex-col">
          {person && canViewTeam ? (
            <Link href={`/settings/team?member=${person.id}`} className="truncate font-medium hover:underline">
              {name}
            </Link>
          ) : (
            <span className="truncate font-medium">{name}</span>
          )}
          <span className="text-xs text-[#5E6B7E]">
            {person?.role ? `${ROLE_LABELS[person.role]} today` : person ? "No role" : "Automatic or website event"}
            {person?.deactivated ? " · Deactivated" : ""}
          </span>
        </div>
      </div>

      <dl className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
        {facts.map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-[#5E6B7E]">{term}</dt>
            <dd className="[overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>

      {changes.length ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">What changed</h3>
          <div className="overflow-x-auto rounded-[14px] border border-[#E3E8EF] bg-white">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#F4F6FA] text-xs text-[#5E6B7E]">
                <tr>
                  <th scope="col" className="px-3 py-2 font-normal">Field</th>
                  <th scope="col" className="px-3 py-2 font-normal">Previous value</th>
                  <th scope="col" className="px-3 py-2 font-normal">New value</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((c) => (
                  <tr key={c.field} className="border-t border-[#EDF0F4] align-top">
                    <th scope="row" className="px-3 py-2 font-normal text-[#46566B]">{c.field}</th>
                    <td className="px-3 py-2 [overflow-wrap:anywhere]">{c.before ?? "—"}</td>
                    <td className="px-3 py-2 [overflow-wrap:anywhere]">{c.after ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      <p className="text-xs text-[#5E6B7E]">Activity records are written by the system and cannot be edited or deleted.</p>
    </div>
  );
}
