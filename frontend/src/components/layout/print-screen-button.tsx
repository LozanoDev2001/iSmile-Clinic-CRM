"use client";

import { Printer } from "lucide-react";

/** Prints the current screen; the browser's print dialog also offers "Save as PDF". */
export function PrintScreenButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      aria-label="Print or save this screen as PDF"
      title="Print or save this screen as PDF"
      className="glass-pill hidden size-[52px] shrink-0 place-items-center rounded-full hover:brightness-[0.98] sm:grid"
    >
      <Printer className="size-5" strokeWidth={2} aria-hidden />
    </button>
  );
}
