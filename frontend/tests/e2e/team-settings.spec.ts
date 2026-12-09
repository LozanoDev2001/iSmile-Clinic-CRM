import { expect, test, type Page } from "@playwright/test";

// Demo owner and staff created by prisma/seed.ts. These checks only read and navigate; nothing is saved.
const OWNER = { email: "admin@gmail.com", password: "password123" };
const SHOTS = process.env.E2E_SCREENSHOTS;

async function signInAsOwner(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password", { exact: true }).fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard");
}

test.describe("Settings › Team & roles", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signInAsOwner(page);
    await page.goto("/settings/team");
  });

  test("shows the admin tabs, account totals and a split employee workspace", async ({ page }) => {
    const admin = page.getByRole("navigation", { name: "Team administration" });
    for (const name of ["Employees", "Clinical specialties", "Security policies", "Access logs"]) await expect(admin.getByRole("link", { name })).toBeVisible();
    await expect(page.getByText("Total accounts")).toBeVisible();

    const directory = page.getByRole("region", { name: "Employees" });
    await expect(directory.getByRole("link").first()).toBeVisible();
    const detail = page.getByRole("region", { name: "Selected employee" });
    await expect(detail.getByRole("navigation")).toContainText("Access permissions");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/team-overview.png`, fullPage: true });
  });

  test("searches and filters the directory on the server", async ({ page }) => {
    const directory = page.getByRole("region", { name: "Employees" });
    await directory.getByRole("searchbox", { name: "Search employees" }).fill("dentist");
    await expect(directory.getByRole("link", { name: /Ana Reyes/ })).toBeVisible();
    await expect(directory.getByRole("link", { name: /Rose Garcia/ })).toHaveCount(0);

    await directory.getByRole("searchbox", { name: "Search employees" }).fill("");
    await directory.getByRole("radio", { name: "Deactivated" }).click();
    await expect(directory.getByRole("link", { name: /Paolo Cruz/ })).toBeVisible();
    await expect(directory.getByRole("link", { name: /Joy Ramirez/ })).toHaveCount(0);
  });

  test("keeps the employee and tab in the URL and loads one tab at a time", async ({ page }) => {
    await page.getByRole("region", { name: "Employees" }).getByRole("link", { name: /Ana Reyes/ }).click();
    const detail = page.getByRole("region", { name: "Selected employee" });
    await expect(detail.getByRole("heading", { level: 2 })).toHaveText(/Ana Reyes/);

    await detail.getByRole("link", { name: "Access permissions" }).click();
    await expect(page).toHaveURL(/tab=permissions/);
    await expect(detail.getByRole("button", { name: /Dashboards/ })).toHaveAttribute("aria-expanded", "true");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/team-permissions.png`, fullPage: true });

    await detail.getByRole("link", { name: "Clinical profile" }).click();
    await expect(detail.getByText("Takes appointments")).toBeVisible();
    await expect(detail.getByRole("radiogroup", { name: /access/ })).toHaveCount(0);
    // Designation drives whether a recognised specialty can be chosen.
    const designation = detail.getByLabel("Professional designation");
    await designation.selectOption({ label: "General Dentist" });
    await expect(detail.getByLabel("Recognised specialty *")).toHaveCount(0);
    await designation.selectOption({ label: "Specialist Dentist" });
    await expect(detail.getByLabel("Recognised specialty *")).toBeVisible();

    // Services are chosen in the dedicated window; treatment areas follow from them.
    await detail.getByRole("button", { name: /Assign services|Manage services/ }).click();
    const picker = page.getByRole("dialog", { name: /Assign dental services/ });
    const search = picker.getByRole("searchbox", { name: "Search dental services" });
    await search.fill("Periapical");
    await picker.getByRole("checkbox", { name: /Periapical X-ray/ }).first().click();
    await expect(picker.getByText(/\d+ services? selected/)).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/team-clinical.png` });
    await picker.getByRole("button", { name: "Done" }).click();
    await expect(picker).toBeHidden();
    await expect(detail.getByRole("list", { name: "Treatment areas" })).toContainText("Diagnostics & Imaging");
    await detail.getByRole("button", { name: "Discard" }).click();

    await detail.getByRole("link", { name: "Account security" }).click();
    await expect(detail.getByRole("region", { name: "Sensitive actions" })).toBeVisible();
  });

  test("asks before discarding unsaved changes", async ({ page }) => {
    await page.getByRole("region", { name: "Employees" }).getByRole("link", { name: /Joy Ramirez/ }).click();
    const detail = page.getByRole("region", { name: "Selected employee" });
    await expect(detail.getByRole("heading", { level: 2 })).toHaveText(/Joy Ramirez/);
    await detail.getByLabel("Job title").fill("Temporary title");
    await expect(detail.getByText("Unsaved changes")).toBeVisible();

    await detail.getByRole("link", { name: "Account security" }).click();
    const dialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(page).not.toHaveURL(/tab=security/);
    await expect(detail.getByLabel("Job title")).toHaveValue("Temporary title");

    await detail.getByRole("button", { name: "Discard" }).click();
    await expect(detail.getByText("No unsaved changes")).toBeVisible();
  });

  test("opens the invite form in a dialog without moving the workspace", async ({ page }) => {
    const directory = page.getByRole("region", { name: "Employees" });
    const before = await directory.boundingBox();
    await page.getByRole("button", { name: "Invite employee" }).click();
    const dialog = page.getByRole("dialog", { name: "Invite an employee" });
    await expect(dialog.getByRole("button", { name: "Send invitation" })).toBeVisible();

    await dialog.getByRole("radio", { name: "Dentist" }).click();
    await expect(dialog.getByLabel("Recognised specialty *")).toHaveCount(0);
    await dialog.getByLabel("Professional designation").selectOption({ label: "Specialist Dentist" });
    await dialog.getByLabel("Recognised specialty *").selectOption({ label: "Orthodontics" });
    await expect(dialog.getByText(/No treatment areas yet/)).toBeVisible();

    // Nothing in the form may push the dialog wider than itself.
    const body = dialog.locator("div.overflow-y-auto").first();
    expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

    await dialog.getByRole("button", { name: "Assign services" }).click();
    const picker = page.getByRole("dialog", { name: /Assign dental services/ });
    await picker.getByRole("searchbox", { name: "Search dental services" }).fill("Periapical");
    await picker.getByRole("checkbox", { name: /Periapical X-ray/ }).first().click();
    await picker.getByRole("button", { name: "Done" }).click();
    await expect(dialog.getByText("Assigned dental services · 1")).toBeVisible();
    await expect(dialog.getByRole("list", { name: "Treatment areas" })).toContainText("Diagnostics & Imaging");
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/team-invite.png` });

    await dialog.getByRole("radio", { name: "Front desk" }).click();
    await expect(dialog.getByLabel("Professional designation")).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Assign services" })).toHaveCount(0);
    expect((await directory.boundingBox())?.y).toBe(before?.y);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("lists access logs with filters", async ({ page }) => {
    await page.getByRole("navigation", { name: "Team administration" }).getByRole("link", { name: "Access logs" }).click();
    const logs = page.getByRole("region", { name: "Access logs" });
    await expect(logs.getByLabel("Event")).toBeVisible();
    await logs.getByLabel("Event").selectOption("invitations");
    await logs.getByRole("button", { name: "Apply" }).click();
    await expect(page).toHaveURL(/type=invitations/);
    await expect(logs.getByRole("listitem").first().or(logs.getByText("No events match these filters."))).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/team-logs.png`, fullPage: true });
  });

  test("shows the list first on a phone, then the employee with a way back", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/settings/team");
    await expect(page.getByRole("region", { name: "Selected employee" })).toBeHidden();
    await page.getByRole("region", { name: "Employees" }).getByRole("link", { name: /Ana Reyes/ }).click();
    await expect(page.getByRole("region", { name: "Employees" })).toBeHidden();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/team-mobile.png`, fullPage: true });
    await page.getByRole("link", { name: "Back to employees" }).click();
    await expect(page.getByRole("region", { name: "Employees" })).toBeVisible();
  });
});
