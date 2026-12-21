// Records the website shots for the iSmile commercial (promo-video-plan/PRODUCTION-PLAN.md): one MP4 per shot and take,
// with an in-page guard that logs every frame in which excluded content is visible.
// Usage: node scripts/demo/record-commercial.mjs [baseUrl] [shotIds,comma,separated]   (env TAKES=n, default 1)
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { director, openStage, section, startCapture, warmUp } from "./lib/screencast.mjs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const ONLY = process.argv[3]?.split(",");
const TAKES = Number(process.env.TAKES ?? 1);
// Lighter screencast frames repaint faster during camera moves (fewer repeated frames); 75 is visually clean after x264.
const JPEG_QUALITY = 75;
const ROOT = path.resolve("promo-video-plan");
const LOGS = path.join(ROOT, "capture-logs");
const HANDLE_MS = 1000;
const BEAT = 750;

const FORMATS = {
  desktop: { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 4 / 3, prefix: "16x9" },
  mobile: { viewport: { width: 405, height: 720 }, deviceScaleFactor: 8 / 3, prefix: "9x16" },
};

// Content the plan excludes until approved or fixed; any visible pixel of these is a failed take.
const FORBIDDEN = [
  ["announcement bar (unconfirmed address and phone)", ".site > div.bg-brand-900"],
  ["phone link", 'a[href^="tel:"]'],
  ["approach item 05 (Hygiene and safety placeholder)", `${section("approach-title")} ol > li:nth-child(5)`],
  ["practice photos (licence unconfirmed)", `${section("practice-title")} figure`],
  ["full-width smile photo (low resolution)", "main > div figure"],
  ["doctor silhouettes", `${section("dentists-title")} li .aspect-square:not(:has(img))`],
  ["testimonials (sample text)", `${section("voices-title")} header, ${section("voices-title")} figure`],
  ["closing contact column (phone, hours)", `${section("closing-title")} > div > div`],
  ["editor placeholder", ".site .border-dashed.border-clay"],
  ["footer (email placeholder)", "footer"],
];

// Runs in the page: on every animation frame, records which forbidden elements are on screen and not fully transparent.
function installGuard(forbidden) {
  const hits = {};
  const opacity = (el) => {
    let o = 1;
    for (let n = el; n instanceof Element; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden") return 0;
      o *= Number(cs.opacity);
    }
    return o;
  };
  const tick = () => {
    for (const [name, selector] of forbidden) {
      for (const el of document.querySelectorAll(selector)) {
        const r = el.getBoundingClientRect();
        const onScreen = r.width >= 1 && r.height >= 1 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
        if (!onScreen || opacity(el) < 0.02) continue;
        hits[name] ??= { frames: 0, firstMs: Math.round(performance.now() - window.__guardStart) };
        hits[name].frames++;
      }
    }
    requestAnimationFrame(tick);
  };
  window.__guardStart = performance.now();
  window.__guardHits = hits;
  requestAnimationFrame(tick);
}

// A point q (viewport px, camera at rest) appears at screen position `screen` under camera scale s with this origin.
const originFor = (s, q, screen) => (screen - s * q) / (1 - s);

async function docRect(page, selector) {
  return page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y + scrollY, w: r.width, h: r.height };
  });
}

// The rendered text's box, which can be much smaller than a stretched grid item's element box.
async function textRect(page, selector) {
  return page.locator(selector).first().evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return { x: r.x, y: r.y + scrollY, w: r.width, h: r.height };
  });
}

// Camera and scroll moves made through this director are logged as motion intervals for the stutter check.
let activeMotions = null;
let activeClock = null;
function tracked(dir) {
  const wrap = (fn) => async (...args) => {
    const start = activeClock?.();
    await fn(...args);
    if (activeMotions && start !== undefined) activeMotions.push([start, activeClock()]);
  };
  return { ...dir, camera: wrap(dir.camera), scrollToY: wrap(dir.scrollToY), moveTo: wrap(dir.moveTo) };
}

// Scroll and camera applied in one task, so no frame shows one without the other.
const place = (page, top, s, x, y) =>
  page.evaluate(([top, s, x, y]) => {
    window.scrollTo({ top, behavior: "instant" });
    window.__cameraSet(s, x, y);
  }, [top, s, x, y]);

