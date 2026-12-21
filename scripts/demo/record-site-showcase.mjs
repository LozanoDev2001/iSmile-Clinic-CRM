// Records a 1920x1080, 30 fps H.264 walkthrough of the public home page, plus one clip per scene.
// Usage: node scripts/demo/record-site-showcase.mjs [baseUrl]   (needs ffmpeg on PATH)
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { director, openStage, section, startCapture, warmUp } from "./lib/screencast.mjs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT_DIR = path.resolve("website_documentation/screencast");
const SCENES_DIR = path.join(OUT_DIR, "scenes");
const OUTPUT = path.join(OUT_DIR, "Full_Website_Landing_Page_Showcase.mp4");
const VIEWPORT = { width: 1920, height: 1080 };

mkdirSync(OUT_DIR, { recursive: true });
rmSync(SCENES_DIR, { recursive: true, force: true });
mkdirSync(SCENES_DIR, { recursive: true });

const browser = await chromium.launch();
const { context, page } = await openStage(browser, { viewport: VIEWPORT });
await warmUp(page, BASE);
const { wait, moveTo, hover, click, scrollToY, topOf, park } = director(page, VIEWPORT);
const capture = await startCapture(context, page, { output: OUTPUT, ...VIEWPORT });
const sectionBottom = (id) => page.locator(section(id)).evaluate((el) => el.getBoundingClientRect().bottom + scrollY - 96);

await page.goto(BASE, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);

capture.scene("Hero");
await park();
await wait(4500);
await moveTo(1180, 560, 1600);
await wait(1200);
await hover(page.getByRole("link", { name: "Book an appointment" }), 1300, 1200);
await hover(page.getByRole("link", { name: "Explore our services" }), 800, 1300);
await moveTo(1500, 700, 1200);
await wait(800);

capture.scene("Navigation");
const header = page.locator("header").first();
await hover(header.locator("a").first(), 1300, 1000);
for (const link of await page.getByRole("navigation", { name: "Main" }).getByRole("link").all()) await hover(link, 550, 650);
await hover(header.getByRole("link", { name: "Book a visit" }), 700, 1200);
await moveTo(1400, 760, 1000);
await scrollToY(700);
await wait(1500);

capture.scene("The practice");
await scrollToY(await topOf(section("practice-title")));
await wait(3200);
await moveTo(1250, 620, 1200);
await scrollToY((await topOf(section("practice-title"))) + 520);
await wait(2600);
await scrollToY((await topOf(section("practice-title"))) + 1050);
await wait(2600);

capture.scene("Services");
await scrollToY(await topOf(section("services-title")));
await wait(2500);
for (const card of await page.locator(`${section("services-title")} li`).all()) {
  const box = await card.boundingBox();
  if (box && box.y + box.height > VIEWPORT.height - 40) await scrollToY((await page.evaluate(() => scrollY)) + box.y + box.height - VIEWPORT.height + 120);
  await hover(card, 500, 550);
}
await moveTo(1600, 950, 800);
await wait(800);

capture.scene("Visual showcase");
await scrollToY((await sectionBottom("services-title")) - 300);
await wait(2000);
await scrollToY((await sectionBottom("services-title")) + 60);
await wait(3000);

capture.scene("Our approach");
await scrollToY(await topOf(section("approach-title")));
await wait(2800);
await hover(page.getByRole("link", { name: "Book a consultation" }), 1000, 1200);
await moveTo(1400, 800, 900);
const approachHeight = await page.locator(section("approach-title")).evaluate((el) => el.offsetHeight);
await scrollToY((await topOf(section("approach-title"))) + Math.max(0, approachHeight - VIEWPORT.height + 60));
await wait(2500);

capture.scene("Our doctors");
await scrollToY(await topOf(section("dentists-title")));
await wait(2000);
await moveTo(1500, 980, 800);
await wait(9000);
await hover(page.locator(section("dentists-title")).getByRole("link", { name: "Meet the team" }), 1000, 1200);

capture.scene("Patient journey");
await scrollToY(await topOf(section("journey-title")));
await wait(2000);
for (const step of await page.locator(`${section("journey-title")} li`).all()) await hover(step, 600, 700);
await moveTo(1500, 950, 800);
await wait(1000);

capture.scene("Testimonials");
await scrollToY(await topOf(section("voices-title")));
await wait(9000);
const dots = page.locator(section("voices-title")).getByRole("button", { name: /Show testimonial/ });
if ((await dots.count()) > 1) {
  await hover(dots.nth(1), 1000, 300);
  await click();
  await wait(3500);
}
await moveTo(1500, 950, 800);

capture.scene("Clinic gallery");
await scrollToY(await topOf(section("gallery-title")));
await wait(2200);
await hover(page.locator(section("gallery-title")).getByRole("link"), 1000, 1500);

capture.scene("Questions");
await scrollToY(await topOf(section("faq-title")));
await wait(2200);
const faqs = page.locator(`${section("faq-title")} summary`);
for (let i = 0; i < Math.min(2, await faqs.count()); i++) {
  await hover(faqs.nth(i), 900, 300);
  await click();
  await wait(2600);
  await click();
  await wait(900);
}
await moveTo(1500, 980, 800);

capture.scene("Call to action");
await scrollToY(await topOf(section("closing-title")));
await wait(2500);
for (const link of await page.locator(section("closing-title")).locator("a").all()) await hover(link, 900, 1100);

capture.scene("Footer");
await scrollToY(Number.MAX_SAFE_INTEGER);
await wait(2000);
for (const link of (await page.locator("footer a").all()).filter((_, i) => i % 3 === 0)) await hover(link, 450, 450);
await moveTo(1500, 560, 900);
await wait(3200);

const scenes = await capture.stop();
await browser.close();

scenes.forEach((s, i) => {
  const file = path.join(SCENES_DIR, `Scene_${String(i + 1).padStart(2, "0")}_${s.name.replace(/\W+/g, "_")}.mp4`);
  spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", s.start.toFixed(3), "-to", s.end.toFixed(3), "-i", OUTPUT, "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-an", file], { stdio: "inherit" });
});
console.log(`Saved ${OUTPUT} (${scenes.at(-1).end.toFixed(1)}s) and ${scenes.length} scene clips`);
