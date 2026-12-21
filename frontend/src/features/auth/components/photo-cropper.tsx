"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { SquareCrop } from "@/features/auth/lib/portrait-photo";

const VIEWPORT = 240;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.01;
const KEY_ZOOM_STEP = 0.1;
const NUDGE = 10;
const NUDGES: Record<string, [number, number]> = {
  ArrowLeft: [NUDGE, 0],
  ArrowRight: [-NUDGE, 0],
  ArrowUp: [0, NUDGE],
  ArrowDown: [0, -NUDGE],
};

interface Size {
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const baseScale = (size: Size) => VIEWPORT / Math.min(size.width, size.height);

interface PhotoCropperProps {
  src: string;
  onChange: (crop: SquareCrop) => void;
  onError: () => void;
}

/** Square crop frame: drag the photo to position it and zoom to choose what is kept. */
export function PhotoCropper({ src, onChange, onError }: PhotoCropperProps) {
  const [size, setSize] = useState<Size | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const dragFrom = useRef<Point | null>(null);
  const scale = size ? baseScale(size) * zoom : 1;

  const commit = (imageSize: Size, nextZoom: number, next: Point) => {
    const nextScale = baseScale(imageSize) * nextZoom;
    const clamped = {
      x: clamp(next.x, VIEWPORT - imageSize.width * nextScale, 0),
      y: clamp(next.y, VIEWPORT - imageSize.height * nextScale, 0),
    };
    setZoom(nextZoom);
    setOffset(clamped);
    onChange({ x: -clamped.x / nextScale, y: -clamped.y / nextScale, side: VIEWPORT / nextScale });
  };

  const load = (img: HTMLImageElement) => {
    const imageSize = { width: img.naturalWidth, height: img.naturalHeight };
    const fit = baseScale(imageSize);
    setSize(imageSize);
    commit(imageSize, 1, { x: (VIEWPORT - imageSize.width * fit) / 2, y: (VIEWPORT - imageSize.height * fit) / 2 });
  };

  // Zooms around the centre of the frame so the subject stays in place.
  const zoomTo = (nextZoom: number) => {
    if (!size) return;
    const target = clamp(nextZoom, 1, MAX_ZOOM);
    const nextScale = baseScale(size) * target;
    const centre = VIEWPORT / 2;
    commit(size, target, {
      x: centre - ((centre - offset.x) / scale) * nextScale,
      y: centre - ((centre - offset.y) / scale) * nextScale,
    });
  };

  const moveBy = (dx: number, dy: number) => {
    if (size) commit(size, zoom, { x: offset.x + dx, y: offset.y + dy });
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragFrom.current = { x: e.clientX, y: e.clientY };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragFrom.current) return;
    moveBy(e.clientX - dragFrom.current.x, e.clientY - dragFrom.current.y);
    dragFrom.current = { x: e.clientX, y: e.clientY };
  };

  const endDrag = () => {
    dragFrom.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const nudge = NUDGES[e.key];
    if (nudge) moveBy(...nudge);
    else if (e.key === "+" || e.key === "=") zoomTo(zoom + KEY_ZOOM_STEP);
    else if (e.key === "-") zoomTo(zoom - KEY_ZOOM_STEP);
    else return;
    e.preventDefault();
  };

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div
        tabIndex={0}
        role="group"
        aria-label="Photo crop frame. Drag or use the arrow keys to move the photo, plus and minus to zoom."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        style={{ width: VIEWPORT, height: VIEWPORT }}
        className="relative cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-[#0E2A47] outline-none focus-visible:ring-3 focus-visible:ring-[#1D5296]/40 active:cursor-grabbing"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL measured and positioned by hand */}
        <img
          src={src}
          alt=""
          draggable={false}
          onLoad={(e) => load(e.currentTarget)}
          onError={onError}
          className="absolute left-0 top-0 max-w-none"
          style={{
            width: size ? size.width * scale : undefined,
            height: size ? size.height * scale : undefined,
            transform: `translate(${offset.x}px, ${offset.y}px)`,
            visibility: size ? "visible" : "hidden",
          }}
        />
        <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(14,42,71,0.35)] ring-2 ring-white/90" />
      </div>
      <input
        type="range"
        min={1}
        max={MAX_ZOOM}
        step={ZOOM_STEP}
        value={zoom}
        disabled={!size}
        onChange={(e) => zoomTo(Number(e.target.value))}
        aria-label="Zoom"
        className="w-[240px] accent-[#1D5296]"
      />
      <p className="text-center text-xs text-[#5E6B7E]">Drag to position, slide to zoom. The circle is what shows on your avatar.</p>
    </div>
  );
}