// Capture browser only: holds the headline's typing until the hero photo has painted, so letters never type beside an empty photo slot.
function holdTyping() {
  const style = document.createElement("style");
  style.id = "rec-hold";
  style.textContent = ".type-char{animation-play-state:paused!important}";
  document.documentElement.append(style);
}

async function releaseTyping(page) {
  await page.waitForFunction(() => {
    const img = document.querySelector('section[aria-labelledby="hero-title"] img');
    return img?.complete && img.naturalWidth > 0;
  });
  await page.evaluate(async () => {
    await document.querySelector('section[aria-labelledby="hero-title"] img').decode();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    document.getElementById("rec-hold")?.remove();
  });
}

async function loadAt(page, url = BASE) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // The doctors carousel auto-rotates and its active card is taller, so everything below it shifts mid-take; lock the (never framed) section's height.
  await page.evaluate((sel) => {
    const doctors = document.querySelector(sel);
    if (doctors) doctors.style.height = `${doctors.getBoundingClientRect().height}px`;
  }, section("dentists-title"));
}

// Records one take: guard on, capture, the shot's moves between "in" and "out" markers, then QC facts from the page.
async function record(page, context, file, size, moves, { guardAfterLoad = false } = {}) {
  if (!guardAfterLoad) await page.evaluate(installGuard, FORBIDDEN);
  const capture = await startCapture(context, page, { output: file, ...size, quality: JPEG_QUALITY });
  const mark = (name) => capture.scene(name);
  const motions = [];
  activeMotions = motions;
  activeClock = capture.elapsed;
  await page.waitForTimeout(HANDLE_MS);
  mark("in");
  await moves(mark);
  mark("out");
  await page.waitForTimeout(HANDLE_MS);
  const facts = await page.evaluate(() => ({
    guardHits: window.__guardHits ?? null,
    cursorOverlay: !!document.getElementById("rec-cursor"),
    headerPosition: getComputedStyle(document.querySelector(".site > header")).position,
  }));
  const fresh = [...capture.freshFrames()];
  activeMotions = null;
  activeClock = null;
  const scenes = await capture.stop();
  return { scenes, motions, fresh, ...facts };
}

// ---------- Desktop shots (1440 × 810 CSS at 4/3 → 1920 × 1080) ----------

async function s02Hero({ context, size, file, d }) {
  const page = await context.newPage();
  await loadAt(page);
  const h1 = await docRect(page, "#hero-title");
  const P = { x: h1.x, y: h1.y + h1.h / 2 };
  await page.goto("about:blank");
  // Framed on the headline from the first painted frame, which also keeps the announcement bar (unconfirmed phone) out of frame.
  await page.addInitScript((c) => (window.__camInit = c), { s: 1.7, x: P.x, y: P.y });
  await page.addInitScript(holdTyping);
  const dir = tracked(director(page, FORMATS.desktop.viewport, { headerOffset: 0 }));
  const result = await record(
    page,
    context,
    file,
    size,
    async (mark) => {
      await page.goto(BASE, { waitUntil: "domcontentloaded" });
      await page.evaluate(installGuard, FORBIDDEN);
      await releaseTyping(page);
      mark("typing");
      dir.camera(1.64, P.x, P.y, 2200);
      await dir.wait(2400);
      mark("pull-out");
      // The scroll finishes before the zoom, so the announcement bar has left the page before the frame reaches it.
      await Promise.all([dir.camera(1, P.x, P.y, 3000), dir.scrollToY(36, { speed: 1e9, minMs: 2000 })]);
      mark("hold");
      await dir.wait(BEAT * 2);
    },
    { guardAfterLoad: true },
  );
  await page.close();
  return result;
}

