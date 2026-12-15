"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CLINIC_TIME_ZONE } from "@/config/clinic";
import { cn } from "@/lib/utils";
import { getAccessLogPageAction } from "@backend/features/users/users.controller";
import type { ACCESS_LOG_TYPES } from "@backend/features/users/user.schema";
import type { AccessLogEntry, AccessLogPage } from "@backend/features/users/users.types";
import { TEAM_PATH } from "./team-routes";
import { buttonClass } from "./team-workspace";
import { callAction } from "@/lib/call-action";

type LogType = (typeof ACCESS_LOG_TYPES)[number];

const TYPE_LABELS: Record<LogType, string> = {
  all: "All events",
  invitations: "Invitations",
  roles: "Roles and titles",
  permissions: "Permissions",
  status: "Account status",
  sign_in: "Passwords and sessions",
  policies: "Clinic policies",
  clinical: "Clinical profile and hours",
};

const TONE_DOT: Record<AccessLogEntry["tone"], string> = {
  grant: "bg-[#2E9E63]",
  revoke: "bg-[#D9483B]",
  change: "bg-[#F39A1E]",
  neutral: "bg-[#1D5296]",
};

const when = new Intl.DateTimeFormat("en-GB", { timeZone: CLINIC_TIME_ZONE, day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const field = "h-10 rounded-full border border-[#D5DCE5] bg-white px-3.5 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15";

interface AccessLogViewProps {
  initial: AccessLogPage;
  filters: { type: LogType; from?: string; to?: string };
}

/** Account and security events, newest first; filters live in the URL and later pages load on request. */
export function AccessLogView({ initial, filters }: AccessLogViewProps) {
  const router = useRouter();
  const [entries, setEntries] = useState(initial.entries);
  const [next, setNext] = useState(initial.next);
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams({ view: "logs" });
    for (const key of ["type", "from", "to"]) {
      const value = String(data.get(key) ?? "");
      if (value && value !== "all") params.set(key, value);
    }
    router.push(`${TEAM_PATH}?${params.toString()}`, { scroll: false });
  };

  const loadMore = async () => {
    if (!next || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    const result = await callAction(() => getAccessLogPageAction({ ...filters, after: next }));
    inFlight.current = false;
    setLoading(false);
    if (!result.success) return void toast.error(result.error.message);
    const seen = new Set(entries.map((e) => e.id));
    setEntries((list) => [...list, ...result.data.entries.filter((e) => !seen.has(e.id))]);
    setNext(result.data.next);
  };

  return (
    <section aria-label="Access logs" className="glass-card flex min-w-0 flex-col gap-4 rounded-[24px] p-5">
      <div className="flex flex-col">
        <h2 className="text-lg font-medium">Access logs</h2>
        <p className="text-[13px] text-[#5E6B7E]">Invitations, role and permission changes, account status, password and session actions. Records cannot be edited.</p>
      </div>

      <form onSubmit={apply} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-[#46566B]">
          Event
          <select name="type" defaultValue={filters.type} className={field}>
            {(Object.keys(TYPE_LABELS) as LogType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#46566B]">
          From
          <input type="date" name="from" defaultValue={filters.from} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[#46566B]">
          To
          <input type="date" name="to" defaultValue={filters.to} className={field} />
        </label>
        <button type="submit" className={buttonClass.navy}>
          Apply
        </button>
        {filters.type !== "all" || filters.from || filters.to ? (
          <button type="button" onClick={() => router.push(`${TEAM_PATH}?view=logs`, { scroll: false })} className={buttonClass.soft}>
            Clear
          </button>
        ) : null}
      </form>

      {entries.length ? (
        <div className="flex flex-col">
          <div aria-hidden className="hidden grid-cols-[170px_150px_minmax(0,1fr)] gap-3 border-b border-[#EDF0F4] pb-2 text-xs text-[#5E6B7E] md:grid">
            <span>When</span>
            <span>Event</span>
            <span>Details</span>
          </div>
          <ol className="flex flex-col">
            {entries.map((entry) => (
              <li key={entry.id} className="grid gap-1 border-b border-[#EDF0F4] py-2.5 last:border-0 md:grid-cols-[170px_150px_minmax(0,1fr)] md:gap-3">
                <time dateTime={new Date(entry.at).toISOString()} className="text-xs text-[#5E6B7E] md:text-[13px]">
                  {when.format(new Date(entry.at))}
                </time>
                <span className="flex items-center gap-2 text-[13px] text-[#46566B]">
                  <span className={cn("size-2 shrink-0 rounded-full", TONE_DOT[entry.tone])} aria-hidden />
                  {TYPE_LABELS[entry.type]}
                </span>
                <span className="text-sm [overflow-wrap:anywhere]">{entry.text}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="py-6 text-center text-sm text-[#5E6B7E]">No events match these filters.</p>
      )}

      {next ? (
        <button type="button" disabled={loading} onClick={() => void loadMore()} className={cn(buttonClass.soft, "self-center")}>
          {loading ? "Loading…" : "Load older events"}
        </button>
      ) : null}
    </section>
  );
}
