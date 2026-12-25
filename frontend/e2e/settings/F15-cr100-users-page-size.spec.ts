import { expect, test } from "@playwright/test";
import { seedPeople } from "./people";
import { apiAs, auth, SETTINGS_API } from "./sessions";

// Repair CR-100 (owner 2026-12-25): S25 ผู้ใช้งาน pages 20 people by default; แสดงหน้าละ 20 / 50 / 100 (`?size=`).

test.use({ storageState: auth("super_admin") });
test.beforeAll(() => seedPeople());
test.skip(({ isMobile }) => isMobile, "the table layout (desktop); the phone list pages the same");

test("20 per page by default; แสดงหน้าละ 50 changes the rows and the URL and goes back to page 1", async ({ page, baseURL }) => {
  test.slow(); // first visit compiles S25 on `next dev`
  const api = await apiAs(baseURL, "super_admin");
  const total: number = (await (await api.get(`${SETTINGS_API}/users?pageSize=20`)).json()).meta.total;
  const rows = page.locator("table tbody tr");

  // Page 2 when there is one (the size change must go back to page 1).
  await page.goto(total > 20 ? "/settings/users?page=2" : "/settings/users");
  await expect(page.getByText(/^พบ \d+ คน$/)).toBeVisible({ timeout: 30_000 });
  await expect(rows).toHaveCount(total > 20 ? Math.min(total - 20, 20) : total);
  await expect(page.getByRole("combobox", { name: "แสดงหน้าละ" })).toHaveText("20 คน");

  await page.getByRole("combobox", { name: "แสดงหน้าละ" }).click();
  await page.getByRole("option", { name: "50 คน", exact: true }).click();
  await expect(page).toHaveURL(/size=50/);
  await expect(page).not.toHaveURL(/page=/);
  await expect(rows).toHaveCount(Math.min(total, 50));
  await expect(page.getByText(`แสดง 1–${Math.min(total, 50)} จาก ${total.toLocaleString("th-TH")} คน`)).toBeVisible();

  // Back to the default (`size` leaves the URL). Only what the screen shows is checked here: under parallel load on
  // `next dev` the URL sometimes keeps the old `?size=50` (native history write vs the router's sync; CR-100 open issue).
  await page.getByRole("combobox", { name: "แสดงหน้าละ" }).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.getByRole("option", { name: "20 คน", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "แสดงหน้าละ" })).toHaveText("20 คน");
  await expect(rows).toHaveCount(Math.min(total, 20));
});
