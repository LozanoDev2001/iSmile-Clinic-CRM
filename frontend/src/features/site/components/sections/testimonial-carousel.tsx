"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { DotIndicator } from "@/features/site/components/ui/dot-indicator";
import { Placeholder } from "@/features/site/components/ui/placeholder";
import type { Testimonial } from "@/features/site/content/testimonials";

const AUTOPLAY_MS = 5000;
const SWIPE_MIN_PX = 50;

function Card({ t, active }: { t: Testimonial; active: boolean }) {
  return (
    <figure
      className={`flex h-full flex-col rounded-3xl p-7 transition-colors sm:p-9 ${active ? "testimonial-slide bg-white shadow-[0_32px_64px_-24px_rgba(30,35,110,0.35),0_8px_20px_-8px_rgba(30,35,110,0.12)] lg:-translate-y-3" : "bg-white/50 text-ink/40"}`}
    >
      {t.title && <p className={`font-editorial text-[1.9rem] leading-tight sm:text-[2.2rem] ${active ? "text-ink" : ""}`}>&ldquo;{t.title}&rdquo;</p>}
      <blockquote className={`mt-5 flex-1 leading-relaxed ${active ? "text-ink-soft" : ""}`}>
        {t.quote ?? <Placeholder>A patient&apos;s own words, published only with their written consent</Placeholder>}
      </blockquote>
      <figcaption className="mt-8">
        <span className={`block text-lg font-bold ${active ? "text-ink" : ""}`}>{t.name ?? <Placeholder>Patient first name or initials</Placeholder>}</span>
        <span className={`mt-1 block text-sm font-semibold ${active ? "text-brand-600" : "text-brand-600/50"}`}>{t.treatment ?? <Placeholder>Treatment</Placeholder>}</span>
      </figcaption>
    </figure>
  );
}

/** The current testimonial between its faded neighbours; it moves on every AUTOPLAY_MS unless hovered, focused or reduced motion is on. */
export function TestimonialCarousel({ testimonials }: { testimonials: Testimonial[] }) {
  const [index, setIndex] = useState(0);
  const [manual, setManual] = useState(false);
  const paused = useRef(false);
  const swipeFrom = useRef<number | null>(null);
  const count = testimonials.length;
  const at = (offset: number) => testimonials[(index + offset + count) % count];

  useEffect(() => {
    if (count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      if (!paused.current) setIndex((i) => (i + 1) % count);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [count]);

  const go = (by: number) => {
    setManual(true);
    setIndex((i) => (i + by + count) % count);
  };
  const show = (i: number) => {
    setManual(true);
    setIndex(i);
  };
  const pause = () => {
    paused.current = true;
  };
  const resume = () => {
    paused.current = false;
  };
  const onPointerDown = (e: PointerEvent) => {
    swipeFrom.current = e.pointerType === "mouse" ? null : e.clientX;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (swipeFrom.current === null) return;
    const dx = e.clientX - swipeFrom.current;
    swipeFrom.current = null;
    if (Math.abs(dx) >= SWIPE_MIN_PX) go(dx < 0 ? 1 : -1);
  };

  const current = at(0);
  if (!current) return null;
  return (
    <div onPointerEnter={pause} onPointerLeave={resume} onFocus={pause} onBlur={resume}>
      <div className="grid items-stretch gap-5 lg:grid-cols-[1fr_1.15fr_1fr]">
        {count > 2 && (
          <div className="hidden lg:block" aria-hidden="true">
            <Card t={at(-1)} active={false} />
          </div>
        )}
        <div key={index} aria-live={manual ? "polite" : "off"} onPointerDown={onPointerDown} onPointerUp={onPointerUp} className="touch-pan-y lg:col-start-2">
          <Card t={current} active />
        </div>
        {count > 1 && (
          <div className="hidden lg:block" aria-hidden="true">
            <Card t={at(1)} active={false} />
          </div>
        )}
      </div>
      {count > 1 && (
        <DotIndicator labels={testimonials.map((_, i) => `Show testimonial ${i + 1} of ${count}`)} current={index} onSelect={show} className="mt-8 flex" />
      )}
    </div>
  );
}
