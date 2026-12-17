"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Reveal slightly after an element's top crosses the bottom of the viewport, not on the first pixel.
const ROOT_MARGIN = "0px 0px -8% 0px";
const STAGGER_MS = 90;
const MAX_STAGGER_STEPS = 5;

function isOnScreen(rect: DOMRectReadOnly): boolean {
  return rect.top < window.innerHeight && rect.bottom > 0;
}

// Site-wide scroll reveal that replays on every visit; elements hide only once it takes charge, so content stays visible without JS or with reduced motion.
export function RevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const targets = document.querySelectorAll<HTMLElement>(".site [data-reveal]:not([data-revealed])");
    if (!targets.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let step = 0;
        for (const entry of entries) {
          const el = entry.target;
          if (!(el instanceof HTMLElement)) continue;
          // First report for an element: anything already on screen stays as painted, everything else waits hidden.
          if (!el.dataset.revealed) {
            el.dataset.revealed = isOnScreen(entry.boundingClientRect) ? "instant" : "pending";
            continue;
          }
          if (!entry.isIntersecting || el.dataset.revealed !== "pending") continue;
          // Elements arriving in the same batch enter one after another.
          el.style.setProperty("--reveal-delay", `${Math.min(step++, MAX_STAGGER_STEPS) * STAGGER_MS}ms`);
          el.dataset.revealed = "animate";
        }
      },
      { rootMargin: ROOT_MARGIN },
    );

    // Once an element is fully off screen it is hidden again, out of sight, so it reveals again on its next visit.
    const resetter = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (entry.isIntersecting || !(el instanceof HTMLElement) || !el.dataset.revealed) continue;
        el.dataset.revealed = "pending";
      }
    });

    targets.forEach((el) => {
      observer.observe(el);
      resetter.observe(el);
    });
    return () => {
      observer.disconnect();
      resetter.disconnect();
    };
  }, [pathname]);

  return null;
}
