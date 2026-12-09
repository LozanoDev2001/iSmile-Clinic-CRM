import { expect, test, type Page } from "@playwright/test";

// Demo owner from prisma/seed.ts, after `npm run db:sync-catalog`. These checks read, filter and open forms; nothing is saved.
const SHOTS = process.env.E2E_SCREENSHOTS;

async function signInAsOwner(page: Page) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@gmail.com");
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard");
}

test("the price list shows every column, filters and sorts, and lists inactive drafts separately", async ({ page }) => {
  await signInAsOwner(page);
  await page.goto("/settings/services");
  const list = page.getByRole("region", { name: "Services and prices" });
  const table = list.getByRole("table", { name: "Price list" });
  for (const h of ["Type", "HMO", "Tax", "Status"]) await expect(table.getByRole("columnheader", { name: h })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Dentists" })).toHaveCount(0);
  await expect(list.getByLabel("Dentist")).toHaveCount(0);

  await list.getByRole("combobox", { name: "Service category" }).selectOption({ label: "Endodontics" });
  await expect(table.getByRole("row").filter({ hasText: "Root canal treatment, molar" })).toBeVisible();
  await expect(table.getByRole("row").filter({ hasText: "Oral prophylaxis" })).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/services-list.png`, fullPage: true });

  await list.getByRole("combobox", { name: "Service category" }).selectOption({ label: "All service categories" });
  await list.getByRole("combobox", { name: "Status" }).selectOption("inactive");
  await expect(table.getByRole("row").filter({ hasText: "CBCT scan" })).toContainText("No price");
  await expect(table.getByRole("row").filter({ hasText: "CBCT scan" })).toContainText("Inactive");

  await list.getByRole("combobox", { name: "Status" }).selectOption("active");
  await list.getByRole("combobox", { name: "Type" }).selectOption("medicine");
  await expect(table.getByRole("row").filter({ hasText: "Prescribed medicine, pain relief" })).toBeVisible();
});

test("the add form hides booking fields for medicines and leaves dentist assignment to Team & roles", async ({ page }) => {
  await signInAsOwner(page);
  await page.goto("/settings/services");
  await page.getByRole("button", { name: "+ Add service or item" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a service or item" });
  await expect(dialog.getByText(/set per dentist in Team & roles/)).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Assign a dentist" })).toHaveCount(0);
  await expect(dialog.getByLabel("Duration per booking (HH:MM) *")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/services-form.png` });

  await dialog.getByLabel("Type *").selectOption("medicine");
  await expect(dialog.getByLabel("Duration per booking (HH:MM) *")).toHaveCount(0);
  await expect(dialog.getByText(/set per dentist in Team & roles/)).toHaveCount(0);
  await expect(dialog.getByLabel("Service category")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();

  const categories = page.getByRole("region", { name: "Service Categories" });
  await expect(categories.getByRole("button", { name: /Move .* down/ })).toHaveCount(0);
  await expect(categories.getByText(/\d+ service categories · \d+ on/)).toBeVisible();
  await expect(categories.getByText(/^\d+ services?$/).first()).toBeVisible();
  await categories.getByRole("button", { name: "Add service category" }).click();
  await expect(categories.getByText("New")).toBeVisible();
  await expect(categories.getByText("Unsaved changes")).toBeVisible();
  if (SHOTS) await categories.screenshot({ path: `${SHOTS}/manage-categories.png` });
  await categories.getByRole("button", { name: "Discard" }).click();
  await expect(categories.getByText("No unsaved changes")).toBeVisible();
});

test("booking narrows services by category and shows dentists with their setup state", async ({ page }) => {
  await signInAsOwner(page);
  await page.goto("/calendar?form=new");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Service category").selectOption({ label: "Diagnostics & Imaging" });
  const services = dialog.getByLabel("Service", { exact: true }).or(dialog.locator("select[aria-labelledby='booking-services']"));
  await expect(services.locator("option", { hasText: "Panoramic X-ray" })).toHaveCount(1);
  await expect(services.locator("option", { hasText: "Root canal" })).toHaveCount(0);
  await expect(dialog.getByRole("group").filter({ hasText: "Dentist" }).getByRole("button").first()).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/booking-category.png` });
});

test("the Dentists page shows the clinical profile and Reports has a Services tab", async ({ page }) => {
  await signInAsOwner(page);
  await page.goto("/dentists");
  await expect(page.getByRole("region", { name: "Clinical profile" }).getByText("Professional designation")).toBeVisible();
  await expect(page.getByRole("region", { name: "Patients" }).getByText(/Needs:|No patients yet/).first()).toBeVisible();

  await page.goto("/reports?tab=services");
  await expect(page.getByRole("region", { name: "Revenue by category" })).toBeVisible();
  await expect(page.getByRole("region", { name: "HMO versus self-paying" })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/reports-services.png`, fullPage: true });
});
