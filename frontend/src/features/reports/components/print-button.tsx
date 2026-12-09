"use client";

import { Printer } from "lucide-react";
import { cn } from "@/lib/utils";

export function PrintButton({ label, className }: { label: string; className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={cn("inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D5DCE5] bg-white px-3.5 text-[13px] font-medium text-[#0E2A47] print:hidden", className)}>
      <Printer className="size-[15px]" strokeWidth={2} aria-hidden />
      {label}
    </button>
  );
}