async function s05Practice({ page, context, size, file, d }) {
  await loadAt(page);
  const sec = section("practice-title");
  const secR = await docRect(page, sec);
  const mirror = await docRect(page, `${sec} figure`);
  const stmt = await docRect(page, `${sec} p.type-words`);
  const phraseStart = await docRect(page, `${sec} p.type-words [aria-hidden] em`);
  const phraseEnd = await page.locator(`${sec} p.type-words [aria-hidden] em`).last().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width, y: r.y + scrollY + r.height / 2 };
  });
  // Final scroll puts the section's top rule near the top; the camera keeps the mirror photo (cols 1–3) just off the left edge.
  const finalTop = secR.y + 40;
  const s = 1.5;
  const P = { x: (s * (mirror.x + mirror.w) + 8) / (s - 1), y: originFor(s, stmt.y - finalTop + stmt.h / 2, 420) };
  const phraseQ = { x: (phraseStart.x + phraseEnd.x) / 2, y: phraseEnd.y - finalTop };
  await place(page, finalTop - 360, s, P.x, P.y);
  return record(page, context, file, size, async (mark) => {
    await d.wait(BEAT);
    mark("scroll-in");
    await d.scrollToY(finalTop, { speed: 1e9, minMs: 1500 });
    mark("statement-types");
    await d.wait(3500);
    mark("push-to-phrase");
    await d.camera(1.7, phraseQ.x, phraseQ.y, 3000);
    await d.wait(BEAT);
  });
}

async function s06Services({ page, context, size, file, d }) {
  await loadAt(page);
  const sec = section("services-title");
  const secR = await docRect(page, sec);
  const h2 = await docRect(page, "#services-title");
  const cards = await page.locator(`${sec} li`).evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y + scrollY, w: r.width, h: r.height };
  }));
  const tile = cards.at(-1);
  const top0 = secR.y;
  // Opens large on "Complete care," with the cards scaled out of view (unrevealed), then pulls back as they rise in.
  const s0 = 3.3;
  const P0 = { x: originFor(s0, h2.x, 150), y: originFor(s0, h2.y - top0, 200) };
  await place(page, top0, s0, P0.x, P0.y);
  const top1 = top0 + 300;
  const rowY = cards[0].y - top1 + cards[0].h / 2;
  // Centres a card, clamped so the zoomed frame never runs past the page's left or right edge.
  const half = 720 / 1.7;
  const rowCentre = (c) => ({ x: (1.7 * Math.min(Math.max(c.x + c.w / 2, half), 1440 - half) - 720) / 0.7, y: (1.7 * rowY - 405) / 0.7 });
  const tileBottomTarget = 600;
  const top2 = tile.y + tile.h - tileBottomTarget;
  const tileVp = { x: tile.x + tile.w / 2, top: tile.y - top2, bottom: tileBottomTarget };
  const tileFrame = { x: (1.3 * tileVp.x - 720) / 0.3, y: (1.3 * (tileVp.bottom + 100) - 810) / 0.3 };
  const navy = { x: tileVp.x, y: tileVp.top + tile.h * 0.36 };
  return record(page, context, file, size, async (mark) => {
    await d.wait(BEAT);
    mark("pull-out-reveal");
    await d.camera(1, P0.x, P0.y, 2250);
    await d.wait(BEAT);
    mark("scroll-rows-3-4");
    await d.scrollToY(top1, { speed: 1e9, minMs: 1500 });
    await d.wait(1500);
    mark("row-1-pan");
    const first = rowCentre(cards[0]);
    await d.camera(1.7, first.x, first.y, 900);
    for (const c of cards.slice(1, 4)) {
      const p = rowCentre(c);
      await d.camera(1.7, p.x, p.y, BEAT);
    }
    await d.wait(BEAT / 2);
    mark("tilt-to-tile");
    await d.scrollToY(top2, { speed: 1e9, minMs: 2000 });
    await d.camera(1.3, tileFrame.x, tileFrame.y, 1200);
    mark("tile-hover");
    const hx = 1.3 * tileVp.x - 0.3 * tileFrame.x;
    const hy = 1.3 * ((tileVp.top + tileVp.bottom) / 2) - 0.3 * tileFrame.y;
    await d.moveTo(hx, hy, 500);
    await d.wait(BEAT);
    await d.moveTo(720, 795, 300);
    await d.wait(400);
    mark("push-into-navy");
    await d.camera(14, navy.x, navy.y, 900);
    await d.wait(500);
  });
}

async function s07Approach({ page, context, size, file, d }) {
  await loadAt(page);
  const sec = section("approach-title");
  const secR = await docRect(page, sec);
  const item5 = await docRect(page, `${sec} ol > li:nth-child(5)`);
  const top = secR.y;
  const sf = 1.1;
  // Item 05's top lands below the frame (and below the reveal line), so it is never revealed or shown;
  // with the section top at the viewport top, this origin also keeps the photo above the section out of frame.
  const Pf = { x: originFor(sf, 80, 60), y: originFor(sf, item5.y - top, 822) };
  const P0 = { x: 300, y: 600 };
  await place(page, top, 4, P0.x, P0.y);
  return record(page, context, file, size, async (mark) => {
    await d.wait(BEAT);
    mark("pull-out-reveal");
    await d.camera(sf, Pf.x, Pf.y, 3000);
    await d.wait(1500);
    mark("drift");
    await d.camera(1.12, Pf.x, Pf.y, 3000);
  });
}

