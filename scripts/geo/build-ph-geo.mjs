// Builds the Philippine locality list (backend) and the Metro Manila dashboard map (frontend) from PSA PSGC boundaries.
// Source: faeldon/philippines-json-maps (MIT), pinned below. Usage: node scripts/geo/build-ph-geo.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const COMMIT = "c723de5be61a2445cb1494d4f8c00ec211a30601";
const BASE = `https://raw.githubusercontent.com/faeldon/philippines-json-maps/${COMMIT}/latest/geojson`;
const ROOT = path.resolve(import.meta.dirname, "../..");
const LOCALITIES_OUT = path.join(ROOT, "backend/src/features/locations/ph-localities.json");
const MAP_OUT = path.join(ROOT, "frontend/public/geo/metro-manila.json");

const NCR = "1300000000";
// Provinces around Metro Manila whose municipal borders are drawn on the map.
const REGIONS = {
  "0100000000": "Ilocos Region", "0200000000": "Cagayan Valley", "0300000000": "Central Luzon", "0400000000": "Calabarzon",
  "0500000000": "Bicol Region", "0600000000": "Western Visayas", "0700000000": "Central Visayas", "0800000000": "Eastern Visayas",
  "0900000000": "Zamboanga Peninsula", "1000000000": "Northern Mindanao", "1100000000": "Davao Region", "1200000000": "Soccsksargen",
  "1300000000": "National Capital Region", "1400000000": "Cordillera Administrative Region", "1600000000": "Caraga",
  "1700000000": "Mimaropa", "1800000000": "Negros Island Region", "1900000000": "Bangsamoro",
};
const METRO_MANILA_CITIES = ["Caloocan", "Las Piñas", "Makati", "Malabon", "Mandaluyong", "Manila", "Marikina", "Muntinlupa", "Navotas", "Parañaque", "Pasay", "Pasig", "Pateros", "Quezon City", "San Juan", "Taguig", "Valenzuela"];

const code = (n) => String(n).padStart(10, "0");
const round = (d) => (c) => (typeof c[0] === "number" ? [+c[0].toFixed(d), +c[1].toFixed(d)] : c.map(round(d)));
// d3-geo wants exterior rings clockwise and holes counter-clockwise; the source winds them the other way.
const signedArea = (ring) => ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]; return a + (p[0] * q[1] - q[0] * p[1]); }, 0);
const orient = (poly) => poly.map((ring, i) => ((i === 0) === (signedArea(ring) > 0) ? ring.slice().reverse() : ring));
const slim = (g, d) => {
  const c = g.coordinates.map(round(d));
  return { type: g.type, coordinates: g.type === "Polygon" ? orient(c) : c.map(orient) };
};
// Centroid of the largest polygon: a point in the main body of the place, not in the sea between islands.
function anchor(g) {
  let best = null;
  for (const poly of g.type === "Polygon" ? [g.coordinates] : g.coordinates) {
    const ring = poly[0];
    let a = 0, x = 0, y = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      a += f; x += (ring[j][0] + ring[i][0]) * f; y += (ring[j][1] + ring[i][1]) * f;
    }
    if (!best || Math.abs(a) > Math.abs(best.a)) best = { a, c: [+(x / (3 * a)).toFixed(4), +(y / (3 * a)).toFixed(4)] };
  }
  return best.c;
}
// "City of Antipolo" reads as "Antipolo City"; Metro Manila keeps the short names the clinic already uses.
function label(name, inside) {
  if (inside) return name === "Quezon City" ? name : name.replace(/^City of /, "").replace(/ City$/, "");
  return name.startsWith("City of ") ? `${name.slice(8)} City` : name;
}

async function getJson(file) {
  const res = await fetch(`${BASE}/${file}`);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return res.json();
}

async function listing(dir) {
  const res = await fetch(`https://api.github.com/repos/faeldon/philippines-json-maps/contents/latest/geojson/${dir}?ref=${COMMIT}`);
  if (!res.ok) throw new Error(`${dir}: ${res.status}`);
  return (await res.json()).map((f) => f.name);
}

const provinceFiles = await listing("regions/lowres");
const provinces = (await Promise.all(provinceFiles.map((f) => getJson(`regions/lowres/${f}`)))).flatMap((fc) => fc.features);
const provinceName = new Map(provinces.map((p) => [code(p.properties.adm2_psgc), p.properties.adm2_en]));

const municityFiles = await listing("provdists/medres");
const municities = [];
for (const f of municityFiles) {
  const fc = await getJson(`provdists/medres/${f}`);
  municities.push(...fc.features);
}

const localities = municities.map((f) => {
  const p = f.properties, region = code(p.adm1_psgc), inside = region === NCR;
  const province = provinceName.get(code(p.adm2_psgc));
  // Independent cities outside any province are listed by region.
  const area = inside ? "Metro Manila" : province?.includes("(Not a Province)") ? REGIONS[region] : province;
  return { psgc: code(p.adm3_psgc), name: label(p.adm3_en, inside), province: area, region, anchor: anchor(f.geometry) };
}).sort((a, b) => a.psgc.localeCompare(b.psgc));

const ncrNames = localities.filter((l) => l.region === NCR).map((l) => l.name).sort();
if (JSON.stringify(ncrNames) !== JSON.stringify([...METRO_MANILA_CITIES].sort())) throw new Error(`Metro Manila names differ: ${ncrNames.join(", ")}`);
if (new Set(localities.map((l) => l.psgc)).size !== localities.length) throw new Error("Duplicate PSGC codes");
const keys = localities.map((l) => `${l.name}|${l.province}`);
if (new Set(keys).size !== keys.length) throw new Error("Two localities share a name in one province");
if (localities.some((l) => !l.province || !REGIONS[l.region])) throw new Error("A locality has no province or region");

mkdirSync(path.dirname(LOCALITIES_OUT), { recursive: true });
writeFileSync(LOCALITIES_OUT, JSON.stringify({
  source: `PSA PSGC ${COMMIT.slice(0, 7)} via faeldon/philippines-json-maps (MIT)`,
  regions: REGIONS,
  localities: localities.map((l) => [l.psgc, l.name, l.province, l.region, l.anchor[0], l.anchor[1]]),
}));

const feature = (f, digits, props) => ({ type: "Feature", geometry: slim(f.geometry, digits), properties: props });
const map = {
  ncr: municities.filter((f) => code(f.properties.adm1_psgc) === NCR).map((f) => feature(f, 4, { psgc: code(f.properties.adm3_psgc), name: label(f.properties.adm3_en, true) })),
};
mkdirSync(path.dirname(MAP_OUT), { recursive: true });
writeFileSync(MAP_OUT, JSON.stringify(map));
console.log(`${localities.length} localities, ${map.ncr.length} Metro Manila on the map`);
