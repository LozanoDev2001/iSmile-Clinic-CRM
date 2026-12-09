import { expect, test, type Locator, type Page } from "@playwright/test";

// Demo dentist created by prisma/seed.ts.
const DENTIST = { email: "dentist@ismile.test", password: "password123" };

async function signInAsDentist(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(DENTIST.email);
  await page.getByLabel("Password", { exact: true }).fill(DENTIST.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard");
}

/** A widget shows either its rows or its empty message, never a blank card. */
async function expectRowsOrEmpty(widget: Locator, emptyText: string) {
  await expect(widget.getByRole("listitem").first().or(widget.getByText(emptyText))).toBeVisible();
}

test.describe("dentist dashboard", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signInAsDentist(page);
  });

  test("renders every widget with data or an empty state", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/^Good (morning|afternoon|evening), Dr\. /);

    await expectRowsOrEmpty(page.getByRole("region", { name: "New bookings for you" }), "No new bookings in the last two days.");
    await expect(page.getByRole("region", { name: "Your production" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Appointments" })).toBeVisible();

    const chair = page.getByRole("region", { name: "In the chair now" });
    await expect(chair.getByRole("link", { name: "Open visit" }).or(chair.getByText(/Up next|Next appointment|Your chair is free/)).first()).toBeVisible();

    const schedule = page.getByRole("region", { name: "Schedule" });
    await expect(schedule.getByRole("list", { name: "Status colours" })).toContainText("In chair");
    await expect(schedule.getByText("Day summary")).toBeVisible();
    await expect(page.getByText(/couldn.t load/)).toHaveCount(0);
  });

  test("switches the schedule to week and month and back to today", async ({ page }) => {
    const schedule = page.getByRole("region", { name: "Schedule" });
    await schedule.getByRole("link", { name: "week", exact: true }).click();
    await expect(page.getByRole("region", { name: "Week schedule" })).toBeVisible();
    await schedule.getByRole("link", { name: "month", exact: true }).click();
    await expect(page.getByRole("region", { name: "Month schedule" })).toBeVisible();
    await schedule.getByRole("link", { name: "day", exact: true }).click();
    await expect(page).toHaveURL(/sview=day/);
    await schedule.getByRole("link", { name: "Next", exact: true }).click();
    await expect(schedule.getByText("Day summary")).toBeVisible();
    await schedule.getByRole("link", { name: "Today", exact: true }).click();
    await expect(schedule.getByText("Day summary")).toBeVisible();
  });

  test("opens each report as a printable sheet", async ({ page }) => {
    const reports = page.getByRole("region", { name: "Your reports" });
    const titles = ["Day sheet", "Weekly schedule", "Production and fee statement", "Procedures log", "Follow-up and recall list"];
    for (const title of titles) {
      await reports.getByRole("link", { name: new RegExp(`^${title}`) }).click();
      await page.waitForURL("**/dashboard/reports/**", { timeout: 30_000 });
      await expect(page.getByRole("article", { name: title })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();
      await page.getByRole("link", { name: "Back to dashboard" }).click();
      await page.waitForURL("**/dashboard");
    }
  });
});
