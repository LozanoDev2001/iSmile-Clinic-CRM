"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, Loader2, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TreatmentCategoryTab, TreatmentPage, TreatmentSearchInput } from "@backend/features/catalog/catalog.types";
import type { ActionResult } from "@backend/lib/api/response";
import { callAction } from "@/lib/call-action";

const SEARCH_DELAY_MS = 300;
const ALL = "all";

type Results = { items: { id: string; name: string }[]; hasMore: boolean; page: number };

/** A chosen treatment; inactive ones have since been taken off the price list. */
export interface SelectedTreatment {
  id: string;
  name: string;
  active: boolean;
}

interface TreatmentSelectorProps {
  value: SelectedTreatment[];
  categories: TreatmentCategoryTab[];
  /** Server action that returns one page of treatments; the caller's permission decides who may search. */
  search: (query: TreatmentSearchInput) => Promise<ActionResult<TreatmentPage>>;
  max: number;
  /** Singular, lower case: "treatment" or "service". */
  noun: string;
  /** Marks the first tag as the main choice. */
  highlightFirst?: boolean;
  /** Saves or applies a confirmed list; resolves false when it failed, so the pending choice is kept for a retry. */
  onConfirm: (next: SelectedTreatment[]) => Promise<boolean>;
  disabled?: boolean;
}

