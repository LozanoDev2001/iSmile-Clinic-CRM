import { expect, test, type Page } from "@playwright/test";

// Demo accounts created by prisma/seed.ts. These checks only read and navigate; nothing is saved.
const PASSWORD = "password123";
const SHOTS = process.env.E2E_SCREENSHOTS;

async function signIn(page: Page, email: string) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard");
  await page.goto("/profile");
}

test("owner sees details, password and sessions, and access, and is warned before losing edits", async ({ page }) => {
  await signIn(page, "admin@gmail.com");
  const profile = page.getByRole("region", { name: "My profile" });
  await expect(page.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: /My profile/ })).toHaveAttribute("aria-current", "page");
  await expect(profile.getByRole("button", { name: "Change your profile photo" })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/profile-details.png`, fullPage: true });

  await profile.getByLabel("Full name").fill("Admin Temporary");
  await expect(profile.getByText("Unsaved changes")).toBeVisible();
  await profile.getByRole("link", { name: "My access" }).click();
  const dialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
  await dialog.getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(/tab=access/);
  await expect(profile.getByRole("region", { name: "Dashboards" })).toBeVisible();

  await profile.getByRole("link", { name: "Password & sessions" }).click();
  await expect(profile.getByLabel("Current password")).toBeVisible();
  await expect(profile.getByRole("button", { name: "Sign out everywhere" })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/profile-security.png`, fullPage: true });
});

for (const { role, email } of [
  { role: "front desk", email: "frontdesk@ismile.test" },
  { role: "accounts", email: "accounts@ismile.test" },
  { role: "dentist", email: "dentist@ismile.test" },
]) {
  test(`${role} staff reach My profile from the sidebar and see only sections they can open`, async ({ page }) => {
    await signIn(page, email);
    await page.goto("/dashboard");
    await page.getByRole("complementary").getByRole("link", { name: "My profile" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("My account");
    await expect(page.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: /Notifications/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "My profile" }).getByRole("link", { name: "My access" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Team & roles/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Clinic profile Name/ })).toHaveCount(0);
  });
}

test("owners keep Settings in the sidebar instead of a separate My profile entry", async ({ page }) => {
  await signIn(page, "admin@gmail.com");
  const sidebar = page.getByRole("complementary");
  await expect(sidebar.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "My profile" })).toHaveCount(0);
});

test("a dentist can see their own clinical profile and hours without team access", async ({ page }) => {
  await signIn(page, "dentist@ismile.test");
  const profile = page.getByRole("region", { name: "My profile" });
  await profile.getByRole("link", { name: "Clinical profile" }).click();
  await expect(profile.getByText("Takes appointments")).toBeVisible();
  await expect(profile.getByText("You can see this clinical profile but not change it.")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/profile-clinical.png`, fullPage: true });

  await profile.getByRole("link", { name: "Working hours" }).click();
  await expect(profile.getByRole("heading", { name: "Working hours" }).or(profile.getByText(/Set up your clinical profile first/))).toBeVisible();
});
