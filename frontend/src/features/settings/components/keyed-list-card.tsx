"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Pill } from "@/components/shared/pill";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@backend/lib/api/response";
import type { KeyedEntry, KeyedListInput } from "@backend/lib/keyed-list";
import { SaveBar } from "./team/save-bar";
import { useUnsavedChanges } from "./team/team-workspace";
import { Switch } from "@/components/shared/switch";
import { callAction, firstErrorMessage } from "@/lib/call-action";

type Row = Omit<KeyedEntry, "key"> & { key?: string };

const MIN_LABEL = 2;
const MAX_LABEL = 60;

interface KeyedListCardProps {
  title: string;
  description: string;
  /** Singular, lower case: "specialty", "category". */
  noun: string;
  /** Plural for counts; defaults to noun + "s". */
  nounPlural?: string;
  entries: KeyedEntry[];
  canEdit: boolean;
  save: (input: KeyedListInput) => Promise<ActionResult<KeyedEntry[]>>;
  /** How many records use each entry, keyed by entry key, with the noun for those records. */
  usage?: { counts: Record<string, number>; noun: string; nounPlural: string };
}

/** A clinic-configured list (specialties, treatment categories); saved entries can be renamed or switched off but not deleted, since records point at them. */
export function KeyedListCard({ title, description, noun, nounPlural = `${noun}s`, entries, canEdit, save: saveList, usage }: KeyedListCardProps) {
  const [rows, setRows] = useState<Row[]>(entries);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const disabled = !canEdit || pending;
  const dirty = JSON.stringify(rows) !== JSON.stringify(entries);
  const invalid = rows.some((r) => r.label.trim().length < MIN_LABEL);
  const activeCount = rows.filter((r) => r.active).length;
  useUnsavedChanges(`list-${noun}`, dirty);

  const update = (i: number, patch: Partial<Row>) => setRows((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = () => {
    setFocusIndex(rows.length);
    setRows((list) => [...list, { label: "", active: true }]);
  };

  const save = () =>
    startTransition(async () => {
      if (invalid) return void toast.error(`Give every ${noun} a name of at least ${MIN_LABEL} characters.`);
      const result = await callAction(() => saveList(rows.map((r) => ({ ...r, label: r.label.trim() }))));
      if (!result.success) return void toast.error(firstErrorMessage(result));
      setRows(result.data);
      toast.success(result.message ?? "Saved.");
    });

  const usageText = (key: string | undefined) => {
    if (!usage || !key) return null;
    const n = usage.counts[key] ?? 0;
    return `${n} ${n === 1 ? usage.noun : usage.nounPlural}`;
  };

  return (
    <section aria-label={title} className="glass-card flex min-w-0 flex-col gap-4 rounded-[24px] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-1">
          <h2 className="text-lg font-medium">{title}</h2>
          <p className="max-w-3xl text-xs leading-relaxed text-[#5E6B7E]">{description}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[#46566B]" aria-live="polite">
            {rows.length} {rows.length === 1 ? noun : nounPlural} · {activeCount} on
          </span>
          {canEdit ? (
            <button type="button" disabled={disabled} onClick={add} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D5DCE5] bg-white px-4 text-sm text-[#0E2A47] hover:bg-[#F4F6F9] disabled:opacity-60">
              <Plus className="size-4" aria-hidden />
              Add {noun}
            </button>
          ) : null}
        </div>
      </div>

      {rows.length ? (
        <ol className="flex flex-col divide-y divide-[#EDF0F4] overflow-hidden rounded-2xl border border-[#E3E7ED] bg-white/80">
          {rows.map((row, i) => {
            const tooShort = row.label.trim().length < MIN_LABEL;
            const count = usageText(row.key);
            return (
              <li key={row.key ?? `new-${i}`} className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 sm:flex-nowrap", !row.active && "bg-[#F7F8FA]")}>
                <input
                  value={row.label}
                  aria-label={`${noun[0].toUpperCase()}${noun.slice(1)} name`}
                  aria-invalid={dirty && tooShort ? true : undefined}
                  maxLength={MAX_LABEL}
                  disabled={disabled}
                  autoFocus={focusIndex === i}
                  placeholder={`Name the ${noun}`}
                  onChange={(e) => update(i, { label: e.target.value })}
                  className={cn(
                    "h-9 min-w-0 flex-[1_1_200px] rounded-lg border border-transparent bg-transparent px-2.5 text-sm outline-none hover:border-[#D5DCE5] focus-visible:border-[#1D5296] focus-visible:bg-white focus-visible:ring-3 focus-visible:ring-[#1D5296]/15 disabled:hover:border-transparent",
                    row.active ? "text-[#0E2A47]" : "text-[#5E6B7E] line-through decoration-[#B8C2CF]",
                    dirty && tooShort && "border-[#E8A79E] bg-[#FDF6F5]",
                  )}
                />
                {row.key ? null : <Pill tone="amber">New</Pill>}
                {count ? <span className="w-24 shrink-0 text-right text-xs text-[#5E6B7E] tabular-nums">{count}</span> : null}
                <span className="ml-auto flex shrink-0 items-center gap-1 sm:ml-0">
                  {row.key ? (
                    <label className="flex items-center gap-2 pr-1 text-xs text-[#46566B]">
                      <span className="w-6 text-right">{row.active ? "On" : "Off"}</span>
                      <Switch checked={row.active} label={`${row.label || noun} in use`} disabled={disabled} onChange={(active) => update(i, { active })} />
                    </label>
                  ) : (
                    <button type="button" disabled={disabled} onClick={() => setRows((list) => list.filter((_, j) => j !== i))} className="h-8 rounded-full px-3 text-xs text-[#A1301F] hover:bg-[#FDF1EF]">
                      Remove
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-2xl border border-dashed border-[#D5DCE5] px-4 py-8 text-center text-sm text-[#5E6B7E]">No {nounPlural} yet.</p>
      )}

      {canEdit ? (
        <>
          {dirty && invalid ? <p className="text-xs text-[#A1301F]">Give every {noun} a name of at least {MIN_LABEL} characters before saving.</p> : null}
          <SaveBar dirty={dirty} pending={pending} saveLabel="Save list" onSave={save} onDiscard={() => setRows(entries)} />
        </>
      ) : (
        <p className="text-xs text-[#5E6B7E]">Only people with full Settings access can change this list.</p>
      )}
    </section>
  );
}
