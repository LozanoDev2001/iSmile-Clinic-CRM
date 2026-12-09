// Captures the marketing screenshots from a running demo instance at 3840x2160 (1920x1080 CSS pixels, 2x scale).
// Usage: node scripts/demo/capture-marketing-screenshots.mjs [baseUrl] [outDir]
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://localhost:3100";
const OUT = path.resolve(process.argv[3] ?? "Image for Posting");
const VIEWPORT = { width: 1920, height: 1080 };
const SETTLE_MS = 2500;
const ACCOUNT = { email: "admin@gmail.com", password: process.env.DEMO_PASSWORD ?? "password123" };

const clinicDate = (offsetDays) => new Date(Date.now() + 8 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
const TOMORROW = clinicDate(1);

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, timezoneId: "Asia/Manila", locale: "en-PH", reducedMotion: "no-preference" });
const page = await context.newPage();

async function settle() {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(SETTLE_MS);
  await page.mouse.move(VIEWPORT.width - 1, VIEWPORT.height - 1);
}

async function open(route) {
  await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  await settle();
}

/** Viewport shot, plus a full-page one when the page is taller than the screen. */
async function shoot(name) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (height > VIEWPORT.height + 8) await page.screenshot({ path: path.join(OUT, `${name}-FullPage.png`), fullPage: true });
  console.log(`${name}.png${height > VIEWPORT.height + 8 ? ` (+ full page, ${height}px tall)` : ""}`);
}

async function openConversation(route, name) {
  await open(route);
  await page.getByText(name, { exact: true }).first().click();
  await page.waitForURL(/[?&]c=/);
  await settle();
}

await page.goto(`${BASE}/login`);
await page.getByLabel("Email").fill(ACCOUNT.email);
await page.getByLabel("Password", { exact: true }).fill(ACCOUNT.password);
await page.getByRole("button", { name: "Sign in", exact: true }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"));

await open("/dashboard?kpi=90");
await shoot("01-Dashboard");

await open("/leads");
await shoot("02-Leads-Pipeline");

await open("/leads?tab=won&month=all");
await shoot("03-Leads-List");

await openConversation("/messaging?status=all", "Andrea Mendoza");
await shoot("04-Messages-Omnichannel-Inbox");

await openConversation("/crwdforce", "Andrea Mendoza");
await shoot("05-AI-Automation-Facebook");

await openConversation("/crwdforce", "Samantha Reyes");
await shoot("06-AI-Automation-Instagram");

await openConversation("/crwdforce", "Gabriel Villanueva");
await shoot("07-AI-Automation-WhatsApp");

// The CRM has no website live chat; the same whitening enquiry is shown on Viber, a channel it does support.
await openConversation("/crwdforce", "Maria Sofia Santos");
await shoot("08-AI-Automation-Viber");

await open("/calendar?view=month");
await shoot("09-Booking-Monthly-Calendar");

await open("/calendar?view=week");
await shoot("10-Booking-Weekly-Calendar");

await open(`/calendar?date=${TOMORROW}`);
await shoot("11-Booking-Daily-Schedule");

await page.getByText("Patricia Garcia", { exact: true }).first().click();
await page.waitForURL(/[?&]appt=/);
await settle();
await shoot("12-Booking-Appointment-Details");

await open(`/calendar?date=${TOMORROW}&form=new`);
await shoot("13-Booking-New-Appointment");

await browser.close();