/** Selected treatments as tags, with a categorized, searchable picker that pages results from the server. */
export function TreatmentSelector({ value, categories, search: searchAction, max, noun, highlightFirst, onConfirm, disabled }: TreatmentSelectorProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<SelectedTreatment[]>(value);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(ALL);
  const [results, setResults] = useState<Results | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const cache = useRef(new Map<string, Results>());
  const latest = useRef(0);
  const listRef = useRef<HTMLUListElement>(null);
  const shown = open ? draft : value;
  const busy = disabled || saving;
  const selectedIds = new Set(draft.map((t) => t.id));
  const key = `${category}|${search}`;

  // Typing settles for a moment before searching, so fast typing sends one request.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const load = async (page: number) => {
    const request = ++latest.current;
    setLoading(true);
    setLoadError(false);
    const result = await callAction(() => searchAction({ q: search, category, page }));
    // A newer search or tab has started since; its result wins.
    if (request !== latest.current) return;
    setLoading(false);
    if (!result.success) return setLoadError(true);
    const previous = page ? (cache.current.get(key)?.items ?? []) : [];
    const next = { items: [...previous, ...result.data.items.filter((i) => !previous.some((p) => p.id === i.id))], hasMore: result.data.hasMore, page };
    cache.current.set(key, next);
    setResults(next);
  };

  useEffect(() => {
    if (!open) return;
    const cached = cache.current.get(key);
    if (cached) {
      latest.current++;
      setLoading(false);
      setResults(cached);
      return;
    }
    setResults(null);
    void load(0);
    // load reads the same key, search and category this effect depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key]);

  const start = () => {
    setDraft(value);
    setSaveError(false);
    setOpen(true);
  };

  const cancel = () => {
    setOpen(false);
    setDraft(value);
    setQuery("");
    setSaveError(false);
  };

  const toggle = (item: { id: string; name: string }) =>
    setDraft((list) => (list.some((t) => t.id === item.id) ? list.filter((t) => t.id !== item.id) : list.length < max ? [...list, { ...item, active: true }] : list));

  const confirm = async (next: SelectedTreatment[]) => {
    setSaving(true);
    setSaveError(false);
    const ok = await onConfirm(next);
    setSaving(false);
    if (!ok) return setSaveError(true);
    setOpen(false);
    setQuery("");
  };

  const removeTag = (id: string) => (open ? setDraft((list) => list.filter((t) => t.id !== id)) : void confirm(value.filter((t) => t.id !== id)));

  // Arrow keys move between treatments; Tab still leaves the list.
  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("button[data-treatment]") ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = buttons[index + (event.key === "ArrowDown" ? 1 : -1)];
    if (next) {
      event.preventDefault();
      next.focus();
    }
  };

  const dirty = draft.map((t) => t.id).join() !== value.map((t) => t.id).join();

  const tabs = [{ key: ALL, label: "All" }, ...categories];

  return (
    <div className="flex min-w-0 flex-col gap-2" onKeyDown={(e) => open && e.key === "Escape" && (e.stopPropagation(), e.preventDefault(), cancel())}>
      <div className="flex flex-wrap items-center gap-1.5">
        {shown.map((t, i) => (
          <span
            key={t.id}
            className={cn(
              "inline-flex max-w-full min-h-8 items-center gap-1 rounded-full border py-1 pr-1 pl-3 text-[13px] leading-snug",
              highlightFirst && i === 0 ? "border-[#1D5296] bg-[#E4EEFB]" : "border-[#D5DCE5] bg-white",
              !t.active && "border-dashed text-[#5E6B7E]",
            )}
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {t.name}
              {t.active ? null : <span className="text-[11px]"> · off the service list</span>}
            </span>
            <button
              type="button"
              aria-label={`Remove ${t.name}`}
              disabled={busy}
              onClick={() => removeTag(t.id)}
              className="grid size-7 shrink-0 place-items-center rounded-full text-[#5E6B7E] hover:bg-[#F4F6F9] focus-visible:outline-2 focus-visible:outline-[#1D5296] disabled:opacity-50"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
        {shown.length ? (
          <span className="text-xs text-[#5E6B7E]">{shown.length} selected</span>
        ) : (
          <span className="text-[13px] text-[#7A4300]">No {noun}s chosen yet</span>
        )}
      </div>

      {open ? null : (
        <button
          type="button"
          disabled={busy}
          onClick={start}
          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-[#B8C2CF] bg-white text-[13px] font-medium text-[#1D5296] hover:bg-[#F4F6F9] focus-visible:outline-2 focus-visible:outline-[#1D5296] disabled:opacity-60"
        >
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
          {saving ? "Saving…" : `Add ${noun}`}
        </button>
      )}

      {open ? (
        <div role="dialog" aria-label={`Choose ${noun}s`} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#D5DCE5] bg-white shadow-[0_8px_24px_rgba(14,42,71,0.10)]">
          <div className="flex flex-col gap-2 border-b border-[#EDF0F4] p-2.5">
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 size-4 text-[#5E6B7E]" aria-hidden />
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search all ${noun}s...`}
                aria-label={`Search all ${noun}s`}
                maxLength={80}
                className="h-10 w-full rounded-xl border-[1.5px] border-[#D5DCE5] bg-white pr-9 pl-9 text-sm outline-none focus:border-[#0E2A47] [&::-webkit-search-cancel-button]:hidden"
              />
              {query ? (
                <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-1.5 grid size-7 place-items-center rounded-full text-[#5E6B7E] hover:bg-[#F4F6F9]">
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </label>
            <div role="tablist" aria-label="Treatment categories" className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:thin]">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={category === t.key}
                  onClick={() => setCategory(t.key)}
                  className={cn(
                    "h-8 shrink-0 rounded-full border px-3 text-xs whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#1D5296]",
                    category === t.key ? "border-[#0E2A47] bg-[#0E2A47] text-white" : "border-[#D5DCE5] bg-white text-[#46566B] hover:bg-[#F4F6F9]",
                  )}
                >
                  {t.label}
                  {"count" in t ? <span className="opacity-70"> {t.count}</span> : null}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[280px] overflow-y-auto overscroll-contain" aria-busy={loading}>
            {loadError ? (
              <p className="flex flex-wrap items-center justify-center gap-2 px-3 py-6 text-center text-[13px] text-[#A1301F]">
                Couldn’t load {noun}s.
                <button type="button" onClick={() => void load(results?.page ?? 0)} className="font-medium underline">
                  Try again
                </button>
              </p>
            ) : !results ? (
              <ul aria-hidden className="flex flex-col gap-1 p-2">
                {[0, 1, 2, 3].map((i) => (
                  <li key={i} className="h-10 animate-pulse rounded-xl bg-[#F4F6F9]" />
                ))}
              </ul>
            ) : results.items.length === 0 ? (
              <p className="px-3 py-6 text-center text-[13px] text-[#5E6B7E]">
                {search ? `No ${noun}s match “${search}”.` : `No ${noun}s in this category yet. File them in Settings › Services.`}
              </p>
            ) : (
              <ul ref={listRef} onKeyDown={onListKey} className="flex flex-col gap-0.5 p-1.5">
                {results.items.map((item) => {
                  const on = selectedIds.has(item.id);
                  const full = !on && draft.length >= max;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        data-treatment
                        aria-pressed={on}
                        disabled={full}
                        title={full ? `At most ${max} ${noun}s` : undefined}
                        onClick={() => toggle(item)}
                        className={cn(
                          "flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1D5296] disabled:opacity-50",
                          on ? "bg-[#E6F6EE] font-medium" : "hover:bg-[#F4F6F9]",
                        )}
                      >
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{item.name}</span>
                        {on ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[#0B5132]">
                            <span className="grid size-5 place-items-center rounded-full bg-[#2E9E63] text-white">
                              <Check className="size-3" strokeWidth={3} aria-hidden />
                            </span>
                            Added
                          </span>
                        ) : (
                          <span className="grid size-5 shrink-0 place-items-center rounded-full border border-[#B8C2CF] text-[#1D5296]">
                            <Plus className="size-3" strokeWidth={3} aria-hidden />
                          </span>
                        )}
                      </button>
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

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF0F4] bg-[#FAFBFC] px-2.5 py-2">
            <span className="text-xs text-[#46566B]" aria-live="polite">
              {saveError ? <span className="text-[#A1301F]">Not saved. Your choices are kept; press Done to try again.</span> : `${draft.length} selected`}
            </span>
            <span className="flex gap-2">
              <button type="button" disabled={saving} onClick={cancel} className="h-9 rounded-full border border-[#D5DCE5] bg-white px-4 text-[13px] text-[#0E2A47] hover:bg-[#F4F6F9] disabled:opacity-60">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => (dirty || saveError ? void confirm(draft) : cancel())}
                className="btn-navy inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-white disabled:opacity-60"
              >
                {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
                {saving ? "Saving…" : "Done"}
              </button>
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