async function s09Journey({ page, context, size, file, d }) {
  await loadAt(page);
  const sec = section("journey-title");
  const secR = await docRect(page, sec);
  const h2 = await docRect(page, "#journey-title");
  const steps = await page.locator(`${sec} ol > li`).evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y + scrollY, w: r.width, h: r.height };
  }));
  const top = secR.y - 80;
  const s0 = 2.9;
  const P0 = { x: originFor(s0, h2.x + 200, 720), y: originFor(s0, h2.y - top + h2.h / 2, 380) };
  await place(page, top, s0, P0.x, P0.y);
  return record(page, context, file, size, async (mark) => {
    await d.wait(BEAT);
    mark("pull-out-reveal");
    await d.camera(1, P0.x, P0.y, 2250);
    await d.wait(BEAT);
    mark("track-steps");
    let last;
    for (const [i, st] of steps.entries()) {
      const q = { x: Math.min(Math.max(st.x + st.w / 2, 360), 1080), y: st.y - top + st.h / 2 };
      last = { x: 2 * q.x - 720, y: 2 * q.y - 405 };
      await d.camera(2, last.x, last.y, i === 0 ? 900 : 500);
      await d.wait(1000);
    }
    mark("pull-out");
    // Just short of 1×, centred across the steps: keeps a margin above the testimonials header (~25 px below the 1× frame).
    await d.camera(1.06, 720, last.y, 1500);
    await d.wait(BEAT);
  });
}

async function s10Closing({ page, context, size, file, d }) {
  await loadAt(page);
  const sec = section("closing-title");
  const secR = await docRect(page, sec);
  const h2 = await textRect(page, "#closing-title");
  const Y = 200;
  const top = secR.y - Y;
  const H = secR.h;
  // A y-origin that keeps the frame inside the navy section, with a safety margin, at both 1.7 and 1.8 (no FAQ above, no footer below).
  const M = 8;
  const range = (s) => [(s * (Y + M)) / (s - 1), (s * (Y + H - M) - 810) / (s - 1)];
  const [a1, b1] = range(1.7);
  const [a2, b2] = range(1.8);
  const lo = Math.max(a1, a2);
  const hi = Math.min(b1, b2);
  if (lo > hi) throw new Error("S10: no y-origin keeps the closing section in frame at 1.7× and 1.8×");
  // x-origin ≥ 0 so the zoomed frame never reaches past the page's left edge.
  const Pf = { x: Math.max(0, originFor(1.7, h2.x + h2.w / 2, 720)), y: (lo + hi) / 2 };
  const h2Bottom = h2.y - top + h2.h;
  // At 4× the frame shows content from P − P/4 to P + (viewport − P)/4; keep that inside the empty navy below the headline.
  const yLo = (h2Bottom + 10) / 0.75;
  const yHi = (Y + H - 10 - 810 / 4) / 0.75;
  const P0 = { x: h2.x + h2.w / 2, y: (yLo + yHi) / 2 };
  await place(page, top, 4, P0.x, P0.y);
  return record(page, context, file, size, async (mark) => {
    await d.wait(BEAT);
    mark("pull-out-reveal");
    await d.camera(1.7, Pf.x, Pf.y, 3000);
    await d.wait(1000);
    mark("push");
    await d.camera(1.8, Pf.x, Pf.y, 3000);
  });
}

// ---------- Mobile shots (405 × 720 CSS at 8/3 → 1080 × 1920) ----------

