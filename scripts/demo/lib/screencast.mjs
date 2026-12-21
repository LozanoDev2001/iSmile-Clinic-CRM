// Shared capture tools for the website videos: a constant-frame-rate CDP screencast piped to ffmpeg, and a "director" for cursor, scroll and camera moves.
import { spawn } from "node:child_process";

const FPS = 30;

// Recording-only overlays, injected into the capture browser only: an optional drawn cursor (headless has none),
// an optional non-sticky site header, the Next.js dev badge and scrollbars hidden,
// and a camera that scales <body> around a viewport point so zooms re-render crisply.
function recordingOverlay({ cursor: showCursor, staticHeader }) {
  const ARROW = `<svg width="28" height="28" viewBox="0 0 28 28"><path d="M5 3l16 11.5-7 1.2 4.2 8.3-3.1 1.5-4.2-8.4L5 22z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  const HAND = `<svg width="28" height="28" viewBox="0 0 28 28"><path d="M10 13V5.5a1.8 1.8 0 013.6 0V12l.1-1.6a1.8 1.8 0 013.5.3V13l.2-1a1.7 1.7 0 013.3.6V18c0 4-2.6 7-6.6 7h-1.2c-2.4 0-4-1-5.3-3L4.4 17a1.8 1.8 0 012.9-2.1L10 17.5z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round" transform="translate(-4 -2)"/></svg>`;
  const cam = { s: 1, x: innerWidth / 2, y: innerHeight / 2 };
  const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const apply = () => {
    if (!document.body) return;
    document.body.style.transform = cam.s === 1 ? "" : `scale(${cam.s})`;
    document.body.style.transformOrigin = `${cam.x}px ${scrollY + cam.y}px`;
  };
  const tick = () => {
    // A framing set by a page init script before navigation applies from the first painted frame.
    if (window.__camInit) {
      Object.assign(cam, window.__camInit);
      window.__camInit = null;
    }
    apply();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // A new move cancels any move still running.
  let moveId = 0;
  window.__camera = (s, x, y, ms) =>
    new Promise((done) => {
      const id = ++moveId;
      const from = { ...cam };
      const start = performance.now();
      const step = (t) => {
        if (id !== moveId) return done();
        const p = ms ? ease(Math.min(1, (t - start) / ms)) : 1;
        cam.s = from.s + (s - from.s) * p;
        cam.x = from.x + (x - from.x) * p;
        cam.y = from.y + (y - from.y) * p;
        p < 1 ? requestAnimationFrame(step) : done();
      };
      requestAnimationFrame(step);
    });
  // Sets the camera within the current task, so a scroll and a zoom made together land on the same frame.
  window.__cameraSet = (s, x, y) => {
    moveId++;
    Object.assign(cam, { s, x, y });
    apply();
  };

  addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent =
      "nextjs-portal{display:none!important}html{overflow-x:hidden;scrollbar-width:none}html::-webkit-scrollbar{display:none}#rec-cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;will-change:transform}" +
      (staticHeader ? ".site>header{position:relative!important}" : "");
    document.head.append(style);
    if (!showCursor) return;
    const cursor = document.createElement("div");
    cursor.id = "rec-cursor";
    cursor.innerHTML = ARROW;
    cursor.style.transform = "translate(-100px,-100px)";
    // On <html>, outside the scaled <body>, so the camera never moves the cursor.
    document.documentElement.append(cursor);
    let hand = false;
    addEventListener(
      "mousemove",
      (e) => {
        const overLink = !!e.target.closest?.("a,button,summary");
        if (overLink !== hand) cursor.innerHTML = (hand = overLink) ? HAND : ARROW;
        cursor.style.transform = `translate(${e.clientX - (hand ? 6 : 4)}px,${e.clientY - 2}px)`;
      },
      true,
    );
  });
}

// cursor: draw the visible pointer; staticHeader: let the site header scroll away instead of sticking. Both affect only this capture context.
export async function openStage(browser, { viewport, deviceScaleFactor = 1, cursor = true, staticHeader = false }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor, reducedMotion: "no-preference", timezoneId: "Asia/Manila", locale: "en-PH" });
  await context.addInitScript(recordingOverlay, { cursor, staticHeader });
  const page = await context.newPage();
  return { context, page };
}

// Loads and scrolls the page once so the dev server's compile and image caches are warm before recording.
export async function warmUp(page, url) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
      window.scrollTo({ top: y, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 120));
    }
  });
  await page.waitForLoadState("networkidle");
  await page.goto("about:blank");
}

export async function startCapture(context, page, { output, width, height, quality = 92 }) {
  const ffmpeg = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-vf", `scale=${width}:${height}:flags=lanczos`, "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-r", String(FPS), "-movflags", "+faststart", output], { stdio: ["pipe", "inherit", "inherit"] });
  const closed = new Promise((resolve, reject) => ffmpeg.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`)))));

  // Frames arrive only on repaint; repeating the last one keeps a constant 30 fps timeline.
  let t0 = null;
  let written = 0;
  let lastFrame = null;
  let recording = true;
  // One flag per output frame: true when it is a newly rendered frame, false when the previous one was repeated.
  const fresh = [];
  let lastIsNew = false;
  // Frames are placed by their render timestamp (epoch seconds), since they can reach Node late and in bursts.
  const now = () => (t0 === null ? 0 : Date.now() / 1000 - t0);
  const fill = (untilSec) => {
    const target = Math.floor(untilSec * FPS);
    for (; written < target && lastFrame; written++) {
      ffmpeg.stdin.write(lastFrame);
      fresh.push(lastIsNew);
      lastIsNew = false;
    }
  };

  const cdp = await context.newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    if (!recording) return;
    if (t0 === null) t0 = metadata.timestamp;
    fill(metadata.timestamp - t0);
    lastFrame = Buffer.from(data, "base64");
    lastIsNew = true;
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality, maxWidth: width, maxHeight: height, everyNthFrame: 1 });

  const scenes = [];
  return {
    scene(name) {
      scenes.push({ name, start: now() });
      console.log(`${String(scenes.length).padStart(2, "0")} ${name}`);
    },
    async stop() {
      recording = false;
      await cdp.send("Page.stopScreencast");
      fill(now());
      const total = written / FPS;
      ffmpeg.stdin.end();
      await closed;
      return scenes.map((s, i) => ({ ...s, end: scenes[i + 1]?.start ?? total }));
    },
    // Per-frame fresh/repeated flags for the frames written so far, for stutter checks.
    freshFrames: () => fresh,
    // Seconds since the first captured frame, on the same clock as scene markers.
    elapsed: now,
  };
}

