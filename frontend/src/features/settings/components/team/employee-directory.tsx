"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Pill } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import { searchTeamAction } from "@backend/features/users/users.controller";
import type { MEMBER_FILTERS } from "@backend/features/users/user.schema";
import type { TeamPage } from "@backend/features/users/users.types";
import { MemberAvatar } from "./member-avatar";
import { GuardedLink, useTeamWorkspace } from "./team-workspace";
import { STATUS_PILL, memberHref, memberSubtitle, providerWarning, type MemberTab } from "./team-routes";
import { callAction } from "@/lib/call-action";

const SEARCH_DELAY_MS = 300;
type Filter = (typeof MEMBER_FILTERS)[number];
type Results = TeamPage & { page: number };

const FILTERS: { key: Filter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "ACTIVE", label: "Active" },
  { key: "INVITED", label: "Invited" },
  { key: "DEACTIVATED", label: "Deactivated" },
];

interface EmployeeDirectoryProps {
  /** First page of "All", rendered with the page so the list shows without a second request. */
  initial: TeamPage;
  selectedId?: string;
  tab: MemberTab;
  className?: string;
}

/** Searchable, filterable employee list; pages come from the server, so thousands of accounts never load at once. */
export function EmployeeDirectory({ initial, selectedId, tab, className }: EmployeeDirectoryProps) {
  const { directoryVersion } = useTeamWorkspace();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const cache = useRef(new Map<string, Results>([["ALL|", { ...initial, page: 0 }]]));
  const [results, setResults] = useState<Results | null>({ ...initial, page: 0 });
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const seenVersion = useRef(directoryVersion);
  const key = `${filter}|${search}`;

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const load = async (page: number) => {
    const request = ++latest.current;
    setLoading(true);
    setFailed(false);
    const result = await callAction(() => searchTeamAction({ q: search, status: filter, page }));
    // A newer search, filter or refresh has started; its answer wins.
    if (request !== latest.current) return;
    setLoading(false);
    if (!result.success) return setFailed(true);
    const previous = page ? (cache.current.get(key)?.members ?? []) : [];
    const seen = new Set(previous.map((m) => m.id));
    const next = { members: [...previous, ...result.data.members.filter((m) => !seen.has(m.id))], hasMore: result.data.hasMore, page };
    cache.current.set(key, next);
    setResults(next);
  };

  useEffect(() => {
    if (seenVersion.current !== directoryVersion) {
      seenVersion.current = directoryVersion;
      cache.current.clear();
    }
    const cached = cache.current.get(key);
    if (cached) {
      latest.current++;
      setLoading(false);
      setResults(cached);
      return;
    }
    setResults(null);
    void load(0);
    // load reads the same key, search and filter this effect depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, directoryVersion]);

  return (
    <section aria-label="Employees" className={cn("glass-card min-w-0 flex-col gap-3 rounded-[24px] p-4", className)}>
      <h2 className="shrink-0 px-1 text-lg font-medium">Employees</h2>
      <label className="relative flex shrink-0 items-center">
        <Search className="pointer-events-none absolute left-3 size-4 text-[#5E6B7E]" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, email, role or title"
          aria-label="Search employees"
          maxLength={80}
          className="h-10 w-full rounded-full border border-[#D5DCE5] bg-white pr-9 pl-9 text-sm outline-none focus-visible:border-[#1D5296] focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-1.5 grid size-7 place-items-center rounded-full text-[#5E6B7E] hover:bg-[#F4F6F9]">
            <X className="size-3.5" aria-hidden />
          </button>
        ) : null}
      </label>
      <div role="radiogroup" aria-label="Filter by account status" className="flex shrink-0 gap-1 overflow-x-auto py-0.5 [scrollbar-width:none]">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="radio"
            aria-checked={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "h-8 shrink-0 rounded-full border px-3 text-[13px]",
              filter === f.key ? "border-transparent btn-navy text-white" : "border-[#D5DCE5] bg-white text-[#46566B] hover:text-[#0E2A47]",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1" aria-busy={loading}>
        {failed ? (
          <p className="flex flex-wrap items-center justify-center gap-2 py-6 text-center text-[13px] text-[#A1301F]">
            Couldn’t load employees.
            <button type="button" onClick={() => void load(results?.page ?? 0)} className="font-medium underline">
              Try again
            </button>
          </p>
        ) : !results ? (
          <ul aria-hidden className="flex flex-col gap-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="h-14 animate-pulse rounded-2xl bg-[#F4F6F9]" />
            ))}
          </ul>
        ) : results.members.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#5E6B7E]">{search ? `No one matches “${search}”.` : "No employees here."}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {results.members.map((member) => {
              const selected = member.id === selectedId;
              const warning = providerWarning(member);
              return (
                <li key={member.id}>
                  <GuardedLink
                    href={memberHref(member.id, tab)}
                    aria-current={selected ? "true" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-2xl border-[1.5px] px-2 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#1D5296]",
                      selected ? "border-[#1D5296] bg-white/80" : "border-transparent hover:bg-[#F4F6F9]",
                      member.status === "DEACTIVATED" && "opacity-70",
                    )}
                  >
                    <MemberAvatar member={member} className="size-10 text-[13px]" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="line-clamp-2 text-sm leading-snug" title={member.name}>{member.name}</span>
                      <span className="truncate text-xs text-[#5E6B7E]">{memberSubtitle(member)}</span>
                      {warning || member.locked ? (
                        <span className="mt-0.5 flex flex-wrap gap-1">
                          {member.locked ? <Pill tone="red">Locked</Pill> : null}
                          {warning ? <Pill tone={warning.tone}>{warning.label}</Pill> : null}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-[#5E6B7E]">
                      <span className={cn("size-2 rounded-full", { ACTIVE: "bg-[#2E9E63]", INVITED: "bg-[#F39A1E]", DEACTIVATED: "bg-[#B8C2CF]" }[member.status])} aria-hidden />
                      <span className="max-sm:sr-only">{STATUS_PILL[member.status].label}</span>
                    </span>
                  </GuardedLink>
                </li>
              );
            })}
            {results.hasMore ? (
              <li>
                <button type="button" disabled={loading} onClick={() => void load(results.page + 1)} className="h-9 w-full rounded-xl text-[13px] text-[#1D5296] hover:bg-[#F4F6F9] disabled:opacity-60">
                  {loading ? "Loading…" : "Show more"}
                </button>
              </li>
            ) : null}
          </ul>
        )}
      </div>
    </section>
  );
}