async function v01Hero({ context, size, file }) {
  const page = await context.newPage();
  await loadAt(page);
  const h1 = await docRect(page, "#hero-title");
  const s = 1.22;
  // High enough that the announcement bar (36 px, with a phone link) stays above the frame.
  const P = { x: h1.x, y: Math.max(h1.y + h1.h / 2, (40 * s) / (s - 1)) };
  await page.goto("about:blank");
  await page.addInitScript((c) => (window.__camInit = c), { s, x: P.x, y: P.y });
  await page.addInitScript(holdTyping);
  const dir = tracked(director(page, FORMATS.mobile.viewport, { headerOffset: 0 }));
  const result = await record(
    page,
    context,
    file,
    size,
    async (mark) => {
      await page.goto(BASE, { waitUntil: "domcontentloaded" });
      await page.evaluate(installGuard, FORBIDDEN);
      await releaseTyping(page);
      mark("typing");
      await dir.wait(3000);
      mark("push-careful");
      await dir.camera(1.3, P.x, P.y, 3000);
    },
    { guardAfterLoad: true },
  );
  await page.close();
  return result;
}

async function v04Practice({ page, context, size, file, d }) {
  await loadAt(page);
  const sec = section("practice-title");
  const secR = await docRect(page, sec);
  const finalTop = secR.y + 20;
  await place(page, finalTop - 330, 1.05, 202, 360);
  return record(page, context, file, size, async (mark) => {
    await d.wait(BEAT);
    mark("scroll-in");
    await d.scrollToY(finalTop, { speed: 1e9, minMs: 1500 });
    mark("statement-types");
    await d.wait(3800);
  });
}

// A viewport origin whose zoomed window (at scale s, with the page scrolled to scrollTop) shows only the tile's plain fill: inside the tile and clear of its text and icon.
async function plainNavyOrigin(page, selector, scrollTop, s, vp) {
  const { tile, marks } = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const box = (r) => ({ l: r.left, t: r.top + scrollY, r: r.right, b: r.bottom + scrollY });
    const leaves = [...el.querySelectorAll("*")].filter((n) => !n.children.length || n.tagName === "svg");
    return { tile: box(el.getBoundingClientRect()), marks: leaves.map((n) => box(n.getBoundingClientRect())).filter((m) => m.r > m.l && m.b > m.t) };
  }, selector);
  const pad = 6;
  const windowAt = (x, y) => ({ l: x - x / s, r: x + (vp.width - x) / s, t: y - y / s + scrollTop, b: y + (vp.height - y) / s + scrollTop });
  const clear = (w) => w.l >= tile.l + pad && w.r <= tile.r - pad && w.t >= tile.t + pad && w.b <= tile.b - pad
    && marks.every((m) => w.r < m.l - pad || w.l > m.r + pad || w.b < m.t - pad || w.t > m.b + pad);
  const cx = (tile.l + tile.r) / 2;
  const cy = (tile.t + tile.b) / 2 - scrollTop;
  let best = null;
  for (let x = 0; x <= vp.width; x += 2) {
    for (let y = 0; y <= vp.height; y += 2) {
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (clear(windowAt(x, y)) && (!best || d < best.d)) best = { x, y, d };
    }
  }
  if (!best) throw new Error(`No plain area in ${selector} for a ${s}× push`);
  return { x: best.x, y: best.y };
}

async function v05Services({ page, context, size, file, d }) {
  await loadAt(page);
  const sec = section("services-title");
  const secR = await docRect(page, sec);
  const tile = await docRect(page, `${sec} li:last-child`);
  const start = secR.y + 40;
  // Ends with the tile low enough that the section's bottom (and the photo below it) stays off-screen.
  const end = tile.y + tile.h - 630;
  await place(page, start, 1, 202, 360);
  const navy = await plainNavyOrigin(page, `${sec} li:last-child`, end, 14, { width: 405, height: 720 });
  return record(page, context, file, size, async (mark) => {
    await d.wait(BEAT);
    mark("scroll-grid");
    await d.scrollToY(end, { speed: 120, minMs: 6000 });
    await d.wait(1000);
    mark("push-into-navy");
    await d.camera(14, navy.x, navy.y, 900);
    await d.wait(500);
  });
}

async function v06Approach({ page, context, size, file, d }) {
  await loadAt(page);
  const sec = section("approach-title");
  const secR = await docRect(page, sec);
  const item5 = await docRect(page, `${sec} ol > li:nth-child(5)`);
  const top0 = secR.y;
  const top1 = item5.y - 692;
  await place(page, top0, 14, 202, 20);
  return record(page, context, file, size, async (mark) => {
    await d.wait(BEAT);
    mark("pull-out-reveal");
    await d.camera(1, 202, 20, 2500);
    await d.wait(BEAT);
    mark("scroll-items");
    await d.scrollToY(top1, { speed: 1e9, minMs: 2000 });
    await d.wait(1500);
  });
}

