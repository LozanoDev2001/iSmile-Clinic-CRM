import type { ReactNode } from "react";

/** Title + subtitle at the top of the auth card. */
export function AuthHeading({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-col gap-3">
      <h1 className="text-[32px] leading-[1.06] font-medium tracking-[-0.035em] text-ink sm:text-[40px] desk:text-[48px]">{title}</h1>
      {description ? <p className="text-base leading-[1.6] text-ink-soft sm:text-[17px] desk:text-lg">{description}</p> : null}
    </header>
  );
}
