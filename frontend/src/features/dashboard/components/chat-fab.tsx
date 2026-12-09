import Link from "next/link";
import { MessageSquareText } from "lucide-react";

/** Floating shortcut to Mia's console or the inbox; the dot shows when Mia is connected. */
export function ChatFab({ href, label, online }: { href: string; label: string; online: boolean }) {
  return (
    <Link
      href={href}
      aria-label={online ? `${label} (Mia online)` : label}
      className="btn-navy fixed right-4 bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 grid size-14 place-items-center rounded-full text-white shadow-[0_10px_30px_rgba(14,42,71,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296] md:right-6 md:bottom-6 print:hidden"
    >
      <MessageSquareText className="size-6" strokeWidth={1.8} aria-hidden />
      {online ? <span className="absolute top-1 right-1 size-3 rounded-full border-2 border-white bg-[#2E9E63]" aria-hidden /> : null}
    </Link>
  );
}
