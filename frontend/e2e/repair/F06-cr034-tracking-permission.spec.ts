import { expect, test } from "@playwright/test";
import { API, as, auth } from "./helpers";

// CR-034 (Stage 5P) on F06: tracking follows `repair.ticket.report`. The technician (no report by default) has no
// ติดตามงานซ่อม, `/repair/my` shows the forbidden state and #35 answers 403; the employee keeps it. Real API.

// repair CR-066: the technician role (the seeded role without `report`) is gone; technicians are Admins and track
// their own reports like everyone else. The no-`report` rule itself is covered by F29-permission-guards.

test.describe("employee", () => {
  test.use({ storageState: auth("employee") });

  test("AC7: the employee still tracks own tickets", async ({ page, baseURL }) => {
    const employee = await as("employee", baseURL);
    expect((await employee.get(`${API}/tickets/mine`)).status()).toBe(200);
    await page.goto("/repair/my");
    await expect(page.getByRole("heading", { name: "ติดตามงานซ่อม", level: 1 })).toBeVisible();
  });
});
