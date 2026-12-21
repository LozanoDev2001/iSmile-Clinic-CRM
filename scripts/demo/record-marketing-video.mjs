// Records and edits the cinematic marketing videos of the public home page: 16:9 (desktop layout) and 9:16 (phone layout).
// Usage: node scripts/demo/record-marketing-video.mjs [baseUrl] [wide|vertical|both]   (needs ffmpeg on PATH)
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { composeMusic } from "./lib/compose-music.mjs";
import { director, openStage, section, startCapture, warmUp } from "./lib/screencast.mjs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const WHICH = process.argv[3] ?? "both";
const OUT_DIR = path.resolve("website_documentation/marketing_video");
const TAKES_DIR = path.join(OUT_DIR, "takes");
const LOGO = path.resolve("frontend/public/brand/ismile-logo.png");
const CANVAS = "0xfafafd";
const XFADE = 0.9;
const END_CARD_SEC = 3.5;
const TRANSITIONS = ["fade", "smoothup", "fade", "smoothleft", "fade", "smoothup", "fade", "smoothleft"];

mkdirSync(TAKES_DIR, { recursive: true });

const centreOf = async (locator) => {
  const box = await locator.boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
};

async function wideTake(page, d, scene) {
  const { wait, moveTo, hover, click, scrollToY, jumpToY, topOf, camera, park } = d;
  const reset = () => camera(1, 960, 540, 0);

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  const [hx, hy] = await centreOf(page.locator("#hero-title"));
  await camera(1.45, hx, hy, 0);
  await park();
  scene("Opening");
  await wait(2400);
  await camera(1, hx, hy, 3000);
  const [ix, iy] = await centreOf(page.locator("section[aria-labelledby='hero-title'] img").first());
  camera(1.06, ix, iy, 4000);
  await hover(page.getByRole("link", { name: "Book an appointment" }), 1000, 900);
  await hover(page.getByRole("link", { name: "Explore our services" }), 700, 1000);

  // Framed over the practice section's whitespace, so zooming into the sticky header crops nothing awkward.
  await reset();
  await jumpToY((await topOf(section("practice-title"))) + 40);
  const header = page.locator("header").first();
  const logo = header.locator("a").first();
  const book = header.getByRole("link", { name: "Book a visit" });
  const navLinks = await page.getByRole("navigation", { name: "Main" }).getByRole("link").all();
  const [lx] = await centreOf(logo);
  const [nx] = await centreOf(navLinks[Math.floor(navLinks.length / 2)]);
  const [bx] = await centreOf(book);
  await camera(1.6, lx, 0, 0);
  await moveTo(700, 600, 300);
  scene("Brand");
  await hover(logo, 700, 600);
  await camera(1.6, nx, 0, 2000);
  for (const link of navLinks.slice(1, 4)) await hover(link, 350, 300);
  await camera(1.6, bx, 0, 1500);
  await hover(book, 600, 700);
  await camera(1, bx, 0, 1300);

  await reset();
  await jumpToY(await topOf(section("services-title")));
  await camera(1.1, 960, 420, 0);
  await park();
  scene("Offerings");
  await wait(1200);
  camera(1, 960, 420, 2400);
  const cards = page.locator(`${section("services-title")} li`);
  for (let i = 0; i < Math.min(4, await cards.count()); i++) await hover(cards.nth(i), 400, 350);
  await scrollToY((await topOf(section("services-title"))) + 420, { speed: 300 });
  await hover(cards.last(), 700, 1000);

  await reset();
  const teamPhoto = page.locator(`${section("practice-title")} img`).nth(1);
  await jumpToY((await teamPhoto.evaluate((el) => el.getBoundingClientRect().top + scrollY)) - 900);
  await park();
  scene("Design — photography");
  camera(1.08, 960, 600, 5500);
  await scrollToY((await teamPhoto.evaluate((el) => el.getBoundingClientRect().top + scrollY)) - 180, { speed: 170 });
  await wait(1200);

  await reset();
  const servicesBottom = await page.locator(section("services-title")).evaluate((el) => el.getBoundingClientRect().bottom + scrollY);
  await jumpToY(servicesBottom - 650);
  scene("Design — full bleed");
  camera(1.1, 960, 540, 5000);
  await scrollToY(servicesBottom - 40, { speed: 150 });
  await wait(800);

  await reset();
  await jumpToY(await topOf(section("approach-title")));
  await park();
  scene("Experience — approach");
  await wait(1000);
  await hover(page.getByRole("link", { name: "Book a consultation" }), 800, 700);
  await moveTo(1450, 820, 500);
  const approachHeight = await page.locator(section("approach-title")).evaluate((el) => el.offsetHeight);
  await scrollToY((await topOf(section("approach-title"))) + approachHeight - 1000, { speed: 260 });
  await wait(500);

  await reset();
  await jumpToY(await topOf(section("faq-title")));
  await park();
  scene("Experience — questions");
  await wait(800);
  const faqs = page.locator(`${section("faq-title")} summary`);
  await hover(faqs.nth(0), 700, 200);
  await click();
  await wait(2000);
  await hover(faqs.nth(1), 600, 200);
  await click();
  await wait(1800);
  await click();
  await wait(500);
  await faqs.nth(0).evaluate((el) => el.parentElement.removeAttribute("open"));

  await reset();
  await jumpToY(await topOf(section("dentists-title")));
  await park();
  scene("Trust — doctors");
  await camera(1.06, 960, 560, 6200);

  await reset();
  await jumpToY(await topOf(section("voices-title")));
  await park();
  scene("Trust — testimonials");
  await wait(800);
  const [, ty] = await centreOf(page.locator(`${section("voices-title")} figure`).first());
  camera(1.1, 960, ty, 3500);
  await wait(3200);
  await camera(1, 960, ty, 800);
  const dots = page.locator(section("voices-title")).getByRole("button", { name: /Show testimonial/ });
  if ((await dots.count()) > 2) {
    await hover(dots.nth(2), 700, 200);
    await click();
    await wait(2200);
  }

  await reset();
  await jumpToY(await topOf(section("journey-title")));
  await park();
  const steps = page.locator(`${section("journey-title")} li`);
  const [fx, fy] = await centreOf(steps.first());
  const [ex] = await centreOf(steps.last());
  await camera(1.3, fx, fy, 0);
  scene("Complete — journey");
  await wait(600);
  await camera(1.3, ex, fy, 4200);
  await camera(1, ex, fy, 1000);

  await reset();
  await jumpToY(await topOf(section("gallery-title")));
  await park();
  scene("Complete — the clinic");
  camera(1.08, 700, 500, 3200);
  await hover(page.locator(section("gallery-title")).getByRole("link"), 1000, 1300);

  await reset();
  await jumpToY(await topOf(section("closing-title")));
  await park();
  const [cx, cy] = await centreOf(page.locator("#closing-title"));
  await camera(1.25, cx, cy, 0);
  scene("Final impression");
  await wait(600);
  await camera(1, cx, cy, 2400);
  for (const link of (await page.locator(section("closing-title")).locator("a").all()).slice(0, 2)) await hover(link, 700, 700);
  await moveTo(1500, 980, 400);
  await scrollToY(Number.MAX_SAFE_INTEGER, { speed: 380 });
  await hover(page.locator("footer a").first(), 800, 500);
  await moveTo(1700, 1000, 700);
  await wait(2500);
}

