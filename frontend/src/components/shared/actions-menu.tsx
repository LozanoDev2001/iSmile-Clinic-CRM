"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MenuAction {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
}

/** A ⋯ button with a small menu: arrow keys move, Escape closes and returns focus to the button. */
export function ActionsMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    items.current.find((item) => item && !item.disabled)?.focus();
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function onMenuKey(e: KeyboardEvent) {
    const enabled = items.current.filter((item): item is HTMLButtonElement => !!item && !item.disabled);
    const at = enabled.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
      if (e.key === "Escape") button.current?.focus();
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    enabled[(at + step + enabled.length) % enabled.length]?.focus();
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="grid size-11 place-items-center rounded-full text-[#46566B] hover:bg-[#EEF1F5] focus-visible:outline-2 focus-visible:outline-[#1D5296]"
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </button>
      {open ? (
        <div id={menuId} role="menu" aria-label={label} onKeyDown={onMenuKey} className="motion-pop absolute top-full right-0 z-30 mt-1 flex min-w-52 flex-col rounded-2xl border border-[#E3E7ED] bg-white p-1.5 shadow-[0_12px_32px_rgba(16,48,90,0.14)]">
          {actions.map((action, i) => (
            <button
              key={action.label}
              ref={(el) => {
                items.current[i] = el;
              }}
              type="button"
              role="menuitem"
              disabled={action.disabled}
              onClick={() => {
                setOpen(false);
                button.current?.focus();
                action.onSelect();
              }}
              className={cn(
                "rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[#F4F6F9] focus-visible:bg-[#F4F6F9] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40",
                action.danger ? "text-[#A1301F]" : "text-[#0E2A47]",
              )}
            >
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
