"use client";

import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { PatientGeography } from "@backend/features/dashboard/dashboard.types";
import { CountUp } from "@/features/reports/components/count-up";
import { cn } from "@/lib/utils";
import { COLORS, GEO_FILTERS, MAP_BOX, formatCount, growth, inFilter, shareText, toPlaces, type GeoFilter, type MapPlace } from "./geography";
import { GrowthText } from "./growth-text";

const GeographyMap = dynamic(() => import("./geography-map"), {
  ssr: false,
  loading: () => (
    <div className={cn(MAP_BOX, "grid place-content-center text-[13px] text-[#5E6B7E]")} style={{ background: COLORS.backdrop }}>
      Loading map
    </div>
  ),
});

// Ranking rows animate in one after another, up to this many.
const STAGGERED_ROWS = 10;
const HIGHLIGHTED_ROWS = 3;
const NO_PLACES: MapPlace[] = [];
const FLIP_MS = 450;
const FILTER_LABELS: Record<GeoFilter, [long: string, short: string]> = {
  all: ["All locations", "All"],
  inside: ["Inside Metro Manila", "Inside"],
  outside: ["Outside Metro Manila", "Outside"],
};
const SCOPE_TEXT: Record<GeoFilter, string> = {
  all: "patients with a known location",
  inside: "patients inside Metro Manila",
  outside: "patients outside Metro Manila",
};
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "UTC" });

