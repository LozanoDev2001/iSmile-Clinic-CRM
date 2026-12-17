"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

/** Re-reads the page's server data without a full reload. */
export function RefreshButton({ label = "Refresh" }: { label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      onClick={() => startTransition(() => router.refresh())}
      disabled={pending}
      aria-label={label}
      title={label}
      className="grid size-8 place-items-center rounded-full text-[#46566B] hover:bg-[#F4F6FA] focus-visible:outline-2 focus-visible:outline-[#1D5296] disabled:opacity-60"
    >
      <RefreshCw className={cn("size-4", pending && "animate-spin motion-reduce:animate-none")} aria-hidden />
    </button>
  );
}
