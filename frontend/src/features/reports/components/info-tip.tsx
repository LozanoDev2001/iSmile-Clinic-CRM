import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

/** An ⓘ that shows its text on hover or keyboard focus; the text is also the button's accessible description. */
// fitParent: on phones the text spans the nearest positioned box, for tips in narrow cards.
export function InfoTip({ label, children, tone = "light", align = "right", fitParent = false }: { label: string; children: ReactNode; tone?: "light" | "dark"; align?: "left" | "right"; fitParent?: boolean }) {
  return (
    <span className={cn("group/tip relative inline-flex print:hidden", fitParent && "max-sm:static")}>
      <button
        type="button"
        aria-label={label}
        className={cn(
          "grid size-5 place-items-center rounded-full outline-none focus-visible:ring-2",
          tone === "dark" ? "text-[#B8C9DE] hover:text-white focus-visible:ring-white/60" : "text-[#8A97A8] hover:text-[#1D5296] focus-visible:ring-[#1D5296]/40",
        )}
      >
        <Info className="size-3.5" aria-hidden />
      </button>
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none invisible absolute top-full z-30 mt-1.5 w-64 rounded-xl bg-[#0E2A47] px-3 py-2 text-[11.5px] leading-relaxed font-normal text-white opacity-0 shadow-lg transition-opacity group-focus-within/tip:visible group-focus-within/tip:opacity-100 group-hover/tip:visible group-hover/tip:opacity-100 motion-reduce:transition-none",
          align === "right" ? "right-0" : "left-0",
          fitParent && "max-sm:inset-x-2 max-sm:w-auto",
        )}
      >
        {children}
      </span>
    </span>
  );
}
