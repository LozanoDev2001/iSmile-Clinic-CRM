import { geoArea, geoCentroid, geoMercator, geoPath, type GeoPath, type GeoProjection } from "d3-geo";
import { scaleSqrt } from "d3-scale";
import { select, type BaseType, type Selection } from "d3-selection";
import "d3-transition";
import { zoom as d3Zoom, zoomIdentity, type D3ZoomEvent, type ZoomTransform } from "d3-zoom";
import { easeCubicInOut, easeCubicOut } from "d3-ease";
import type { Feature, Geometry, Position } from "geojson";
import { COLORS, type MapPlace } from "./geography";
import { drawBase, drawDetail, styleRoads, type ContextLayers, type DetailLayers } from "./base-layers";
import { placeLabels, type LabelRequest, type PlacedLabel } from "./city-labels";
import { ANGLE_STEP, boundsOf, fitTurned, fromWorld, startAngle, toWorld, type Box, type Point } from "./map-viewport";

export type CityFeature = Feature<Geometry, { psgc: string; name: string }>;

/** The 16 cities and Pateros with their surroundings; the map shows nothing outside Metro Manila. */
export interface MapGeo {
  ncr: CityFeature[];
  context: ContextLayers;
}

interface City {
  id: string;
  name: string;
  feature: CityFeature;
  /** Centre of the city's largest part, in longitude and latitude. */
  anchor: Point;
}

interface Located extends MapPlace {
  /** Pin tip in the zoomable world: projected, turned and centred, before zoom. */
  px: number;
  py: number;
}

export interface Cluster {
  id: string;
  members: Located[];
  /** Pin tip on screen. */
  x: number;
  y: number;
  /** Radius of the pin's head. */
  r: number;
  n: number;
  /** Of n, patients with no completed visit yet. */
  waiting: number;
  /** Open leads, on top of the n patients. */
  leads: number;
  group: boolean;
}

export interface BubbleHover {
  /** The pin or city under the pointer; null for a city with no published count. */
  cluster: Cluster | null;
  name: string;
  /** The pin or pointer, and the map, in viewport pixels, to place the tooltip. */
  anchor: DOMRect;
  box: DOMRect;
}

export interface MapElements {
  root: HTMLElement;
  svg: SVGSVGElement;
  legend: HTMLElement;
  tools: HTMLElement;
  /** The compass needle, turned with the map so it always points north. */
  needle: SVGElement;
}

export interface MapCallbacks {
  onHover: (hover: BubbleHover | null) => void;
  onSelect: (id: string | null) => void;
}

const MIN_HEAD = 8;
const MAX_HEAD = 15;
/** Height of the head's centre above the tip, as a multiple of its radius. */
const PIN_RISE = 2.15;
const GROUP_MAX_SCALE = 1.25;
const MERGE_OVERLAP = 0.95;
const MAX_ZOOM = 10;
const ZOOM_STEP = 1.7;
const FOCUS_FILL = 0.55;
const FOCUS_MAX = 4.5;
const PAD: Point = [40, 0.05];
const EDGE = 4;
const BIG_CITIES = new Set(["Quezon City", "Manila", "Caloocan", "Taguig"]);
const CLIP_ID = "ncr-clip";
const fmt = (n: number) => n.toLocaleString("en-PH");
const people = (p: { count: number; leads: number }) => p.count + p.leads;

type AnySelection<G extends BaseType, D> = Selection<G, D, BaseType, unknown>;

/** A map pin with its tip at 0,0 and its head of radius r above it. */
function pinPath(r: number) {
  const h = r * PIN_RISE;
  return `M0,0C${-r * 0.3},${-h * 0.38} ${-r},${-h + r * 0.62} ${-r},${-h}A${r},${r} 0 1 1 ${r},${-h}C${r},${-h + r * 0.62} ${r * 0.3},${-h * 0.38} 0,0Z`;
}

const pointsOf = (g: Geometry): Position[] => {
  if (g.type === "Polygon") return g.coordinates.flat();
  if (g.type === "MultiPolygon") return g.coordinates.flat(2);
  return [];
};

