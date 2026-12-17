"use client";

import { useEffect, useRef } from "react";
import { CLINIC_TOUR } from "@/features/site/content/photos";

/** The clinic tour: starts muted (browsers only autoplay silent video) and loops; under reduced motion it waits for play. */
export function ClinicTourVideo() {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // A rejected play() only means the browser blocked autoplay; the controls still let the visitor start it.
    video.current?.play().catch(() => undefined);
  }, []);

  return (
    <figure>
      <div className="overflow-hidden rounded-lg bg-brand-900">
        <video ref={video} muted loop controls playsInline preload="metadata" poster={CLINIC_TOUR.poster} width={1920} height={1080} className="aspect-video h-auto w-full" aria-describedby="tour-caption">
          <source src={CLINIC_TOUR.srcLarge} media={CLINIC_TOUR.largeMedia} type="video/mp4" />
          <source src={CLINIC_TOUR.src} type="video/mp4" />
        </video>
      </div>
      <figcaption id="tour-caption" className="mt-3 text-sm text-subtle">
        {CLINIC_TOUR.caption}
      </figcaption>
    </figure>
  );
}
