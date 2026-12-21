"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useRef, useState } from "react";
import { buttonClasses } from "@/features/site/components/ui/button-link";
import { telHref } from "@/features/site/lib/format";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, isActive } from "./nav-items";

export function SiteNav({ phone }: { phone: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDialogElement>(null);

  // A modal <dialog> gives focus trapping, Escape to close and focus return without extra code.
  const openMenu = () => {
    menuRef.current?.showModal();
    setOpen(true);
  };
  const closeMenu = () => menuRef.current?.close();

  // Clicking the link for the page you're already on scrolls back to the top.
  const scrollTopIfCurrent = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (pathname !== href) return;
    event.preventDefault();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  return (
    <>
      <nav aria-label="Main" className="hidden lg:block">
        <ul className="flex items-center gap-5 xl:gap-7">
          {NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={(event) => scrollTopIfCurrent(event, item.href)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "border-b py-1 text-[0.875rem] whitespace-nowrap transition-colors xl:text-[0.95rem]",
                    active ? "border-clay text-ink" : "border-transparent text-ink-soft hover:border-ink/30 hover:text-ink",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex items-center gap-3">
        <Link href="/book" className={cn(buttonClasses("primary"), "h-11 px-5 max-sm:hidden")}>
          Book a visit
        </Link>
        <button
          type="button"
          onClick={openMenu}
          aria-expanded={open}
          aria-controls="mobile-menu"
          className="flex h-11 items-center gap-3 rounded-soft border border-ink/70 px-4 text-sm font-medium transition-colors hover:bg-ink hover:text-white lg:hidden"
        >
          Menu
          <span className="flex w-4 flex-col gap-[5px]" aria-hidden="true">
            <span className="h-px bg-current" />
            <span className="h-px bg-current" />
          </span>
        </button>
      </div>

      <dialog
        id="mobile-menu"
        ref={menuRef}
        aria-label="Menu"
        onClose={() => setOpen(false)}
        className="mobile-menu m-0 h-dvh max-h-none w-full max-w-none bg-canvas p-0 text-ink backdrop:bg-ink/40"
      >
        <div className="flex h-[4.5rem] items-center justify-between border-b border-line px-5 sm:px-8">
          <span className="site-label text-subtle">Menu</span>
          <button type="button" onClick={closeMenu} className="flex h-11 items-center rounded-soft border border-ink/70 px-4 text-sm font-medium hover:bg-ink hover:text-white">
            Close
          </button>
        </div>
        <nav aria-label="Mobile" className="px-5 sm:px-8">
          <ol>
            {NAV_ITEMS.map((item, i) => (
              <li key={item.href} className="border-b border-line">
                <Link
                  href={item.href}
                  onClick={(event) => {
                    closeMenu();
                    scrollTopIfCurrent(event, item.href);
                  }}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className="flex items-baseline gap-5 py-4 font-editorial text-[1.75rem] leading-tight font-medium tracking-[-0.03em] aria-[current=page]:text-brand-700"
                >
                  <span className="font-ui text-xs text-clay-ink tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  {item.label}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
        <div className="grid gap-3 px-5 pt-8 pb-10 sm:px-8">
          <Link href="/book" onClick={closeMenu} className={buttonClasses("primary", "lg")}>
            Book a visit
          </Link>
          {phone && (
            <a href={telHref(phone)} className={buttonClasses("outline", "lg")}>
              Call {phone}
            </a>
          )}
        </div>
      </dialog>
    </>
  );
}