async function verticalTake(page, d, scene) {
  const { wait, moveTo, hover, click, scrollToY, jumpToY, topOf, camera, park } = d;
  const reset = () => camera(1, 270, 480, 0);

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  // The phone headline spans the full width, so the push-in aims at the photo below it instead of cropping words.
  await park();
  scene("Opening");
  await wait(2600);
  const [ix, iy] = await centreOf(page.locator("section[aria-labelledby='hero-title'] img").first());
  camera(1.08, ix, iy, 4200);
  await hover(page.getByRole("link", { name: "Book an appointment" }), 1000, 1200);
  await wait(1200);

  await reset();
  await jumpToY(0);
  await park();
  scene("Menu");
  await wait(500);
  await hover(page.getByRole("button", { name: "Menu" }), 800, 300);
  await click();
  await wait(2600);
  await hover(page.getByRole("button", { name: "Close" }), 700, 300);
  await click();
  await wait(900);

  await reset();
  await jumpToY(await topOf(section("services-title")));
  await park();
  scene("Offerings");
  await wait(1200);
  const cards = page.locator(`${section("services-title")} li`);
  await hover(cards.nth(1), 700, 500);
  await scrollToY((await topOf(section("services-title"))) + 700, { speed: 170 });
  await wait(900);

  await reset();
  const servicesBottom = await page.locator(section("services-title")).evaluate((el) => el.getBoundingClientRect().bottom + scrollY);
  await jumpToY(servicesBottom - 520);
  scene("Design");
  camera(1.12, 270, 560, 5200);
  await scrollToY(servicesBottom - 140, { speed: 110 });
  await wait(1200);

  await reset();
  await jumpToY(await topOf(section("dentists-title")));
  await park();
  scene("Doctors");
  await camera(1.06, 270, 560, 5500);

  await reset();
  await jumpToY((await topOf(section("voices-title"))) + 120);
  await park();
  scene("Testimonials");
  await camera(1.05, 270, 600, 6500);

  await reset();
  await jumpToY(await topOf(section("closing-title")));
  await park();
  const [cx, cy] = await centreOf(page.locator("#closing-title"));
  await camera(1.2, cx, cy, 0);
  scene("Final impression");
  await wait(700);
  await camera(1, cx, cy, 2600);
  await hover(page.locator(section("closing-title")).locator("a").first(), 800, 900);
  await moveTo(420, 880, 500);
  await scrollToY(Number.MAX_SAFE_INTEGER, { speed: 520 });
  await wait(2400);
}

