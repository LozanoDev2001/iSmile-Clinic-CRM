"use client";

import { useEffect, useRef, useState } from "react";
import { peso } from "@/features/billing/format";
import { compactPeso } from "@/features/dashboard/format";

const DURATION_MS = 1000;
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

export type CountFormat = "peso" | "compact-peso" | "count" | "percent";

function format(kind: CountFormat, n: number) {
  if (kind === "peso") return peso(n);
  if (kind === "compact-peso") return compactPeso(n);
  if (kind === "percent") return `${n.toLocaleString("en-PH", { maximumFractionDigits: 1 })}%`;
  return Math.round(n).toLocaleString("en-PH");
}

/** Counts from the last shown value (0 at first) up or down to `value`; screen readers and reduced-motion users get the final figure at once. */
export function CountUp({ value, kind, className }: { value: number; kind: CountFormat; className?: string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const start = from.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || start === value) {
      from.current = value;
      setShown(value);
      return;
    }
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / DURATION_MS);
      const current = start + (value - start) * easeOutCubic(t);
      from.current = current;
      setShown(t === 1 ? value : current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <span className={className}>
      <span aria-hidden className="print:hidden">
        {format(kind, shown)}
      </span>
      {/* The PDF always shows the final figure, even if printed mid-count. */}
      <span className="sr-only print:not-sr-only">{format(kind, value)}</span>
    </span>
  );
}
