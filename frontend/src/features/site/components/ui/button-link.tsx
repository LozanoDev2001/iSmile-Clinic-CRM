import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  primary: "bg-brand-700 text-white hover:bg-brand-900",
  outline: "border border-ink/70 text-ink hover:bg-ink hover:text-white",
  light: "bg-canvas text-ink hover:bg-white",
  "outline-light": "border border-white/50 text-white hover:border-white hover:bg-white hover:text-ink",
} as const;

const SIZES = { md: "h-12 px-6 text-[0.95rem]", lg: "h-14 px-8 text-base" } as const;

export type ButtonVariant = keyof typeof VARIANTS;

export const buttonClasses = (variant: ButtonVariant = "primary", size: keyof typeof SIZES = "md") =>
  cn("group inline-flex items-center justify-center gap-3 rounded-soft font-medium whitespace-nowrap transition-[color,background-color,border-color,transform] duration-200 active:translate-y-px", SIZES[size], VARIANTS[variant]);

export function Arrow() {
  return (
    <span aria-hidden="true" className="inline-block transition-transform duration-200 group-hover:translate-x-1">
      →
    </span>
  );
}

type Props = ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: keyof typeof SIZES; arrow?: boolean };

export function ButtonLink({ variant, size, arrow = true, className, children, ...props }: Props) {
  return (
    <Link className={cn(buttonClasses(variant, size), className)} {...props}>
      {children}
      {arrow && <Arrow />}
    </Link>
  );
}

/** An underlined text link with an arrow: the secondary action next to a button. */
export function TextLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2 border-b border-current pb-1 font-medium transition-colors hover:text-brand-700", className)}>
      {children}
      <Arrow />
    </Link>
  );
}