async function v08Journey({ page, context, size, file, d }) {
  await loadAt(page);
  const sec = section("journey-title");
  const secR = await docRect(page, sec);
  const steps = await page.locator(`${sec} ol > li`).evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { y: r.y + scrollY, h: r.height };
  }));
  // The last stop keeps the next section's heading (testimonials) below the frame.
  const nextHeading = secR.y + secR.h + 80;
  const lastStop = Math.min(steps[4].y + steps[4].h - 690, nextHeading - 730);
  await place(page, secR.y, 1, 202, 360);
  const stops = [1, 2, 3].map((i) => Math.min(steps[i].y - 200, lastStop)).concat(lastStop);
  return record(page, context, file, size, async (mark) => {
    await d.wait(BEAT);
    mark("step-scroll");
    for (const y of stops) {
      await d.scrollToY(y, { speed: 1e9, minMs: 900 });
      await d.wait(600);
    }
    await d.wait(BEAT);
  });
}

const SHOTS = [
  { id: "S02", name: "hero-typed-headline", format: "desktop", sticky: true, run: s02Hero },
  { id: "S05", name: "practice-we-listen-first", format: "desktop", run: s05Practice },
  { id: "S06", name: "services-complete-care", format: "desktop", run: s06Services },
  { id: "S07", name: "approach-what-you-can-expect", format: "desktop", run: s07Approach },
  { id: "S09", name: "journey-five-steps", format: "desktop", run: s09Journey },
  { id: "S10", name: "closing-a-conversation", format: "desktop", run: s10Closing },
  { id: "V01", name: "hero-typed-headline", format: "mobile", sticky: true, run: v01Hero },
  { id: "V04", name: "practice-we-listen-first", format: "mobile", run: v04Practice },
  { id: "V05", name: "services-grid-scroll", format: "mobile", run: v05Services },
  { id: "V06", name: "approach-items-01-04", format: "mobile", run: v06Approach },
  { id: "V08", name: "journey-five-steps", format: "mobile", run: v08Journey },
];

// Extra Chromium flags for the capture browser, e.g. GPU rasterisation, from CHROME_ARGS (space-separated).
const browser = await chromium.launch({ args: (process.env.CHROME_ARGS ?? "").split(" ").filter(Boolean) });
const stages = new Map();
// One capture context per format and header mode, warmed once; every take still starts from a fresh page load.
async function stageFor(format, sticky) {
  const key = `${format}:${sticky}`;
  if (!stages.has(key)) {
    const { viewport, deviceScaleFactor } = FORMATS[format];
    const stage = await openStage(browser, { viewport, deviceScaleFactor, cursor: false, staticHeader: !sticky });
    await warmUp(stage.page, BASE);
    stages.set(key, stage);
  }
  return stages.get(key);
}

mkdirSync(LOGS, { recursive: true });
for (const shot of SHOTS.filter((s) => !ONLY || ONLY.includes(s.id))) {
  const { viewport, deviceScaleFactor, prefix } = FORMATS[shot.format];
  const size = { width: Math.round(viewport.width * deviceScaleFactor), height: Math.round(viewport.height * deviceScaleFactor) };
  const dir = path.join(ROOT, "recordings", shot.format);
  mkdirSync(dir, { recursive: true });
  const { context, page } = await stageFor(shot.format, !!shot.sticky);
  for (let take = 1; take <= TAKES; take++) {
    const base = `${prefix}_${shot.id}_${shot.name}_t${String(take).padStart(2, "0")}`;
    const file = path.join(dir, `${base}.mp4`);
    const d = tracked(director(page, viewport, { headerOffset: 0 }));
    await page.mouse.move(viewport.width * 0.98, viewport.height * 0.98);
    const result = await shot.run({ page, context, size, file, d });
    writeFileSync(path.join(LOGS, `${base}.json`), JSON.stringify({ shot: shot.id, take, file: path.relative(ROOT, file), size, fps: 30, ...result }, null, 2));
    const hits = Object.keys(result.guardHits ?? {});
    console.log(`${base}: ${hits.length ? `EXCLUDED CONTENT VISIBLE → ${hits.join("; ")}` : "guard clean"}, header ${result.headerPosition}, cursor overlay ${result.cursorOverlay}`);
  }
}
await browser.close();