export function director(page, viewport, { scrollSpeed = 420, headerOffset = 96 } = {}) {
  let mouse = { x: viewport.width * 0.78, y: viewport.height * 0.83 };
  const wait = (ms) => page.waitForTimeout(ms);

  // Eased and clock-timed, since each mouse step is a round trip to the browser.
  async function moveTo(x, y, ms = 900) {
    const from = { ...mouse };
    const start = Date.now();
    for (let p = 0; p < 1; ) {
      p = Math.min(1, (Date.now() - start) / ms);
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      await page.mouse.move(from.x + (x - from.x) * eased, from.y + (y - from.y) * eased);
    }
    mouse = { x, y };
  }
  async function hover(locator, ms = 900, linger = 900) {
    const box = await locator.boundingBox();
    if (!box || box.y < 0 || box.y + box.height > viewport.height) return;
    await moveTo(box.x + box.width / 2, box.y + box.height / 2, ms);
    await wait(linger);
  }
  async function click() {
    await page.mouse.down();
    await page.mouse.up();
  }
  // Eased scroll at a consistent speed; instant steps bypass the site's CSS smooth scrolling.
  async function scrollToY(top, { speed = scrollSpeed, minMs = 600 } = {}) {
    const { from, max } = await page.evaluate(() => ({ from: scrollY, max: document.documentElement.scrollHeight - innerHeight }));
    const to = Math.min(Math.max(0, top), max);
    const ms = Math.max(minMs, (Math.abs(to - from) / speed) * 1000);
    await page.evaluate(
      ({ from, to, ms }) =>
        new Promise((done) => {
          const start = performance.now();
          const step = (t) => {
            const p = Math.min(1, (t - start) / ms);
            const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
            window.scrollTo({ top: from + (to - from) * eased, behavior: "instant" });
            p < 1 ? requestAnimationFrame(step) : done();
          };
          requestAnimationFrame(step);
        }),
      { from, to, ms },
    );
    await page.mouse.move(mouse.x, mouse.y);
  }
  const jumpToY = (top) => page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), top);
  const topOf = (selector, extra = 0) => page.locator(selector).first().evaluate((el, off) => el.getBoundingClientRect().top + scrollY - off, headerOffset - extra);
  // Animates the in-page camera: scale around a viewport point (x, y).
  const camera = (scale, x = viewport.width / 2, y = viewport.height / 2, ms = 2000) => page.evaluate(([s, x, y, ms]) => window.__camera(s, x, y, ms), [scale, x, y, ms]);
  // Viewport centre of an element, for aiming the camera.
  const centreOf = async (locator) => {
    const box = await locator.boundingBox();
    return box ? [box.x + box.width / 2, box.y + box.height / 2] : [viewport.width / 2, viewport.height / 2];
  };

  return { wait, moveTo, hover, click, scrollToY, jumpToY, topOf, camera, centreOf, park: () => moveTo(viewport.width * 0.78, viewport.height * 0.86, 800) };
}

export const section = (titleId) => `section[aria-labelledby="${titleId}"]`;
