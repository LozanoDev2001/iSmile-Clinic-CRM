import type { GeoPath } from "d3-geo";
import type { Selection } from "d3-selection";
import type { Feature, Geometry } from "geojson";

type Position = [number, number];
export type Ring = Position[];
export type Line = Position[];
export const ROAD_CLASSES = ["secondary", "primary", "trunk", "motorway"] as const;
export type RoadClass = (typeof ROAD_CLASSES)[number];

/** Roads, lakes, parks and the airport inside Metro Manila; loaded with the map. */
export interface ContextLayers {
  parks: Ring[];
  water: Ring[];
  airports: Ring[];
  roads: Partial<Record<RoadClass, Line[]>>;
}

/** Smaller roads and rivers; loaded after the map first shows. */
export interface DetailLayers {
  roads: Partial<Record<RoadClass, Line[]>>;
  rivers: Line[];
}

type Group = Selection<SVGGElement, unknown, null, undefined>;

const STYLE = {
  land: "#FBFAF7",
  park: "#DCEBD0",
  airport: "#E9E5EF",
  water: "#B9D7EF",
  border: "#B4C0CE",
} as const;
// Fill colour, fill width, casing colour, casing width.
const ROAD: Record<RoadClass, [string, number, string, number]> = {
  secondary: ["#FFFFFF", 1.1, "#E2DFD8", 2],
  primary: ["#FFFFFF", 1.7, "#DCD8CF", 2.9],
  trunk: ["#FFF1D0", 2.2, "#EED39D", 3.4],
  motorway: ["#FDE0A4", 2.8, "#E7BB6C", 4.2],
};
const MAX_ROAD_GROWTH = 2.4;

const polygon = (ring: Ring): Feature<Geometry> => ({ type: "Feature", properties: null, geometry: { type: "Polygon", coordinates: [ring] } });
const lines = (list: Line[]): Feature<Geometry> => ({ type: "Feature", properties: null, geometry: { type: "MultiLineString", coordinates: list } });

function roadPair(parent: Group, cls: RoadClass, d: string) {
  const [fill, , casing] = ROAD[cls];
  for (const [part, colour] of [["case", casing], ["fill", fill]] as const) {
    parent
      .append("path")
      .attr("class", `${part} ${cls}`)
      .attr("d", d)
      .attr("fill", "none")
      .attr("stroke", colour)
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round")
      .attr("vector-effect", "non-scaling-stroke");
  }
}

/** Draws Metro Manila: land, parks, airport, water and roads cut at its boundary, then the city borders. */
export function drawBase(g: Group, path: GeoPath, ncr: Feature<Geometry>[], context: ContextLayers, clipId: string) {
  g.selectAll("*").remove();
  g.append("clipPath").attr("id", clipId).selectAll("path").data(ncr).join("path").attr("d", path);
  const clipped = (name: string) => g.append("g").attr("class", name).attr("clip-path", `url(#${clipId})`);
  g.append("g").selectAll("path").data(ncr).join("path").attr("d", path).attr("fill", STYLE.land);
  const nature = clipped("nature");
  nature.selectAll("path.park").data(context.parks.map(polygon)).join("path").attr("class", "park").attr("d", path).attr("fill", STYLE.park);
  nature.selectAll("path.airport").data(context.airports.map(polygon)).join("path").attr("class", "airport").attr("d", path).attr("fill", STYLE.airport);
  const water = clipped("water");
  water.selectAll("path.lake").data(context.water.map(polygon)).join("path").attr("class", "lake").attr("d", path).attr("fill", STYLE.water);
  water.append("g").attr("class", "rivers");
  const roads = clipped("roads");
  roads.append("g").attr("class", "detail-roads");
  for (const cls of ROAD_CLASSES) {
    const list = context.roads[cls];
    if (list?.length) roadPair(roads, cls, path(lines(list)) ?? "");
  }
  g.append("g")
    .selectAll("path")
    .data(ncr)
    .join("path")
    .attr("d", path)
    .attr("fill", "none")
    .attr("stroke", STYLE.border)
    .attr("stroke-width", 0.9)
    .attr("vector-effect", "non-scaling-stroke");
}

/** Adds the smaller roads and rivers under the layers already drawn. */
export function drawDetail(g: Group, path: GeoPath, detail: DetailLayers) {
  const rivers = g.select<SVGGElement>("g.rivers");
  rivers.selectAll("*").remove();
  rivers.append("path").attr("d", path(lines(detail.rivers))).attr("fill", "none").attr("stroke", STYLE.water).attr("stroke-width", 1.6).attr("stroke-linecap", "round").attr("vector-effect", "non-scaling-stroke");
  const roads = g.select<SVGGElement>("g.detail-roads");
  roads.selectAll("*").remove();
  for (const cls of ROAD_CLASSES) {
    const list = detail.roads[cls];
    if (list?.length) roadPair(roads, cls, path(lines(list)) ?? "");
  }
}

/** Roads widen a little as the map zooms in, and the small ones fade in so the full view stays calm. */
export function styleRoads(g: Group, k: number) {
  const grow = Math.min(MAX_ROAD_GROWTH, k ** 0.45);
  for (const cls of ROAD_CLASSES) {
    const [, width, , casing] = ROAD[cls];
    g.selectAll(`path.fill.${cls}`).attr("stroke-width", width * grow);
    g.selectAll(`path.case.${cls}`).attr("stroke-width", casing * grow);
  }
  g.selectAll("path.secondary").attr("opacity", Math.min(1, 0.35 + (k - 1) * 0.5));
}
