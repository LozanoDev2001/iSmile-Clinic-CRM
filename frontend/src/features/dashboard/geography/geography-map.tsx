"use client";

import { useEffect, useRef, useState, type ReactNode, type WheelEvent } from "react";
import { cn } from "@/lib/utils";
import { Minus, Plus, RotateCcw, RotateCw, Scan } from "lucide-react";
import type { ContextLayers, DetailLayers } from "./base-layers";
import { createBubbleMap, type BubbleHover, type BubbleMap, type CityFeature, type MapGeo } from "./bubble-map";
import { COLORS, MAP_BOX, formatCount, growth, shareText, type MapPlace } from "./geography";
import { GrowthText } from "./growth-text";

const GEO_URL = "/geo/metro-manila.json";
const CONTEXT_URL = "/geo/metro-manila-context.json";
const DETAIL_URL = "/geo/metro-manila-detail.json";
const TIP_WIDTH = 232;
// Tallest tooltip plus its gap; with less room above the pin it opens below.
const TIP_ROOM_ABOVE = 215;
const TOOLS_WIDTH = 56;
const HINT_MS = 1100;
const TOOL_CLASS =
  "grid size-9 place-items-center rounded-xl bg-white text-[#0E2A47] shadow-[0_1px_2px_rgba(14,42,71,.08),0_0_0_1px_#E9EDF2] transition-colors hover:bg-[#F4F6F9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296] disabled:opacity-50";
const TOOLS = [
  { label: "Zoom in", icon: Plus, action: "zoomIn" },
  { label: "Zoom out", icon: Minus, action: "zoomOut" },
  { label: "Show all of Metro Manila", icon: Scan, action: "fit" },
  { label: "Turn left", icon: RotateCcw, action: "turnLeft" },
  { label: "Turn right", icon: RotateCw, action: "turnRight" },
] as const;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isCities = (value: unknown): value is { ncr: CityFeature[] } => isObject(value) && Array.isArray(value.ncr);
const isContext = (value: unknown): value is ContextLayers => isObject(value) && Array.isArray(value.water) && Array.isArray(value.parks) && isObject(value.roads);
const isDetail = (value: unknown): value is DetailLayers => isObject(value) && Array.isArray(value.rivers) && isObject(value.roads);