function edit(scenes, raw, output, { width, height, logoWidth }) {
  const durations = scenes.map((s) => s.end - s.start);
  const total = durations.reduce((a, b) => a + b, 0) + END_CARD_SEC - XFADE * scenes.length;
  const music = path.join(TAKES_DIR, `${path.parse(output).name}_music.wav`);
  composeMusic(total, music);

  const inputs = scenes.flatMap((s, i) => ["-ss", s.start.toFixed(3), "-t", durations[i].toFixed(3), "-i", raw]);
  inputs.push("-f", "lavfi", "-t", String(END_CARD_SEC), "-i", `color=c=${CANVAS}:s=${width}x${height}:r=30`, "-loop", "1", "-t", String(END_CARD_SEC), "-i", LOGO, "-i", music);
  const n = scenes.length;
  const filters = scenes.map((_, i) => `[${i}:v]fps=30,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[c${i}]`);
  filters.push(`[${n + 1}:v]scale=${logoWidth}:-1:flags=lanczos,format=rgba,fade=in:st=0.5:d=1.1:alpha=1[logo]`, `[${n}:v][logo]overlay=(W-w)/2:(H-h)/2:shortest=1,fps=30,setsar=1,format=yuv420p[c${n}]`);

  let label = "c0";
  let length = durations[0];
  const clipDurations = [...durations.slice(1), END_CARD_SEC];
  clipDurations.forEach((dur, i) => {
    const transition = i === clipDurations.length - 1 ? "fade" : TRANSITIONS[i % TRANSITIONS.length];
    filters.push(`[${label}][c${i + 1}]xfade=transition=${transition}:duration=${XFADE}:offset=${(length - XFADE).toFixed(3)}[x${i}]`);
    label = `x${i}`;
    length += dur - XFADE;
  });
  filters.push(`[${label}]fade=in:st=0:d=1.2:color=${CANVAS}[v]`);
  filters.push(`[${n + 2}:a]atrim=0:${length.toFixed(3)},afade=in:d=1.5,afade=out:st=${(length - 3).toFixed(3)}:d=3,loudnorm=I=-16:TP=-1.5[a]`);

  const result = spawnSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filters.join(";"), "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-profile:v", "high", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", output],
    { stdio: "inherit" },
  );
  if (result.status !== 0) throw new Error(`ffmpeg edit failed for ${output}`);
  console.log(`Saved ${output} (${length.toFixed(1)}s)`);
}

async function produce(browser, { name, viewport, deviceScaleFactor, headerOffset, take, output, logoWidth }) {
  const { context, page } = await openStage(browser, { viewport, deviceScaleFactor });
  page.setDefaultTimeout(8000);
  await warmUp(page, BASE);
  const size = { width: viewport.width * deviceScaleFactor, height: viewport.height * deviceScaleFactor };
  const raw = path.join(TAKES_DIR, `${name}_raw.mp4`);
  const capture = await startCapture(context, page, { output: raw, ...size });
  await take(page, director(page, viewport, { headerOffset }), (s) => capture.scene(s));
  const scenes = await capture.stop();
  await context.close();
  console.log(scenes.map((s) => `${s.name}: ${(s.end - s.start).toFixed(1)}s`).join("\n"));
  edit(scenes, raw, path.join(OUT_DIR, output), { ...size, logoWidth });
}

const browser = await chromium.launch();
try {
  if (WHICH !== "vertical") await produce(browser, { name: "wide", viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, headerOffset: 96, take: wideTake, output: "Website_Cinematic_Showcase.mp4", logoWidth: 380 });
  if (WHICH !== "wide") await produce(browser, { name: "vertical", viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, headerOffset: 80, take: verticalTake, output: "Website_Vertical_Promo.mp4", logoWidth: 400 });
} finally {
  await browser.close();
}