/** Where patients live, those who visited in the dashboard period and those with no visit yet, on a pin map with a ranking beside it. */
export function PatientGeographyPanel({ data }: { data: PatientGeography }) {
  const places = useMemo(() => toPlaces(data.locations), [data.locations]);
  // The map covers Metro Manila only; places outside it are counted in the cards and listed in the ranking.
  const metroPlaces = useMemo(() => places.filter((p) => p.inside), [places]);
  const [filter, setFilter] = useState<GeoFilter>("all");
  const [chosen, setChosen] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string[] | null>(null);
  const [focus, setFocus] = useState<{ id: string; seq: number } | null>(null);
  const { totals, combined } = data;

  const shownPlaces = useMemo(() => places.filter((p) => inFilter(filter, p)), [places, filter]);
  const selectedPlace = shownPlaces.find((p) => p.id === chosen) ?? null;
  const selected = selectedPlace?.id ?? null;
  const rank = selectedPlace ? shownPlaces.indexOf(selectedPlace) + 1 : 0;

  function select(id: string | null, fly = false) {
    setChosen(id);
    if (id && fly) setFocus((f) => ({ id, seq: (f?.seq ?? 0) + 1 }));
  }

  function changeFilter(next: GeoFilter) {
    setFilter(next);
    setHighlight(null);
  }

  const period = data.custom ? `${dayLabel(data.from)} – ${dayLabel(data.to)}` : `Last ${data.days} days`;
  const change = growth(totals.all, totals.allPrevious);

  return (
    <section aria-labelledby="geo-title" className="glass-card report-enter @container flex min-w-0 flex-col gap-4 rounded-[22px] px-5 py-[18px] max-[720px]:rounded-[20px] max-[720px]:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="geo-title" className="text-lg font-medium max-[720px]:text-base">
            Patient Geographic Analytics
          </h2>
          <p className="text-[13px] text-[#5E6B7E]">
            Explore where your patients come from · <span className="text-[#0E2A47]">{period}</span>
          </p>
        </div>
        <FilterSwitch value={filter} onChange={changeFilter} />
      </div>

      <div className="grid grid-cols-2 gap-2 @min-[720px]:grid-cols-5 @min-[720px]:gap-2.5" aria-live="polite">
        <Metric label="Total unique patients" color={COLORS.ink} value={totals.all} filter={filter} kind="all">
          {formatCount(totals.noVisit)} with no visit yet
          {change === null ? null : (
            <>
              {" · "}
              <GrowthText value={change} /> vs previous
            </>
          )}
        </Metric>
        <Metric label="Inside Metro Manila" color={COLORS.inside} value={totals.inside} share={shareText(totals.inside, totals.all)} filter={filter} kind="inside">
          16 cities and Pateros
        </Metric>
        <Metric label="Outside Metro Manila" color={COLORS.outside} value={totals.outside} share={shareText(totals.outside, totals.all)} filter={filter} kind="outside">
          {totals.outsideUnspecified ? `${formatCount(totals.outsideUnspecified)} with no city recorded` : "All with a city recorded"}
        </Metric>
        <Metric label="Unknown location" color={COLORS.unknown} value={totals.unknown} share={shareText(totals.unknown, totals.all)} filter={filter} kind="unknown">
          No city on record · not on map
        </Metric>
        <Metric label="Open leads" color={COLORS.lead} value={totals.leads} filter={filter} kind="all" className="col-span-2 @min-[720px]:col-span-1">
          {formatCount(totals.leadsInside)} inside Metro Manila{totals.leadsUnplaced ? ` · ${formatCount(totals.leadsUnplaced)} with no city` : ""}
        </Metric>
      </div>

      <div className="grid gap-[18px] @min-[860px]:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <GeographyMap places={filter === "outside" ? NO_PLACES : metroPlaces} totalAll={totals.all} highlight={highlight} selected={selected} focus={focus} onHighlight={setHighlight} onSelect={(id) => select(id)}>
          {selectedPlace ? <DetailCard place={selectedPlace} totalAll={totals.all} rank={rank} onClose={() => select(null)} /> : null}
          {filter === "outside" || metroPlaces.length === 0 ? (
            <p className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto w-max max-w-[80%] -translate-y-1/2 rounded-full bg-white/90 px-4 py-2 text-center text-xs text-[#46566B] shadow-[0_0_0_1px_#E9EDF2]">
              {filter === "outside" ? "The map shows Metro Manila only. Places outside are listed in the ranking." : "No patients or open leads from Metro Manila in this period"}
            </p>
          ) : null}
        </GeographyMap>

        <Ranking
          places={shownPlaces}
          filter={filter}
          scopeTotal={filter === "all" ? totals.inside + totals.outside : filter === "inside" ? totals.inside : totals.outside}
          combined={filter === "all" ? combined.inside + combined.outside : combined[filter]}
          combinedLeads={filter === "inside" ? 0 : combined.leads}
          unspecified={filter === "inside" ? 0 : totals.outsideUnspecified}
          highlight={highlight}
          selected={selected}
          onHighlight={setHighlight}
          onSelect={(id) => select(id, true)}
        />
      </div>

      <details className="text-xs text-[#5E6B7E]">
        <summary className="w-max cursor-pointer">How these numbers are counted</summary>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-[18px]">
          <li>Each patient counts once, by the city on their record: those with at least one completed visit in the period, and those registered by its end with no completed visit yet. The period follows the dashboard filter.</li>
          <li>Each pin sits at the centre of its city, never at a patient&apos;s address. The ring round the count is blue for patients who visited in the period and pale for those with no visit yet.</li>
          <li>
            Every Metro Manila city with patients is listed. A place outside Metro Manila with fewer than 3 patients is not shown on its own; it is added to &ldquo;Smaller locations, combined&rdquo;. When only one such place would be left
            out, the next smallest is left out too, so no number can be worked out by subtraction. Places left out never reach the browser.
          </li>
          <li>Open leads are leads created in the period that are still open and whose contact is not a patient yet. They are counted apart from patients: the purple part of a pin and of a ranking bar, and never in the patient figures.</li>
          <li>Change against the previous period shows only when both periods have at least 3 patients.</li>
          <li>The map shows Metro Manila only. Patients from outside are counted in the cards and listed in the ranking.</li>
          <li>&ldquo;Outside Metro Manila&rdquo; counts as outside and has no pin. Unknown location means no city on record at all.</li>
          <li>Pin size grows with patients. Pins that would overlap merge into a stacked group that splits as you zoom in. Turn the map with the arrows; the compass points it north again.</li>
        </ul>
      </details>
    </section>
  );
}

function FilterSwitch({ value, onChange }: { value: GeoFilter; onChange: (f: GeoFilter) => void }) {
  const groupRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);

  // The dark thumb slides under whichever button is pressed, and follows it when the labels reflow.
  useLayoutEffect(() => {
    const group = groupRef.current;
    const thumb = thumbRef.current;
    if (!group || !thumb) return;
    const place = () => {
      const active = group.querySelector<HTMLButtonElement>("button[aria-pressed=true]");
      if (!active) return;
      thumb.style.left = `${active.offsetLeft}px`;
      thumb.style.width = `${active.offsetWidth}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(group);
    return () => observer.disconnect();
  }, [value]);

  return (
    <div ref={groupRef} role="group" aria-label="Location filter" className="relative flex rounded-full bg-[#F4F6F9] p-1 max-[640px]:w-full">
      <span ref={thumbRef} aria-hidden className="absolute top-1 bottom-1 rounded-full bg-[#14325F] transition-[left,width] duration-[450ms] ease-[cubic-bezier(.2,.7,.2,1)] motion-reduce:transition-none" />
      {GEO_FILTERS.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={f === value}
          onClick={() => f !== value && onChange(f)}
          className="relative z-[1] h-9 rounded-full px-3.5 text-[13px] whitespace-nowrap text-[#46566B] transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296] aria-pressed:text-white max-[640px]:flex-1 max-[640px]:px-1.5"
        >
          <span className="max-[640px]:hidden">{FILTER_LABELS[f][0]}</span>
          <span className="hidden max-[640px]:inline">{FILTER_LABELS[f][1]}</span>
        </button>
      ))}
    </div>
  );
}

interface MetricProps {
  label: string;
  color: string;
  value: number;
  share?: string;
  kind: GeoFilter | "unknown";
  filter: GeoFilter;
  className?: string;
  children: ReactNode;
}

function Metric({ label, color, value, share, kind, filter, className, children }: MetricProps) {
  const on = filter !== "all" && kind === filter;
  const dim = filter !== "all" && kind !== filter && kind !== "all";
  return (
    <div className={cn("flex flex-col gap-px rounded-2xl bg-[#F4F6F9] px-3.5 py-3 transition-[background,box-shadow,opacity] duration-400", className, on && "bg-white shadow-[inset_0_0_0_1px_#DDE3EB]", dim && "opacity-50")}>
      <span className="flex items-center gap-1.5 text-xs text-[#5E6B7E]">
        <span className="size-2 flex-none rounded-full" style={{ background: color }} />
        {label}
      </span>
      <span className="flex items-baseline gap-2 text-[26px] leading-tight font-light tabular-nums max-[640px]:text-[22px]">
        <CountUp value={value} kind="count" />
        {share ? <small className="text-xs font-normal text-[#46566B]">{share}</small> : null}
      </span>
      <span className="text-xs text-[#5E6B7E] tabular-nums">{children}</span>
    </div>
  );
}

interface RankingProps {
  places: MapPlace[];
  filter: GeoFilter;
  scopeTotal: number;
  combined: number;
  combinedLeads: number;
  unspecified: number;
  highlight: string[] | null;
  selected: string | null;
  onHighlight: (ids: string[] | null) => void;
  onSelect: (id: string) => void;
}

function Ranking({ places, filter, scopeTotal, combined, combinedLeads, unspecified, highlight, selected, onHighlight, onSelect }: RankingProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const tops = useRef(new Map<string, number>());
  const max = Math.max(1, ...places.map((p) => p.count + p.leads));

  // Rows that changed rank glide from where they were.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, number>();
    // Measured within the list, so scrolling the page between renders doesn't read as a move.
    const listTop = list.getBoundingClientRect().top - list.scrollTop;
    list.querySelectorAll<HTMLElement>("[data-id]").forEach((row) => {
      const id = row.dataset.id ?? "";
      const top = row.getBoundingClientRect().top - listTop;
      const was = tops.current.get(id);
      if (motion && was !== undefined && was !== top) row.animate([{ transform: `translateY(${was - top}px)` }, { transform: "none" }], { duration: FLIP_MS, easing: "cubic-bezier(.2,.7,.2,1)" });
      next.set(id, top);
    });
    tops.current = next;
  }, [places, filter]);

  useEffect(() => {
    if (selected) listRef.current?.querySelector(`[data-id="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  return (
    <aside aria-labelledby="geo-rank-title" className="flex min-w-0 flex-col gap-3 @min-[860px]:h-0 @min-[860px]:min-h-full">
      <div>
        <h3 id="geo-rank-title" className="text-[15px] font-medium">
          Patient Locations
        </h3>
        <span className="text-xs text-[#5E6B7E]">
          Share of {formatCount(scopeTotal)} {SCOPE_TEXT[filter]}
        </span>
      </div>
      <ul ref={listRef} className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto pr-1">
        {places.length === 0 && !combined && !combinedLeads && !unspecified ? <li className="px-2 py-3 text-[13px] text-[#5E6B7E]">No patients from {filter === "all" ? "any location" : FILTER_LABELS[filter][0].toLowerCase()} in this period.</li> : null}
        {places.map((p, i) => {
          const leads = i < HIGHLIGHTED_ROWS;
          return (
          <li key={p.id}>
            <button
              type="button"
              data-id={p.id}
              onClick={() => onSelect(p.id)}
              onMouseEnter={() => onHighlight([p.id])}
              onMouseLeave={() => onHighlight(null)}
              onFocus={() => onHighlight([p.id])}
              onBlur={() => onHighlight(null)}
              className={cn(
                "grid w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-xl p-2 text-left transition-colors duration-200 hover:bg-[#F4F6F9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D5296]",
                leads && "bg-[#EEF4FC] shadow-[inset_0_0_0_1px_#D6E4F5]",
                highlight?.includes(p.id) && "bg-[#F4F6F9]",
                p.id === selected && "bg-[#DCEAFB] hover:bg-[#DCEAFB]",
              )}
            >
              <span className={cn("tabular-nums", leads ? "grid size-5 place-items-center rounded-full bg-[#1D5296] text-[11px] font-semibold text-white" : "text-xs text-[#5E6B7E]")}>{i + 1}</span>
              {/* The name truncates first, so the lead count stays readable. */}
              <span className="flex min-w-0 items-baseline gap-1.5 text-[13px]">
                <span className={cn("truncate", leads && "font-semibold text-[#0E2A47]")}>
                  {p.label}
                  {p.inside || filter === "outside" ? null : <span className="text-[11px] font-normal text-[#5E6B7E]"> · {p.province}</span>}
                </span>
                {p.leads ? <span className="shrink-0 text-[11px] whitespace-nowrap" style={{ color: COLORS.lead }}>{formatCount(p.leads)} {p.leads === 1 ? "lead" : "leads"}</span> : null}
              </span>
              <span className="text-right text-[13px] whitespace-nowrap tabular-nums">
                {formatCount(p.count)}
                <small className="inline-block min-w-[42px] text-[11px] text-[#5E6B7E]"> {shareText(p.count, scopeTotal)}</small>
              </span>
              <span className={cn("col-[2/4] h-[3px] overflow-hidden rounded-full", leads ? "bg-white" : "bg-[#EDF0F4]")}>
                {/* Solid for patients who visited, pale for those with no visit yet. */}
                <span className="report-grow flex h-full overflow-hidden rounded-full" style={{ width: `${((p.count + p.leads) / max) * 100}%`, background: p.inside ? COLORS.noVisit : COLORS.outsideSoft, animationDelay: `${Math.min(i, STAGGERED_ROWS) * 25}ms` }}>
                  <span className="h-full" style={{ width: `${((p.count - p.noVisit) / (p.count + p.leads)) * 100}%`, background: p.inside ? COLORS.inside : COLORS.outside }} />
                  <span className="ml-auto h-full" style={{ width: `${(p.leads / (p.count + p.leads)) * 100}%`, background: COLORS.lead }} />
                </span>
              </span>
            </button>
          </li>
          );
        })}
        {combined || combinedLeads ? <FlatRow label={combinedLeads ? `Smaller locations, combined · ${formatCount(combinedLeads)} ${combinedLeads === 1 ? "lead" : "leads"}` : "Smaller locations, combined"} count={combined} total={scopeTotal} color={COLORS.unknown} /> : null}
        {unspecified ? <FlatRow label="Outside Metro Manila, city not recorded" count={unspecified} total={scopeTotal} color={COLORS.outside} /> : null}
      </ul>
    </aside>
  );
}

function FlatRow({ label, count, total, color }: { label: string; count: number; total: number; color: string }) {
  return (
    <li className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl p-2">
      <span className="size-2 rounded-full" style={{ background: color }} />
      <span className="text-[13px] text-[#46566B]">{label}</span>
      <span className="text-right text-[13px] whitespace-nowrap tabular-nums">
        {formatCount(count)}
        <small className="inline-block min-w-[42px] text-[11px] text-[#5E6B7E]"> {shareText(count, total)}</small>
      </span>
    </li>
  );
}

function DetailCard({ place, totalAll, rank, onClose }: { place: MapPlace; totalAll: number; rank: number; onClose: () => void }) {
  const change = growth(place.count, place.previous);
  return (
    <div aria-live="polite" className="report-enter absolute top-3 left-3 z-[4] flex w-[min(270px,calc(100%-72px))] flex-col gap-2 rounded-2xl bg-white py-3 pr-2.5 pl-3.5 shadow-[0_10px_28px_rgba(14,42,71,.14),0_0_0_1px_#E9EDF2]">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-base leading-tight font-medium">{place.name}</div>
          <div className="text-xs text-[#5E6B7E]">
            {place.province} · {place.inside ? "Inside" : "Outside"} Metro Manila
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Clear selection" className="grid size-8 flex-none place-items-center rounded-full text-[#5E6B7E] hover:bg-[#F4F6F9] focus-visible:outline-2 focus-visible:outline-[#1D5296]">
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5 tabular-nums">
        <DetailFigure value={formatCount(place.count)} label="patients" />
        <DetailFigure value={shareText(place.count, totalAll)} label="of all patients" />
        {change === null ? <DetailFigure value={`#${rank}`} label="rank" /> : <DetailFigure value={<GrowthText value={change} />} label={`vs previous · #${rank}`} />}
      </div>
      <div className="text-xs text-[#5E6B7E] tabular-nums">
        {formatCount(place.count - place.noVisit)} visited · {formatCount(place.noVisit)} no visit yet · {formatCount(place.leads)} open {place.leads === 1 ? "lead" : "leads"}
      </div>
    </div>
  );
}

function DetailFigure({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="flex flex-col">
      <b className="text-lg leading-snug font-normal">{value}</b>
      <span className="text-[11px] text-[#5E6B7E]">{label}</span>
    </div>
  );
}
