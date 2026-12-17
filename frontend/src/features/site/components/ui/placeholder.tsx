import type { ReactNode } from "react";

/** Marks a fact the clinic still has to supply, so it is never mistaken for real content. */
export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <span className="border-b border-dashed border-clay pb-px text-[0.92em] font-medium text-clay-ink [.bg-brand-900_&]:text-clay">
      <span aria-hidden="true">✎ </span>
      <span className="sr-only">To be provided: </span>
      {children}
    </span>
  );
}
