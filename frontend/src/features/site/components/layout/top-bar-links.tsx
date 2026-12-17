"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

// On phones the links sit behind a toggle; from md up they are always shown inline.
export function TopBarLinks({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={open ? "Hide contact links" : "Show contact links"}
        onClick={() => setOpen((o) => !o)}
        className="flex size-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 md:hidden"
      >
        <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <div
        id={id}
        className={`${open ? "flex" : "hidden"} absolute right-0 top-full z-[60] mt-1 items-center gap-2 rounded-b-xl bg-brand-900 p-2 md:static md:z-auto md:mt-0 md:flex md:gap-6 md:rounded-none md:bg-transparent md:p-0`}
      >
        {children}
      </div>
    </div>
  );
}