function largestPart(f: CityFeature): Feature<Geometry> {
  const g = f.geometry;
  if (g.type !== "MultiPolygon") return f;
  const parts = g.coordinates.map((coordinates): Feature<Geometry> => ({ type: "Feature", properties: null, geometry: { type: "Polygon", coordinates } }));
  return parts.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a));
}

/** Draws and animates the Metro Manila patient map; React owns the panel around it and talks to it through these methods. */
export function createBubbleMap(el: MapElements, geo: MapGeo, callbacks: MapCallbacks, initialPlaces: MapPlace[]) {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ms = (duration: number) => (motion.matches ? 0 : duration);
  const svg = select(el.svg);
  const unit = geoMercator().scale(1).translate([0, 0]);
  const unitPoints = geo.ncr.flatMap((f) => pointsOf(f.geometry)).map((p) => unit(p as Point) as Point);
  const cities: City[] = geo.ncr.map((f) => ({ id: f.properties.psgc, name: f.properties.name, feature: f, anchor: geoCentroid(largestPart(f)) as Point }));
  const headScale = scaleSqrt().domain([0, 1]).range([0, MAX_HEAD]);
  let width = 0;
  let height = 0;
  let angle = 0;
  let pivot: Point = [0, 0];
  let projection: GeoProjection = geoMercator();
  let path: GeoPath = geoPath(projection);
  let transform: ZoomTransform = zoomIdentity;
  let places: Located[] = [];
  let clusters: Cluster[] = [];
  let detail: DetailLayers | null = null;
  let highlight: Set<string> | null = null;
  let hoveredId: string | null = null;
  let selected: string | null = null;
  let turning = false;
  /** Where each city's name belongs on screen, as last placed; names follow it while the map moves. */
  let labelAt = new Map<string, Point>();
  /** Last hover scale given to each pin, so a restyle only animates pins whose state changed. */
  const pinScale = new WeakMap<Element, number>();
  let intro = true;

  const gBase = svg.append("g");
  const gCities = svg.append("g");
  const gLabels = svg.append("g").attr("pointer-events", "none");
  const gPins = svg.append("g");

  const world = (lonlat: Point) => toWorld(projection(lonlat) as Point, angle, pivot, width, height);
  const head = (n: number) => Math.max(MIN_HEAD, headScale(n));
  const groupHead = (n: number) => Math.max(MIN_HEAD + 1, Math.min(headScale(n), MAX_HEAD * GROUP_MAX_SCALE));
  const placeOf = (id: string) => places.find((p) => p.id === id);
  const cityOf = (id: string) => cities.find((c) => c.id === id);
  const worldPointsOf = (f: Feature<Geometry>) => pointsOf(f.geometry).map((p) => world(p as Point));

  const zoomer = d3Zoom<SVGSVGElement, unknown>()
    .scaleExtent([1, MAX_ZOOM])
    // Wheel zoom needs Ctrl or ⌘ and touch needs two fingers, so the page still scrolls past the map.
    .filter((e: Event) => (e instanceof WheelEvent ? e.ctrlKey || e.metaKey : typeof TouchEvent !== "undefined" && e instanceof TouchEvent ? e.touches.length > 1 : !(e instanceof MouseEvent) || e.button === 0))
    .on("zoom", (e: D3ZoomEvent<SVGSVGElement, unknown>) => {
      transform = e.transform;
      applyTransform();
      place();
      if (hoveredId) callbacks.onHover(null);
      hoveredId = null;
    })
    .on("end", () => {
      if (!turning) recluster("move");
    });
  svg.call(zoomer).on("dblclick.zoom", null);
  svg.on("click", (e: MouseEvent) => {
    if (!(e.target instanceof Element) || !e.target.closest(".pin, .city")) callbacks.onSelect(null);
  });

  function applyTransform() {
    const turned = `${transform.toString()} translate(${width / 2},${height / 2}) rotate(${angle}) translate(${-pivot[0]},${-pivot[1]})`;
    gBase.attr("transform", turned);
    gCities.attr("transform", turned);
    styleRoads(gBase, transform.k);
    el.needle.style.transform = `rotate(${angle}deg)`;
  }

  // Panning may not leave Metro Manila, whatever the angle.
  function setExtent() {
    const [x0, y0, x1, y1] = boundsOf(unitPoints.map((p) => toWorld([p[0] * projection.scale(), p[1] * projection.scale()], angle, pivot, width, height)));
    const pad = 40;
    zoomer.extent([[0, 0], [width, height]]).translateExtent([[Math.min(x0 - pad, 0), Math.min(y0 - pad, 0)], [Math.max(x1 + pad, width), Math.max(y1 + pad, height)]]);
  }

  function project(list: MapPlace[]): Located[] {
    return list.map((p) => {
      const [px, py] = world([p.lon, p.lat]);
      return { ...p, px, py };
    });
  }

  function layout() {
    const box = el.root.getBoundingClientRect();
    width = box.width;
    height = box.height;
    svg.attr("viewBox", `0 0 ${width} ${height}`);
    angle = startAngle(width, height);
    // Metro Manila fills about 90% of the box, running under the tools and legend.
    const fit = fitTurned(unitPoints, angle, width, height, [Math.min(PAD[0], width * 0.06), height * PAD[1]]);
    projection = geoMercator().scale(fit.scale).translate([0, 0]);
    path = geoPath(projection);
    pivot = fit.pivot;
    drawBase(gBase, path, geo.ncr, geo.context, CLIP_ID);
    if (detail) drawDetail(gBase, path, detail);
    drawCities();
    places = project(places);
    setExtent();
  }

  function drawCities() {
    gCities
      .selectAll<SVGPathElement, City>("path.city")
      .data(cities, (c) => c.id)
      .join("path")
      .attr("class", "city")
      .attr("d", (c) => path(c.feature))
      .attr("vector-effect", "non-scaling-stroke")
      .attr("fill", COLORS.inside)
      .attr("stroke", COLORS.inside)
      .style("cursor", "pointer")
      .style("transition", "fill-opacity .35s, stroke-opacity .35s, stroke-width .35s")
      .on("mouseenter", (e: MouseEvent, c) => hoverCity(c, e))
      .on("mouseleave", () => hover(null))
      .on("click", (e: MouseEvent, c) => {
        e.stopPropagation();
        if (placeOf(c.id)) callbacks.onSelect(c.id);
        else focusFeature(c.feature, 2.2);
      });
  }

  function setPlaces(list: MapPlace[]) {
    places = project(list);
    headScale.domain([0, Math.max(1, ...places.map(people))]);
  }

  // Pins are sized and placed by patients and open leads together.
  function weighted(members: Located[]) {
    const all = members.reduce((sum, m) => sum + people(m), 0);
    const x = members.reduce((sum, m) => sum + transform.applyX(m.px) * people(m), 0) / all;
    const y = members.reduce((sum, m) => sum + transform.applyY(m.py) * people(m), 0) / all;
    const total = (field: "count" | "noVisit" | "leads") => members.reduce((sum, m) => sum + m[field], 0);
    return { x, y, all, n: total("count"), waiting: total("noVisit"), leads: total("leads") };
  }

  // Pins that would overlap on screen merge into a group, which splits again as the map zooms in.
  function cluster(): Cluster[] {
    const items = places.map((p) => ({ p, x: transform.applyX(p.px), y: transform.applyY(p.py), r: head(people(p)) })).sort((a, b) => b.r - a.r);
    const out: { members: Located[]; x: number; y: number; r: number }[] = [];
    const close = (a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }) => Math.hypot(a.x - b.x, a.y - b.y) < (a.r + b.r) * MERGE_OVERLAP;
    const merge = (into: (typeof out)[number], members: Located[]) => {
      into.members.push(...members);
      const w = weighted(into.members);
      Object.assign(into, { x: w.x, y: w.y, r: groupHead(w.all) });
    };
    for (const it of items) {
      const hit = out.find((c) => close(c, it));
      if (hit) merge(hit, [it.p]);
      else out.push({ members: [it.p], x: it.x, y: it.y, r: it.r });
    }
    for (let pass = 0; pass < 6; pass++) {
      const pair = out.flatMap((a, i) => out.slice(i + 1).map((b) => [a, b] as const)).find(([a, b]) => close(a, b));
      if (!pair) break;
      merge(pair[0], pair[1].members);
      out.splice(out.indexOf(pair[1]), 1);
    }
    return out.map((c) => {
      const w = weighted(c.members);
      return { ...c, n: w.n, waiting: w.waiting, leads: w.leads, id: c.members.map((m) => m.id).sort().join("+"), group: c.members.length > 1 };
    });
  }

  const pins = () => gPins.selectAll<SVGGElement, Cluster>("g.pin");
  const timed = <G extends BaseType, D>(s: AnySelection<G, D>, duration: number, name?: string) => s.transition(name).duration(ms(duration)).ease(easeCubicOut);

  function activate(c: Cluster) {
    if (c.group) fitTo(c.members);
    else callbacks.onSelect(c.members[0].id);
  }

  function drawPin(g: AnySelection<SVGGElement, Cluster>) {
    g.each(function (c) {
      const icon = select(this).select<SVGGElement>("g.icon");
      const h = c.r * PIN_RISE;
      const ring = c.r * 0.76;
      const around = 2 * Math.PI * ring;
      icon.select("ellipse").attr("rx", c.r * 0.55).attr("ry", c.r * 0.2);
      icon.select("path.back").attr("d", pinPath(c.r)).attr("visibility", c.group ? "visible" : "hidden");
      icon.select("path.body").attr("d", pinPath(c.r)).attr("fill", c.group ? COLORS.pinDeep : COLORS.pin);
      icon.select("circle.ring").attr("cy", -h).attr("r", ring).attr("stroke-width", c.r * 0.18);
      const all = c.n + c.leads;
      // The pale arc is the share with no visit yet, starting at the top of the head; the lead arc closes the ring.
      icon
        .select("circle.waiting")
        .attr("cy", -h)
        .attr("r", ring)
        .attr("stroke-width", c.r * 0.18)
        .attr("stroke-dasharray", `${(around * c.waiting) / all} ${around}`)
        .attr("transform", `rotate(-90 0 ${-h})`);
      icon
        .select("circle.leads")
        .attr("cy", -h)
        .attr("r", ring)
        .attr("stroke-width", c.r * 0.18)
        .attr("stroke-dasharray", `0 ${(around * c.n) / all} ${(around * c.leads) / all} ${around}`)
        .attr("transform", `rotate(-90 0 ${-h})`);
      icon.select("circle.face").attr("cy", -h).attr("r", c.r * 0.64);
      icon.select("circle.halo").attr("cy", -h).attr("r", c.r + 4);
      icon.select("text").attr("y", -h).attr("font-size", c.r >= 12 ? 11 : 9.5).text(fmt(all));
    });
  }

  function recluster(mode: "intro" | "data" | "move") {
    clusters = cluster();
    const duration = mode === "move" ? 380 : 520;
    const joined = pins().data(clusters, (c) => c.id);
    const gone = joined.exit<Cluster>().attr("class", "gone");
    timed(gone.select("g.icon"), duration).attr("transform", "scale(0)");
    timed(gone, duration).style("opacity", 0).remove();
    const enter = joined.enter().append("g").attr("class", "pin").attr("tabindex", 0).attr("role", "button").attr("transform", (c) => `translate(${c.x},${c.y})`);
    const icon = enter.append("g").attr("class", "icon").attr("transform", "scale(0)");
    icon.append("ellipse").attr("fill", "rgba(14,42,71,.22)");
    icon.append("path").attr("class", "back").attr("fill", COLORS.inside).attr("stroke", "#fff").attr("stroke-width", 1).attr("transform", "translate(5,-3)");
    icon.append("path").attr("class", "body").attr("stroke", "#fff").attr("stroke-width", 1.2);
    icon.append("circle").attr("class", "face").attr("fill", "#fff");
    icon.append("circle").attr("class", "ring").attr("fill", "none").attr("stroke", COLORS.inside);
    icon.append("circle").attr("class", "waiting").attr("fill", "none").attr("stroke", "#B9CDE8");
    icon.append("circle").attr("class", "leads").attr("fill", "none").attr("stroke", COLORS.lead);
    icon.append("circle").attr("class", "halo").attr("fill", "none").attr("stroke", COLORS.inside).attr("stroke-width", 1.5).style("stroke-opacity", 0);
    icon.append("text").attr("text-anchor", "middle").attr("dy", "0.36em").attr("font-weight", 600).attr("fill", COLORS.insideInk).style("font-variant-numeric", "tabular-nums").style("pointer-events", "none");
    enter
      .on("mouseenter focus", (e: Event, c) => hover(c, e.currentTarget instanceof Element ? e.currentTarget.getBoundingClientRect() : null))
      .on("mouseleave blur", () => hover(null))
      .on("click", (e: MouseEvent, c) => {
        e.stopPropagation();
        activate(c);
      })
      .on("keydown", (e: KeyboardEvent, c) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        activate(c);
      });
    const all = enter.merge(joined);
    all.attr("aria-label", (c) => `${c.group ? `Group of ${c.members.length} nearby cities` : c.members[0].name}: ${fmt(c.n)} patients, ${fmt(c.waiting)} with no visit yet, ${fmt(c.leads)} open leads${c.group ? ". Press Enter to zoom in." : ""}`);
    all.sort((a, b) => a.y - b.y);
    drawPin(all);
    timed(all, duration).attr("transform", (c) => `translate(${c.x},${c.y})`);
    // Pins drop in from their tips one after another on first show; later they simply grow or shrink.
    all.select<SVGGElement>("g.icon").each(function (_, i) {
      const s = select(this);
      const fresh = s.attr("transform") === "scale(0)";
      timed(s, duration, "grow").delay(fresh && intro ? ms(160 + i * 40) : 0).attr("transform", "scale(1)");
    });
    intro = false;
    styleState();
    drawLabels();
  }

  // During a pan, zoom or turn the pins follow the map; they regroup once it settles.
  function place() {
    for (const c of clusters) Object.assign(c, weighted(c.members));
    pins().interrupt().attr("transform", (c) => `translate(${c.x},${c.y})`);
    gPins.selectAll("g.gone").remove();
    moveLabels();
  }

  function boxOf(node: HTMLElement): Box {
    const root = el.root.getBoundingClientRect();
    const b = node.getBoundingClientRect();
    return [b.left - root.left, b.top - root.top, b.right - root.left, b.bottom - root.top];
  }

  const ownPins = () => new Map(clusters.filter((c) => !c.group).map((c) => [c.members[0].id, c]));
  const anchorOf = (c: City, own: Map<string, Cluster>): Point => {
    const pin = own.get(c.id);
    return pin ? [pin.x, pin.y] : (transform.apply(world(c.anchor)) as Point);
  };

  // Every city is named: under its pin, at its centre, or nearby on a leader line.
  function drawLabels() {
    const own = ownPins();
    const order = [...cities].sort((a, b) => Number(own.has(b.id)) - Number(own.has(a.id)) || Number(BIG_CITIES.has(b.name)) - Number(BIG_CITIES.has(a.name)) || geoArea(b.feature) - geoArea(a.feature));
    const requests: LabelRequest[] = order.map((c) => ({ id: c.id, text: c.name, size: BIG_CITIES.has(c.name) ? 12.5 : 11, at: anchorOf(c, own), below: own.has(c.id) ? 5 : 0 }));
    labelAt = new Map(requests.map((r) => [r.id, r.at]));
    const obstacles: Box[] = clusters.map((c) => [c.x - c.r, c.y - c.r * PIN_RISE - c.r, c.x + c.r, c.y + 2]);
    obstacles.push(boxOf(el.legend), boxOf(el.tools));
    const items = placeLabels(requests, obstacles, [EDGE, EDGE, width - EDGE, height - EDGE]);
    const sel = gLabels.selectAll<SVGGElement, PlacedLabel>("g.label").data(items, (d) => d.id);
    sel.exit().remove();
    const enter = sel.enter().append("g").attr("class", "label").style("opacity", 0);
    enter.append("line").attr("stroke", "#8A97A8").attr("stroke-width", 0.8);
    enter
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dy", "0.35em")
      .attr("font-weight", 500)
      .attr("fill", "#2C4361")
      .attr("stroke", "rgba(255,255,255,.92)")
      .attr("stroke-width", 3)
      .attr("stroke-linejoin", "round")
      .attr("paint-order", "stroke");
    timed(enter, 300).style("opacity", 1);
    renderLabels(enter.merge(sel));
    styleLabels();
  }

  // While the map moves, names keep their spot beside their city; they are placed afresh once it settles.
  function moveLabels() {
    const own = ownPins();
    const next = new Map(cities.map((c) => [c.id, anchorOf(c, own)]));
    const all = gLabels.selectAll<SVGGElement, PlacedLabel>("g.label").each((d) => {
      const [was, now] = [labelAt.get(d.id), next.get(d.id)];
      if (!was || !now) return;
      const [dx, dy] = [now[0] - was[0], now[1] - was[1]];
      d.x += dx;
      d.y += dy;
      if (d.from) d.from = [d.from[0] + dx, d.from[1] + dy];
    });
    labelAt = next;
    renderLabels(all);
  }

  function renderLabels(all: AnySelection<SVGGElement, PlacedLabel>) {
    all.select("text").attr("x", (d) => d.x).attr("y", (d) => d.y).attr("font-size", (d) => d.size).text((d) => d.text);
    all
      .select("line")
      .style("display", (d) => (d.from ? null : "none"))
      .attr("x1", (d) => d.from?.[0] ?? d.x)
      .attr("y1", (d) => d.from?.[1] ?? d.y)
      .attr("x2", (d) => d.x)
      .attr("y2", (d) => (d.from && d.from[1] < d.y ? d.y - d.size / 2 : d.y + d.size / 2));
  }

  const isOn = (id: string) => id === selected || id === hoveredId || !!highlight?.has(id) || !!clusters.find((c) => c.id === hoveredId)?.members.some((m) => m.id === id);
  const anyHot = () => !!(hoveredId || highlight?.size || selected);

  function styleLabels() {
    gLabels.selectAll<SVGGElement, PlacedLabel>("g.label").style("opacity", (d) => (anyHot() && !isOn(d.id) ? 0.55 : 1));
  }

  function styleState() {
    gCities.selectAll<SVGPathElement, City>("path.city").each(function (c) {
      const published = !!placeOf(c.id);
      const on = isOn(c.id);
      const chosen = c.id === selected;
      select(this)
        .style("fill-opacity", chosen ? 0.24 : on && published ? 0.18 : published ? 0.09 : on ? 0.05 : 0)
        .style("stroke-opacity", chosen ? 1 : on ? 0.9 : published ? 0.45 : 0)
        .style("stroke-width", chosen ? 2.2 : on ? 1.6 : 1);
    });
    pins().each(function (c) {
      const on = c.id === hoveredId || c.members.some((m) => isOn(m.id));
      const chosen = !!selected && c.members.some((m) => m.id === selected);
      const g = select(this).style("opacity", anyHot() && !on ? 0.45 : 1);
      const scale = chosen ? 1.18 : on ? 1.1 : 1;
      const was = pinScale.get(this) ?? 1;
      pinScale.set(this, scale);
      if (scale !== was) timed(g.select<SVGGElement>("g.icon"), 220, "hover").attr("transform", `scale(${scale})`);
      timed(g.select<SVGCircleElement>("circle.halo"), 320, "halo").style("stroke-opacity", chosen ? 0.6 : 0);
    });
    if (selected) pins().filter((c) => c.members.some((m) => m.id === selected)).raise();
    styleLabels();
  }

  function hover(c: Cluster | null, rect: DOMRect | null = null) {
    hoveredId = c?.id ?? null;
    styleState();
    callbacks.onHover(c && rect ? { cluster: c, name: c.members[0].name, anchor: rect, box: el.root.getBoundingClientRect() } : null);
  }

  // A city reads its own figures, even when its pin is part of a group; one without a published count says nothing more.
  function hoverCity(c: City, e: MouseEvent) {
    const p = placeOf(c.id);
    const own: Cluster | null = p ? { id: p.id, members: [p], x: transform.applyX(p.px), y: transform.applyY(p.py), r: head(people(p)), n: p.count, waiting: p.noVisit, leads: p.leads, group: false } : null;
    hoveredId = c.id;
    styleState();
    callbacks.onHover({ cluster: own, name: c.name, anchor: new DOMRect(e.clientX, e.clientY, 0, 0), box: el.root.getBoundingClientRect() });
  }

  function animateTo(target: ZoomTransform, duration: number) {
    svg.transition().duration(ms(duration)).ease(easeCubicInOut).call(zoomer.transform, target);
  }

  function fitPoints(points: Point[], cap: number) {
    const [x0, y0, x1, y1] = boundsOf(points);
    const k = Math.min(cap, MAX_ZOOM, FOCUS_FILL / Math.max((x1 - x0) / width, (y1 - y0) / height));
    animateTo(zoomIdentity.translate(width / 2, height / 2).scale(Math.max(1, k)).translate(-(x0 + x1) / 2, -(y0 + y1) / 2), 750);
  }

  const focusFeature = (f: Feature<Geometry>, cap = FOCUS_MAX) => fitPoints(worldPointsOf(f), cap);

  // Zooms in on a group's cities so it splits.
  function fitTo(members: Located[]) {
    fitPoints(members.flatMap((m) => {
      const city = cityOf(m.id);
      return city ? worldPointsOf(city.feature) : [[m.px, m.py] as Point];
    }), 6);
  }

  function focusOn(id: string) {
    const city = cityOf(id);
    if (city) focusFeature(city.feature);
  }

  function zoomBy(factor: number) {
    svg.transition().duration(ms(380)).ease(easeCubicOut).call(zoomer.scaleBy, factor);
  }

  // Turns the map, keeping the spot in the middle of the box in place; `home` also zooms back out to the fitted view.
  function turnTo(target: number, home = false) {
    const from = angle;
    const start = transform;
    const middle: Point = [width / 2, height / 2];
    const anchor = fromWorld(start.invert(middle) as Point, from, pivot, width, height);
    turning = true;
    svg.interrupt();
    select(el.root)
      .interrupt("turn")
      .transition("turn")
      .duration(ms(550))
      .ease(easeCubicInOut)
      .tween("turn", () => (u: number) => {
        angle = from + (target - from) * u;
        places = project(places);
        setExtent();
        const k = home ? start.k + (1 - start.k) * u : start.k;
        const [wx, wy] = toWorld(anchor, angle, pivot, width, height);
        const next = home ? zoomIdentity.translate(start.x * (1 - u), start.y * (1 - u)).scale(k) : zoomIdentity.translate(middle[0] - k * wx, middle[1] - k * wy).scale(k);
        svg.call(zoomer.transform, next);
      })
      .on("end interrupt", () => {
        turning = false;
        recluster("move");
      });
  }

  const resizer = new ResizeObserver(() => {
    const box = el.root.getBoundingClientRect();
    if (Math.abs(box.width - width) < 2 && Math.abs(box.height - height) < 2) return;
    select(el.root).interrupt("turn");
    svg.interrupt();
    layout();
    svg.call(zoomer.transform, zoomIdentity);
    recluster("move");
  });

  setPlaces(initialPlaces);
  layout();
  applyTransform();
  recluster("intro");
  resizer.observe(el.root);

  return {
    setPlaces(list: MapPlace[]) {
      setPlaces(list);
      recluster("data");
    },
    setDetail(layers: DetailLayers) {
      detail = layers;
      drawDetail(gBase, path, layers);
      styleRoads(gBase, transform.k);
    },
    setHighlight(ids: string[] | null) {
      highlight = ids ? new Set(ids) : null;
      styleState();
    },
    setSelected(id: string | null) {
      selected = id;
      styleState();
    },
    focusOn,
    zoomIn: () => zoomBy(ZOOM_STEP),
    zoomOut: () => zoomBy(1 / ZOOM_STEP),
    fit: () => turnTo(startAngle(width, height), true),
    turnLeft: () => turnTo(angle - ANGLE_STEP),
    turnRight: () => turnTo(angle + ANGLE_STEP),
    north: () => turnTo(0),
    destroy() {
      resizer.disconnect();
      select(el.root).interrupt("turn");
      svg.interrupt().on(".zoom", null).on("click", null);
      svg.selectAll("*").remove();
    },
  };
}

export type BubbleMap = ReturnType<typeof createBubbleMap>;
