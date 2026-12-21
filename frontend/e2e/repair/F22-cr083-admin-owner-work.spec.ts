import { expect, test } from "@playwright/test";
import { psql } from "../settings/people";
import { API, as, assess, auth, myId, report, secondAdmin, tag } from "./helpers";

// CR-083 (owner 2026-12-09): S11 งานทั้งหมด column `Admin ผู้ดูแล` + the name in the S07 heading; only the job's
// Admin ผู้ดูแล (owner Admin → category Admins → every Admin when none is set; Superadmin always) starts / dates /
// re-assigns / resolves it. A category of its own (as CR-075) whose only Admin is the sample Admin EMP0122, so the
// demo Admin is "another Admin" here; desktop only.

type Owner = { kind: string; admins: { id: string; name: string }[] };

test.describe("CR-083 Admin ผู้ดูแล", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "creates a category: one project only"));
  test.use({ storageState: auth("admin") });

  test("S11 column + S07 heading; only the category Admin may start the job", async ({ page, baseURL }, info) => {
    test.slow();
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL), second = await secondAdmin(baseURL);
    const secondId = await myId(second);
    const buildings = (await (await admin.get(`${API}/buildings`)).json()).data as { name: string; buildingType: { id: string } | null }[];
    const buildingTypeIds = [buildings.find((b) => b.name === "อาคาร 1")!.buildingType!.id];
    const created = await admin.post("/api/v1/settings/categories", { data: { name: `CR083 ${Date.now().toString(36)}`, icon: "wrench", defaultPriority: "medium", buildingTypeIds } });
    expect(created.status(), await created.text()).toBe(201);
    const categoryId = ((await created.json()).data as { id: string }).id;
    expect((await admin.put(`/api/v1/settings/categories/${categoryId}/admins`, { data: { userIds: [secondId] } })).status()).toBe(200);
    const ticket = await report(employee, tag(info, "cr083-owner"));
    psql(`UPDATE repair.tickets SET category_id = '${categoryId}' WHERE id = '${ticket.id}'`);
    try {
      // #6: each S11 row carries its Admin ผู้ดูแล
      const list = await admin.get(`${API}/tickets?scope=all&q=${ticket.ticketNo}`);
      expect(list.status(), await list.text()).toBe(200);
      const row = ((await list.json()).data as { id: string; ownerAdmin: Owner }[]).find((t) => t.id === ticket.id)!;
      expect(row.ownerAdmin).toMatchObject({ kind: "category", admins: [{ id: secondId }] });
      const name = row.ownerAdmin.admins[0].name;

      // another Admin: no เริ่มดำเนินการ (S07 + #9 → 403)
      const detail = (await (await admin.get(`${API}/tickets/${ticket.id}`)).json()).data;
      expect(detail.allowedActions).not.toContain("assess");
      expect(detail.blockedActions).toMatchObject({ assess: "NOT_ADMIN_OWNER" });
      const refused = await admin.post(`${API}/tickets/${ticket.id}/assess`, { data: { expectedDoneOn: null, undatedReason: "x", workBy: "cpo" } });
      expect([refused.status(), (await refused.json()).error.code]).toEqual([403, "NOT_ADMIN_OWNER"]);

      // the screens: S11 column, S07 heading chip + the band says whose job it is
      await page.goto(`/repair/admin/queue?q=${ticket.ticketNo}`);
      const table = page.getByRole("table");
      await expect(table.getByRole("columnheader", { name: "Admin ผู้ดูแล" })).toBeVisible({ timeout: 15_000 });
      await expect(table.getByRole("row").filter({ hasText: ticket.ticketNo })).toContainText(name);
      await page.goto(`/repair/tickets/${ticket.id}`);
      await expect(page.locator("article header").first()).toContainText(`Admin ผู้ดูแล${name}`, { timeout: 15_000 });
      await expect(page.getByText(`งานนี้อยู่ในความดูแลของ ${name}`)).toBeVisible();
      await expect(page.getByRole("button", { name: "เริ่มดำเนินการ" })).toHaveCount(0);

      // the category Admin starts it
      const own = (await (await second.get(`${API}/tickets/${ticket.id}`)).json()).data;
      expect(own.allowedActions).toContain("assess");
      await assess(second, ticket.id);
    } finally {
      psql(`UPDATE repair.tickets SET status = 'closed', closed_reason = 'admin_closed', closed_at = now(), auto_close_at = NULL WHERE id = '${ticket.id}'`);
      await admin.patch(`/api/v1/settings/categories/${categoryId}`, { data: { isActive: false, updatedAt: (await (await admin.get("/api/v1/settings/categories")).json()).data.find((c: { id: string }) => c.id === categoryId).updatedAt } });
    }
  });
});