async function fetchJson<T>(url: string, check: (value: unknown) => value is T): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Map data request failed: ${url} ${res.status}`);
  const data: unknown = await res.json();
  if (!check(data)) throw new Error(`Map data is not in the expected shape: ${url}`);
  return data;
}

let geoPromise: Promise<MapGeo> | null = null;
let detailPromise: Promise<DetailLayers> | null = null;

/** City shapes, main roads, water and parks, fetched once and only when the map is first shown. */
function loadGeo() {
  geoPromise ??= Promise.all([fetchJson(GEO_URL, isCities), fetchJson(CONTEXT_URL, isContext)])
    .then(([cities, context]) => ({ ncr: cities.ncr, context }))
    .catch((error: unknown) => {
      geoPromise = null;
      throw error;
    });
  return geoPromise;
}

/** Smaller roads and rivers, fetched after the map first shows. */
function loadDetail() {
  detailPromise ??= fetchJson(DETAIL_URL, isDetail).catch((error: unknown) => {
    detailPromise = null;
    throw error;
  });
  return detailPromise;
}

interface GeographyMapProps {
  /** Metro Manila places only; the map shows nothing outside it. */
  places: MapPlace[];
  totalAll: number;
  highlight: string[] | null;
  selected: string | null;
  /** Changes when the ranking asks the map to fly to a place. */
  focus: { id: string; seq: number } | null;
  onHighlight: (ids: string[] | null) => void;
  onSelect: (id: string | null) => void;
  /** Overlay drawn over the map, e.g. the selected place's card. */
  children?: ReactNode;
}

export default function GeographyMap({ places, totalAll, highlight, selected, focus, onHighlight, onSelect, children }: GeographyMapProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const needleRef = useRef<SVGGElement>(null);
  const mapRef = useRef<BubbleMap | null>(null);
  const hintTimer = useRef<number | undefined>(undefined);
  const latest = useRef({ places, highlight, selected, onHighlight, onSelect });
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [hover, setHover] = useState<BubbleHover | null>(null);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    latest.current = { places, highlight, selected, onHighlight, onSelect };
  });

  useEffect(() => {
    let cancelled = false;
    loadGeo().then(
      (geo) => {
        const [root, svg, legend, tools, needle] = [rootRef.current, svgRef.current, legendRef.current, toolsRef.current, needleRef.current];
        if (cancelled || !root || !svg || !legend || !tools || !needle) return;
        const now = latest.current;
        const map = createBubbleMap(
          { root, svg, legend, tools, needle },
          geo,
          {
            onHover: (next) => {
              setHover(next);
              latest.current.onHighlight(next?.cluster ? next.cluster.members.map((m) => m.id) : null);
            },
            onSelect: (id) => latest.current.onSelect(id),
          },
          now.places,
        );
        map.setHighlight(now.highlight);
        map.setSelected(now.selected);
        mapRef.current = map;
        setStatus("ready");
        // Without the smaller roads and rivers the map still reads, so a failed fetch is only logged.
        loadDetail().then((detail) => {
          if (!cancelled) map.setDetail(detail);
        }, console.error);
      },
      (error: unknown) => {
        console.error(error);
        if (!cancelled) setStatus("failed");
      },
    );
    return () => {
      cancelled = true;
      window.clearTimeout(hintTimer.current);
      mapRef.current?.destroy();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => mapRef.current?.setPlaces(places), [places]);
  useEffect(() => mapRef.current?.setHighlight(highlight), [highlight]);
  useEffect(() => mapRef.current?.setSelected(selected), [selected]);
  useEffect(() => {
    if (focus) mapRef.current?.focusOn(focus.id);
  }, [focus]);

  function onWheel(e: WheelEvent) {
    if (e.ctrlKey || e.metaKey) return;
    setHint(true);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(false), HINT_MS);
  }

  const zoomKey = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" : "Ctrl";

  return (
    <div
      ref={rootRef}
      onWheel={onWheel}
      onKeyDown={(e) => {
        if (e.key === "Escape") onSelect(null);
      }}
      className={cn(MAP_BOX, "report-enter touch-pan-x touch-pan-y")}
      style={{ background: COLORS.backdrop }}
    >
      <svg ref={svgRef} role="group" aria-label="Map of patients in Metro Manila, one pin per city. Use Tab to move between pins." className="block size-full cursor-grab active:cursor-grabbing [&_.pin]:cursor-pointer [&_.pin]:outline-none [&_.pin:focus-visible_.body]:[stroke:#0E2A47] [&_.pin:focus-visible_.body]:[stroke-width:2.5]" />

      {status !== "ready" ? (
        <div className="absolute inset-0 grid place-content-center gap-2 p-6 text-center text-[13px] text-[#5E6B7E]">
          {status === "loading" ? (
            <>
              <span>Loading map</span>
              <span className="h-[3px] w-[140px] animate-pulse rounded-full bg-[#1D5296]/40" />
            </>
          ) : (
            <span>The map couldn&apos;t load. Check your connection and refresh to try again.</span>
          )}
        </div>
      ) : null}


      <div ref={toolsRef} className="absolute top-3 right-3 flex flex-col gap-1.5">
        {TOOLS.map(({ label, icon: Icon, action }) => (
          <button key={label} type="button" aria-label={label} title={label} onClick={() => mapRef.current?.[action]()} disabled={status !== "ready"} className={TOOL_CLASS}>
            <Icon className="size-4" strokeWidth={1.7} aria-hidden />
          </button>
        ))}
        <button type="button" aria-label="Point north" title="Point north" onClick={() => mapRef.current?.north()} disabled={status !== "ready"} className={TOOL_CLASS}>
          <svg viewBox="-10 -10 20 20" className="size-5" aria-hidden>
            <g ref={needleRef} style={{ transition: "none" }}>
              <path d="M0,-8L3,0H-3Z" fill="#C2410C" />
              <path d="M0,8L3,0H-3Z" fill="#9AA6B5" />
            </g>
          </svg>
        </button>
      </div>

      <div ref={legendRef} aria-hidden className="absolute bottom-3 left-3 flex items-center gap-3.5 rounded-xl bg-white/90 px-3 py-2 text-[11px] text-[#46566B] shadow-[0_0_0_1px_#E9EDF2] backdrop-blur">
        <div className="flex flex-col gap-1">
          <LegendRow pin={<LegendPin color={COLORS.pin} />}>Blue ring · visited in this period</LegendRow>
          <LegendRow pin={<LegendPin color={COLORS.pin} waiting />}>Pale part · no visit yet</LegendRow>
          <LegendRow pin={<LegendPin color={COLORS.pin} leads />}>Purple part · open leads</LegendRow>
          <span className="hidden @min-[640px]:contents">
            <LegendRow pin={<LegendPin color={COLORS.pinDeep} stacked />}>Nearby group · click to expand</LegendRow>
          </span>
        </div>
      </div>

      <span className="absolute right-2.5 bottom-2 hidden rounded bg-white/75 px-1 text-[10px] text-[#5E6B7E] @min-[640px]:block">
        © OpenStreetMap contributors · Boundaries © PSA PSGC
      </span>

      <div className={`pointer-events-none absolute inset-0 grid place-items-center bg-[#0E2A47]/30 text-sm text-white transition-opacity duration-300 ${hint ? "opacity-100" : "opacity-0"}`}>Hold {zoomKey} and scroll to zoom the map</div>

      {/* The selected city already has its card open, so hovering it adds no tooltip. */}
      {hover && !(hover.cluster && !hover.cluster.group && hover.cluster.members[0].id === selected) ? <BubbleTip hover={hover} totalAll={totalAll} /> : null}
      {children}
    </div>
  );
}

function LegendRow({ pin, children }: { pin: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      {pin}
      {children}
    </span>
  );
}

