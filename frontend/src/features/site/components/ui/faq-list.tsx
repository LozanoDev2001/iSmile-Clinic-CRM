import type { ReactNode } from "react";
import { reveal } from "@/features/site/lib/reveal";

export interface Faq {
  question: string;
  answer: ReactNode;
}

export function FaqList({ items }: { items: Faq[] }) {
  return (
    <div className="border-b border-line">
      {items.map((item) => (
        <details key={item.question} {...reveal()} className="faq-item group border-t border-line">
          <summary className="flex cursor-pointer list-none items-baseline justify-between gap-8 py-6 text-left text-lg font-medium transition-colors hover:text-brand-700">
            {item.question}
            <span className="faq-icon shrink-0 text-2xl leading-none font-light text-clay-ink transition-transform duration-300" aria-hidden="true">
              +
            </span>
          </summary>
          <div className="max-w-2xl pr-10 pb-7 leading-relaxed text-ink-soft">{item.answer}</div>
        </details>
      ))}
    </div>
  );
}
