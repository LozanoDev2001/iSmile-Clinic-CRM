import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function InfoCard({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section aria-label={title} className="glass-card flex min-w-0 flex-col gap-3 rounded-[24px] p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const TILE_TONES = {
  blue: { tile: "card-blue text-white", muted: "text-[#CFE0F5]" },
  amber: { tile: "fill-orange text-[#0E2A47]", muted: "text-[#5A3500]" },
};

export function StatTile({ label, value, note, tone }: { label: string; value: string; note: string; tone?: keyof typeof TILE_TONES }) {
  const t = tone ? TILE_TONES[tone] : { tile: "glass-card text-[#0E2A47]", muted: "text-[#5E6B7E]" };
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 rounded-[22px] px-4 py-3.5", t.tile)}>
      <span className={cn("text-xs", t.muted)}>{label}</span>
      <span className="text-xl">{value}</span>
      <span className={cn("truncate text-xs", t.muted)}>{note}</span>
    </div>
  );
}
