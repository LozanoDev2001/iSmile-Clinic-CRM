// Builds the dashboard map's context layers (roads, rivers, lakes, parks, airport) inside Metro Manila from OpenStreetMap (ODbL).
// Usage: node scripts/geo/build-map-layers.mjs [--raw <dir>]. Downloads go to <dir> (default: the OS temp folder) and are reused when present.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const CONTEXT_OUT = path.join(ROOT, "frontend/public/geo/metro-manila-context.json");
const DETAIL_OUT = path.join(ROOT, "frontend/public/geo/metro-manila-detail.json");
const rawFlag = process.argv.indexOf("--raw");
const RAW = rawFlag > 0 ? process.argv[rawFlag + 1] : path.join(tmpdir(), "ismile-osm");

// Metro Manila's bounding box, west, south, east, north; anything wholly outside it is dropped.
const VIEW = [120.9, 14.34, 121.14, 14.79];
const BBOX = "14.25,120.80,14.90,121.32";
const MIRRORS = ["https://overpass-api.de", "https://overpass.private.coffee", "https://overpass.kumi.systems"];
const QUERIES = {
  roads: `way["highway"~"^(motorway|trunk|primary|secondary)$"](${BBOX});out tags geom;`,
  rivers: `way["waterway"~"^(river|canal)$"](${BBOX});out tags geom;`,
  "water-rel": `relation["natural"="water"](${BBOX});out geom;`,
  "water-way": `way["natural"="water"]["water"~"^(lake|reservoir|lagoon|pond|river)$"](${BBOX});out tags geom;`,
  parks: `(way["leisure"~"^(park|golf_course|nature_reserve)$"](${BBOX});way["landuse"~"^(cemetery|forest|recreation_ground)$"](${BBOX}););out tags geom;`,
  "parks-rel": `(relation["leisure"~"^(park|golf_course|nature_reserve)$"](${BBOX});relation["boundary"="protected_area"](${BBOX});relation["landuse"~"^(cemetery|forest)$"](${BBOX}););out geom;`,
  "airports-rel": `relation["aeroway"="aerodrome"](${BBOX});out geom;`,
};

async function download(name, query) {
  const file = path.join(RAW, `${name}.json`);
  if (existsSync(file)) return;
  for (let attempt = 0; attempt < MIRRORS.length * 3; attempt++) {
    const host = MIRRORS[attempt % MIRRORS.length];
    const res = await fetch(`${host}/api/interpreter`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "map-layer-builder/1.0" },
      body: `data=${encodeURIComponent(`[out:json][timeout:170];${query}`)}`,
    }).catch(() => null);
    const text = res ? await res.text() : "";
    if (res?.ok && text.startsWith("{")) return writeFileSync(file, text);
    console.log(`${name}: ${host} busy, retrying`);
    await new Promise((r) => setTimeout(r, 8000 + attempt * 4000));
  }
  throw new Error(`${name}: every Overpass mirror failed`);
}

const r5 = (v) => Math.round(v * 1e5) / 1e5;
const pt = (p) => [r5(p.lon), r5(p.lat)];
const inView = (pts) => pts.some(([x, y]) => x > VIEW[0] && x < VIEW[2] && y > VIEW[1] && y < VIEW[3]);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const signedArea = (ring) => ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + (p[0] * q[1] - q[0] * p[1]); }, 0);
// d3-geo wants exterior rings clockwise.
const clockwise = (ring) => (signedArea(ring) > 0 ? ring.slice().reverse() : ring);
const KM2_PER_DEG2 = 111 * 111 * Math.cos((14.6 * Math.PI) / 180);

// Douglas-Peucker in degrees; a closed ring is measured from its start point.
function simplify(pts, metres) {
  const tol = metres / 111000;
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let max = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = len < 1e-11 ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// Joins a relation's outer member ways end to end into closed rings.
function stitch(ways) {
  const pool = ways.map((w) => w.slice());
  const rings = [];
  while (pool.length) {
    let ring = pool.shift();
    let grew = true;
    while (grew && !same(ring[0], ring.at(-1))) {
      grew = false;
      for (let i = 0; i < pool.length; i++) {
        const w = pool[i];
        if (same(ring.at(-1), w[0])) ring = ring.concat(w.slice(1));
        else if (same(ring.at(-1), w.at(-1))) ring = ring.concat(w.slice(0, -1).reverse());
        else if (same(ring[0], w.at(-1))) ring = w.concat(ring.slice(1));
        else if (same(ring[0], w[0])) ring = w.slice().reverse().concat(ring.slice(1));
        else continue;
        pool.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

const read = (name) => JSON.parse(readFileSync(path.join(RAW, `${name}.json`), "utf8")).elements;

// Area rings from ways and relations, each place once (relation files first, as they carry member shapes).
function areas(files, test, minKm2, metres) {
  const seen = new Set();
  const out = [];
  for (const e of files.flatMap(read)) {
    if (seen.has(e.type + e.id) || !test(e.tags ?? {})) continue;
    seen.add(e.type + e.id);
    const rings = e.type === "way" ? (e.geometry ? [e.geometry.map(pt)] : []) : stitch((e.members ?? []).filter((m) => m.role !== "inner" && m.geometry).map((m) => m.geometry.map(pt)));
    for (const raw of rings) {
      const ring = simplify(raw, metres);
      if (ring.length >= 4 && inView(ring) && Math.abs(signedArea(ring) / 2) * KM2_PER_DEG2 >= minKm2) out.push(clockwise(ring));
    }
  }
  return out;
}

const ROAD_METRES = { motorway: 12, trunk: 14, primary: 18, secondary: 24 };
function roads(classes) {
  const out = Object.fromEntries(classes.map((c) => [c, []]));
  for (const e of read("roads")) {
    if (!e.geometry || !(e.tags.highway in out)) continue;
    const line = simplify(e.geometry.map(pt), ROAD_METRES[e.tags.highway]);
    if (inView(line)) out[e.tags.highway].push(line);
  }
  return out;
}

const GREEN = new Set(["park", "golf_course", "nature_reserve", "cemetery", "forest", "recreation_ground", "protected_area", "garden"]);
// Named rivers and floodways; small creeks and esteros are left out.
const RIVER = /(River|Floodway|Ilog)/i;

mkdirSync(RAW, { recursive: true });
for (const [name, query] of Object.entries(QUERIES)) await download(name, query);

const source = "© OpenStreetMap contributors, ODbL 1.0";
const context = {
  source,
  parks: areas(["parks-rel", "parks"], (t) => GREEN.has(t.leisure ?? t.landuse ?? t.boundary), 0.08, 12),
  water: areas(["water-rel", "water-way"], () => true, 0.05, 15),
  airports: areas(["airports-rel"], (t) => /Ninoy Aquino/.test(t.name ?? ""), 0.1, 10),
  roads: roads(["motorway", "trunk", "primary"]),
};
const detail = {
  source,
  roads: roads(["secondary"]),
  rivers: read("rivers").filter((e) => e.geometry && RIVER.test(e.tags.name ?? "")).map((e) => simplify(e.geometry.map(pt), 15)).filter(inView),
};
if (!context.airports.length || !context.water.length || !context.parks.length) throw new Error("A context layer came out empty");

writeFileSync(CONTEXT_OUT, JSON.stringify(context));
writeFileSync(DETAIL_OUT, JSON.stringify(detail));
console.log(`context ${Math.round(JSON.stringify(context).length / 1024)} KB, detail ${Math.round(JSON.stringify(detail).length / 1024)} KB`);
