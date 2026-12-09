import { expect, test, type Page } from "@playwright/test";

// Demo accounts created by prisma/seed.ts. These checks only read and filter; nothing is marked read or archived.
const PASSWORD = "password123";
const SHOTS = process.env.E2E_SCREENSHOTS;

async function signIn(page: Page, email: string) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard");
}

test("owner opens Settings › Notifications and sees the full centre with preferences", async ({ page }) => {
  await signIn(page, "admin@gmail.com");
  await page.goto("/settings/team");
  const sections = page.getByRole("navigation", { name: "Settings sections" });
  await sections.getByRole("link", { name: /Notifications/ }).click();
  await expect(page).toHaveURL(/\/settings\/notifications$/);
  await expect(sections.getByRole("link", { name: /Notifications/ })).toHaveAttribute("aria-current", "page");

  const centre = page.getByRole("region", { name: "Notification centre" });
  await expect(centre.getByRole("listitem").first().or(centre.getByText(/No notifications here yet/))).toBeVisible();
  await centre.getByRole("button", { name: "Unread" }).click();
  await centre.getByRole("button", { name: "Security" }).click();
  await expect(centre.getByRole("button", { name: "Security" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("switch").first()).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/settings-notifications.png`, fullPage: true });
});

test("the old address and the bell both lead to Settings › Notifications", async ({ page }) => {
  await signIn(page, "frontdesk@ismile.test");
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/settings\/notifications$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("My account");
  await expect(page.getByRole("region", { name: "Notification centre" })).toBeVisible();

  await page.goto("/dashboard");
  await page.getByRole("banner").getByRole("button", { name: /^Notifications/ }).click();
  await page.getByRole("link", { name: "Open notification centre" }).click();
  await expect(page).toHaveURL(/\/settings\/notifications$/);
});
