import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  href: string;
  icon: LucideIcon;
  /** Chip background and icon colour, e.g. "bg-[#DCEAFB] text-[#1D5296]". */
  chipClass: string;
  label: string;
  /** Text, or a counting figure such as <CountUp />. */
  value: ReactNode;
  badge: ReactNode;
}

export function StatCard({ href, icon: Icon, chipClass, label, value, badge }: StatCardProps) {
  return (
    <Link
      href={href}
      className="group glass-card flex min-w-0 flex-col gap-2.5 rounded-[22px] p-4 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(16,48,90,0.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296] max-[720px]:rounded-[18px] max-[720px]:p-3"
    >
      <span className={cn("grid size-[38px] place-items-center rounded-full transition-transform duration-200 group-hover:scale-110", chipClass)}>
        <Icon className="size-[18px]" strokeWidth={1.8} aria-hidden />
      </span>
      <span className="text-[13px] text-[#46566B]">{label}</span>
      <span className="flex flex-wrap items-baseline gap-2">
        <span className="text-[26px] leading-tight whitespace-nowrap tabular-nums max-[720px]:text-[19px]">{value}</span>
        {badge}
      </span>
    </Link>
  );
}

interface PanelProps {
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Panel({ title, action, className, children }: PanelProps) {
  return (
    <section aria-label={title} className={cn("glass-card report-enter flex min-w-0 flex-col gap-3 rounded-[22px] px-5 py-[18px] max-[720px]:rounded-[20px] max-[720px]:p-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="text-lg font-medium max-[720px]:text-base">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-xs text-[#1D5296] underline underline-offset-2 hover:text-[#0E2A47]">
      {children}
    </Link>
  );
}

/** Round ↗ button used on the coloured cards. */
export function CornerLink({ href, label, className }: { href: string; label: string; className: string }) {
  return (
    <Link href={href} aria-label={label} className={cn("grid size-[34px] place-items-center rounded-full", className)}>
      <ArrowUpRight className="size-4" aria-hidden />
    </Link>
  );
}