function LegendPin({ color, waiting = false, leads = false, stacked = false }: { color: string; waiting?: boolean; leads?: boolean; stacked?: boolean }) {
  const pin = "M0,0C-1.5,-4 -5,-7.9 -5,-10.8A5,5 0 1 1 5,-10.8C5,-7.9 1.5,-4 0,0Z";
  return (
    <svg viewBox="-7 -17 16 18" className="h-[18px] w-4 shrink-0" aria-hidden>
      {stacked ? <path d={pin} transform="translate(3,-1.5)" fill={COLORS.inside} stroke="#fff" strokeWidth={0.8} /> : null}
      <path d={pin} fill={color} stroke="#fff" strokeWidth={0.8} />
      <circle cy={-10.8} r={2.8} fill="#fff" />
      <circle cy={-10.8} r={3.8} fill="none" stroke={COLORS.inside} strokeWidth={1.1} />
      {waiting ? <circle cy={-10.8} r={3.8} fill="none" stroke="#B9CDE8" strokeWidth={1.1} strokeDasharray="10 30" transform="rotate(-90 0 -10.8)" /> : null}
      {leads ? <circle cy={-10.8} r={3.8} fill="none" stroke={COLORS.lead} strokeWidth={1.1} strokeDasharray="0 14 10 30" transform="rotate(-90 0 -10.8)" /> : null}
    </svg>
  );
}

function BubbleTip({ hover, totalAll }: { hover: BubbleHover; totalAll: number }) {
  const { anchor, box, cluster } = hover;
  const centre = anchor.left + anchor.width / 2 - box.left;
  const above = anchor.top - box.top > TIP_ROOM_ABOVE;
  const left = Math.min(box.width - TIP_WIDTH - TOOLS_WIDTH, Math.max(8, centre - TIP_WIDTH / 2));
  const top = above ? anchor.top - box.top - 12 : anchor.bottom - box.top + 12;
  if (!cluster) {
    return (
      <TipBox left={left} top={top} above={above}>
        <div className="text-sm leading-snug font-medium">{hover.name}</div>
        <div className="mt-1 text-[#5E6B7E]">No patients or open leads in this period.</div>
      </TipBox>
    );
  }
  const place = cluster.group ? null : cluster.members[0];
  const change = place ? growth(place.count, place.previous) : null;
  const names = [...cluster.members].sort((a, b) => b.count - a.count).map((m) => m.label);

  return (
    <TipBox left={left} top={top} above={above}>
      {place ? (
        <>
          <div className="text-sm leading-snug font-medium">{place.name}</div>
          <div className="text-[#5E6B7E]">
            {place.province} · {place.regionName}
          </div>
          <span
            className="mt-2 mb-2.5 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px]"
            style={{ background: place.inside ? COLORS.insideSoft : COLORS.outsideSoft, color: place.inside ? COLORS.insideInk : COLORS.outsideInk }}
          >
            <span className="size-2 rounded-full" style={{ background: place.inside ? COLORS.inside : COLORS.outside }} />
            {place.inside ? "Inside" : "Outside"} Metro Manila
          </span>
        </>
      ) : (
        <>
          <div className="text-sm leading-snug font-medium">{cluster.members.length} nearby locations</div>
          <div className="mb-2.5 text-[#5E6B7E]">
            {names.slice(0, 4).join(", ")}
            {names.length > 4 ? ", …" : ""}
          </div>
        </>
      )}
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-[#EDF0F4] pt-2 tabular-nums">
        <dt className="text-[#5E6B7E]">Unique patients</dt>
        <dd className="text-right">{formatCount(cluster.n)}</dd>
        <dt className="text-[#5E6B7E]">Visited in this period</dt>
        <dd className="text-right">{formatCount(cluster.n - cluster.waiting)}</dd>
        <dt className="text-[#5E6B7E]">No visit yet</dt>
        <dd className="text-right">{formatCount(cluster.waiting)}</dd>
        <dt className="text-[#5E6B7E]">Open leads</dt>
        <dd className="text-right">{formatCount(cluster.leads)}</dd>
        <dt className="text-[#5E6B7E]">Share of all patients</dt>
        <dd className="text-right">{shareText(cluster.n, totalAll)}</dd>
        {change === null ? null : (
          <>
            <dt className="text-[#5E6B7E]">vs previous period</dt>
            <dd className="text-right">
              <GrowthText value={change} />
            </dd>
          </>
        )}
      </dl>
      {cluster.group ? <div className="mt-2 text-[#5E6B7E]">Click to zoom in and split the group</div> : null}
    </TipBox>
  );
}

function TipBox({ left, top, above, children }: { left: number; top: number; above: boolean; children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="report-enter pointer-events-none absolute z-10 rounded-[14px] bg-white px-3.5 py-3 text-xs text-[#0E2A47] shadow-[0_14px_34px_rgba(14,42,71,.16),0_0_0_1px_#E9EDF2]"
      style={{ left, top, width: TIP_WIDTH, transform: above ? "translateY(-100%)" : undefined }}
    >
      {children}
    </div>
  );
}
