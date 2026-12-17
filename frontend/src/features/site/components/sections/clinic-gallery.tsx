"use client";

import Image from "next/image";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { PHOTO_QUALITY, type ClinicPhoto } from "@/features/site/content/photos";
import { reveal } from "@/features/site/lib/reveal";

const SWIPE_MIN_PX = 50;
const LIGHTBOX_PX = 1600;
const navButtonClass = "grid size-10 shrink-0 place-items-center rounded-full bg-white text-ink shadow-md transition-colors hover:bg-ink hover:text-white";

/** A grid of clinic photos; each opens full size in a dialog with previous/next, arrow keys and swipe. */
export function ClinicGallery({ photos }: { photos: ClinicPhoto[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const swipeFrom = useRef<number | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const current = index === null ? null : photos[index];
  const many = photos.length > 1;

  const open = (i: number) => {
    setIndex(i);
    dialog.current?.showModal();
  };
  const step = (by: number) => setIndex((i) => (i === null ? i : (i + by + photos.length) % photos.length));

  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || !many) return;
    e.preventDefault();
    step(by);
  };
  const onPointerDown = (e: PointerEvent) => {
    swipeFrom.current = e.pointerType === "mouse" ? null : e.clientX;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (swipeFrom.current === null || !many) return;
    const dx = e.clientX - swipeFrom.current;
    swipeFrom.current = null;
    if (Math.abs(dx) >= SWIPE_MIN_PX) step(dx < 0 ? 1 : -1);
  };

  return (
    <>
      <ul className="mt-14 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4 lg:gap-8">
        {photos.map((photo, i) => (
          <li key={photo.src} {...reveal()}>
            <button type="button" onClick={() => open(i)} aria-label={`View larger: ${photo.alt}`} className="group block w-full text-left">
              <span className="relative block aspect-[4/5] overflow-hidden rounded-lg bg-sand">
                <Image src={photo.src} alt={photo.alt} fill sizes="(min-width: 1024px) 22vw, 50vw" quality={PHOTO_QUALITY} className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none" />
              </span>
              {photo.caption && <span className="mt-3 block text-sm text-subtle">{photo.caption}</span>}
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-label="Clinic photos"
        onClose={() => setIndex(null)}
        onKeyDown={onKeyDown}
        // A click on the dimmed backdrop lands on the dialog itself, not its content.
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="gallery-lightbox m-auto w-fit min-w-[min(24rem,calc(100vw-2rem))] max-w-[min(60rem,calc(100vw-2rem))] bg-transparent p-0 text-ink outline-none backdrop:bg-transparent backdrop:backdrop-blur-sm"
      >
        {current && (
          <figure className="flex flex-col gap-4 p-4 sm:p-6">
            <div className="flex justify-end">
              <button type="button" onClick={() => dialog.current?.close()} aria-label="Close photos" className={navButtonClass}>
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div className="flex touch-pan-y justify-center" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
              {/* width/height are only the request size; CSS lets each photo keep its own shape. No key, so the old photo stays until the next one loads. */}
              <Image
                src={current.src}
                alt={current.alt}
                width={LIGHTBOX_PX}
                height={LIGHTBOX_PX}
                sizes="(min-width: 1024px) 60rem, 100vw"
                quality={PHOTO_QUALITY}
                className="h-auto max-h-[min(65dvh,38rem)] w-auto max-w-full rounded-xl"
              />
            </div>
            <div className="flex items-center justify-between gap-4">
              <figcaption className="min-w-0 truncate rounded-full bg-white px-4 py-2 font-medium shadow-md">{current.caption}</figcaption>
              {many && (
                <div className="flex shrink-0 items-center gap-3">
                  <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className={navButtonClass}>
                    <ChevronLeft className="size-5" aria-hidden />
                  </button>
                  <p className="rounded-full bg-white px-3 py-1.5 text-sm text-subtle tabular-nums shadow-md">
                    {(index ?? 0) + 1} / {photos.length}
                  </p>
                  <button type="button" onClick={() => step(1)} aria-label="Next photo" className={navButtonClass}>
                    <ChevronRight className="size-5" aria-hidden />
                  </button>
                </div>
              )}
            </div>
          </figure>
        )}
      </dialog>
    </>
  );
}
