"use client";

import { cn } from "@/lib/utils";
import { buttonClass } from "./team-workspace";

interface SaveBarProps {
  dirty: boolean;
  pending: boolean;
  saveLabel: string;
  onSave: () => void;
  onDiscard: () => void;
}

/** The one save action for the section being edited, with its unsaved state and a way back. */
export function SaveBar({ dirty, pending, saveLabel, onSave, onDiscard }: SaveBarProps) {
  return (
    <div
      className={cn(
        "sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-sm md:bottom-4",
        dirty ? "bg-[#FDE3BD] text-[#5A3500]" : "bg-[#F4F6F9] text-[#5E6B7E]",
      )}
    >
      <span aria-live="polite">{pending ? "Saving…" : dirty ? "Unsaved changes" : "No unsaved changes"}</span>
      <span className="flex gap-2">
        {dirty ? (
          <button type="button" disabled={pending} onClick={onDiscard} className={buttonClass.soft}>
            Discard
          </button>
        ) : null}
        <button type="button" disabled={!dirty || pending} onClick={onSave} className={buttonClass.primary}>
          {pending ? "Saving…" : saveLabel}
        </button>
      </span>
    </div>
  );
}
