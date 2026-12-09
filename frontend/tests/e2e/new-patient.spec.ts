import { expect, test, type Page } from "@playwright/test";

// Demo owner from prisma/seed.ts. Fills the registration drawer but never saves, so no patient is created.
const SHOTS = process.env.E2E_SCREENSHOTS;

async function openDrawer(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@gmail.com");
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard");
  await page.goto("/patients");
  await page.getByRole("link", { name: "New patient" }).click();
  const drawer = page.getByRole("dialog", { name: "New patient" });
  await expect(drawer).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/patients(\/[\w-]+)?\?new=1$/);
  return drawer;
}

const section = (drawer: ReturnType<Page["getByRole"]>, title: string) => drawer.getByRole("button", { name: new RegExp(`^${title}`) });

test("New patient opens a right-hand accordion drawer that keeps entries and shows private summaries", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const drawer = await openDrawer(page);

  // Flush with the right edge, full height, with the page still visible to its left.
  // Polled, so the slide-in has finished before measuring.
  await expect.poll(async () => Math.round(((await drawer.boundingBox())?.x ?? 0) + ((await drawer.boundingBox())?.width ?? 0))).toBe(1440);
  const box = (await drawer.boundingBox())!;
  expect(Math.round(box.height)).toBe(900);
  expect(box.width).toBeLessThanOrEqual(800);

  // Basic information starts open, the rest closed.
  await expect(section(drawer, "Basic information")).toHaveAttribute("aria-expanded", "true");
  for (const title of ["Contact details", "Coverage & emergency contact", "Dental care team", "Medical & clinical information"]) {
    await expect(section(drawer, title)).toHaveAttribute("aria-expanded", "false");
  }

  await drawer.getByLabel("Full name").fill("Test Patient Zeta");
  await drawer.getByLabel("Date of birth").fill("1998-03-15");

  // Opening another section closes the first, and its summary shows name and age only.
  await section(drawer, "Contact details").click();
  await expect(section(drawer, "Basic information")).toHaveAttribute("aria-expanded", "false");
  await expect(section(drawer, "Basic information")).toContainText(/Test Patient Zeta · \d+ years old/);
  await drawer.getByLabel("Email").fill("zeta@example.test");
  await section(drawer, "Contact details").click();
  await expect(section(drawer, "Contact details")).toHaveAttribute("aria-expanded", "false");
  await expect(section(drawer, "Contact details")).toContainText("Email provided");
  await expect(section(drawer, "Contact details")).not.toContainText("zeta@example.test");

  // Entries survive collapsing.
  await section(drawer, "Basic information").click();
  await expect(drawer.getByLabel("Full name")).toHaveValue("Test Patient Zeta");

  // Medical details never appear in the collapsed header.
  await section(drawer, "Medical & clinical information").click();
  await expect(drawer.getByText("Medical information is visible only to authorised clinical staff.")).toBeVisible();
  await drawer.getByLabel("Allergies").fill("Synthetic allergen");
  await section(drawer, "Medical & clinical information").click();
  await expect(section(drawer, "Medical & clinical information")).toContainText("Medical information recorded");
  await expect(section(drawer, "Medical & clinical information")).not.toContainText("Synthetic allergen");

  // A per-service treating dentist, with the primary dentist list not narrowed by services.
  await section(drawer, "Dental care team").click();
  const primary = drawer.getByLabel("Primary Attending Dentist");
  const allDentists = await primary.locator("option").count();
  expect(allDentists).toBeGreaterThan(1);
  await drawer.getByRole("button", { name: "Add dental service" }).click();
  const picker = drawer.getByRole("dialog", { name: "Choose dental services" });
  await picker.getByRole("searchbox", { name: "Search all dental services" }).fill("Periapical");
  await picker.locator("button[data-treatment]").first().click();
  await picker.getByRole("button", { name: "Done" }).click();
  const rows = drawer.getByRole("list", { name: "Treating dentists" });
  await expect(rows.getByRole("listitem")).toHaveCount(1);
  await expect(rows.getByRole("combobox").or(rows.getByText("No eligible dentist is currently assigned to this service."))).toBeVisible();
  expect(await primary.locator("option").count()).toBe(allDentists);
  await expect(drawer.getByRole("list", { name: "Care team preview" })).toContainText("Still to assign");
  await expect(section(drawer, "Dental care team")).toContainText("1 service");

  // Nothing pushes the drawer sideways, and the actions stay on screen.
  const body = drawer.locator("form > div").first();
  expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(drawer.getByRole("button", { name: "Add patient" })).toBeInViewport();
  await expect(drawer.getByRole("status")).toHaveText("Unsaved changes");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/new-patient.png` });

  // A missing required field opens its section and puts the cursor there.
  await section(drawer, "Basic information").click();
  await drawer.getByLabel("Full name").fill("");
  await section(drawer, "Contact details").click();
  await drawer.getByRole("button", { name: "Add patient" }).click();
  await expect(section(drawer, "Basic information")).toHaveAttribute("aria-expanded", "true");
  await expect(section(drawer, "Basic information")).toContainText(/field to fix/);
  await expect(drawer.getByLabel("Full name")).toBeFocused();
  await expect(drawer.getByLabel("Email")).toHaveValue("zeta@example.test");

  // Closing asks first, and discarding leaves nothing behind for the next registration.
  await drawer.getByRole("button", { name: "Cancel" }).click();
  await expect(drawer.getByText("Discard unsaved patient information?")).toBeVisible();
  await drawer.getByRole("button", { name: "Discard changes" }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/patients(\/[\w-]+)?$/);
  await page.getByRole("link", { name: "New patient" }).click();
  const reopened = page.getByRole("dialog", { name: "New patient" });
  await expect(reopened).toBeVisible({ timeout: 20_000 });
  await expect(reopened.getByLabel("Full name")).toHaveValue("");
});

test("New patient fills a phone screen without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const drawer = await openDrawer(page);
  const box = (await drawer.boundingBox())!;
  expect(Math.round(box.width)).toBe(390);
  const body = drawer.locator("form > div").first();
  expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(drawer.getByRole("button", { name: "Add patient" })).toBeInViewport();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/new-patient-mobile.png` });
});
