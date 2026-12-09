import { expect, test } from "@playwright/test";
import { psql } from "../settings/people";
import { API, as, auth, myId, report, tag } from "./helpers";

// CR-075 (owner 2026-12-08): S11 งานทั้งหมด filter `งานที่ดูแล` → `adminOwner=me` — only the tickets the caller looks
// after: the owner Admin of a moved job, else an Admin of its category (settings หมวดงานและอาการ, CR-065).
// A category of its own (as F32 AC5), so ระบบปรับอากาศ keeps no category Admin for the other specs; desktop only.

type Page = { data: { id: string }[]; meta: { total: number } };

test.describe("CR-075 งานที่ดูแล", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "creates a category: one project only"));
  test.use({ storageState: auth("admin") });

  test("adminOwner=me follows owner → category Admins; S11 filter", async ({ page, baseURL }, info) => {
    test.slow();
    const admin = await as("admin", baseURL), superAdmin = await as("super_admin", baseURL), employee = await as("employee", baseURL);
    const adminId = await myId(admin), superId = await myId(superAdmin);
    const buildings = (await (await admin.get(`${API}/buildings`)).json()).data as { name: string; buildingType: { id: string } | null }[];
    const buildingTypeIds = [buildings.find((b) => b.name === "อาคาร 1")!.buildingType!.id];
    const created = await admin.post("/api/v1/settings/categories", { data: { name: `CR075 ${Date.now().toString(36)}`, icon: "wrench", defaultPriority: "medium", buildingTypeIds } });
    expect(created.status(), await created.text()).toBe(201);
    const categoryId = ((await created.json()).data as { id: string }).id;
    expect((await admin.put(`/api/v1/settings/categories/${categoryId}/admins`, { data: { userIds: [adminId] } })).status()).toBe(200);
    // reported in ระบบปรับอากาศ (the usual e-mails), then moved into the new category
    const ticket = await report(employee, tag(info, "cr075-owner"));
    psql(`UPDATE repair.tickets SET category_id = '${categoryId}' WHERE id = '${ticket.id}'`);
    const has = async (api: typeof admin, id: string) => {
      const res = await api.get(`${API}/tickets?scope=all&adminOwner=me&q=${ticket.ticketNo}`);
      expect(res.status(), await res.text()).toBe(200);
      return ((await res.json()) as Page).data.some((t) => t.id === id);
    };
    try {
      // category Admin → mine
      expect(await has(admin, ticket.id)).toBe(true);
      expect((await admin.get(`${API}/tickets?scope=all&adminOwner=someone`)).status()).toBe(400);
      const counts = (await (await admin.get(`${API}/tickets/counts?scope=all&adminOwner=me&q=${ticket.ticketNo}`)).json()).data;
      expect(counts.awaitingAssessment).toBe(1);

      // the screen: ตัวกรอง → งานที่ดูแล → เฉพาะงานที่ฉันดูแล
      await page.goto(`/repair/admin/queue?q=${ticket.ticketNo}`);
      await page.getByRole("button", { name: /^ตัวกรอง/ }).click();
      await page.getByRole("radiogroup", { name: "งานที่ดูแล" }).getByRole("radio", { name: "เฉพาะงานที่ฉันดูแล" }).click();
      await page.getByRole("button", { name: "แสดงผล" }).click();
      await expect(page).toHaveURL(/owner=me/);
      await expect(page.getByRole("button", { name: "ล้างตัวกรอง งานที่ดูแล: เฉพาะงานที่ฉันดูแล" })).toBeVisible();
      await expect(page.getByText(ticket.ticketNo).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });

      // moved to (and accepted by) another Admin → theirs, no longer the category Admin's
      psql(`UPDATE repair.tickets SET owner_admin_id = '${superId}' WHERE id = '${ticket.id}'`);
      expect(await has(admin, ticket.id)).toBe(false);
      expect(await has(superAdmin, ticket.id)).toBe(true);
      await page.reload();
      await expect(page.getByText(ticket.ticketNo).filter({ visible: true })).toHaveCount(0, { timeout: 15_000 });
    } finally {
      psql(`UPDATE repair.tickets SET status = 'closed', closed_reason = 'admin_closed', closed_at = now(), auto_close_at = NULL WHERE id = '${ticket.id}'`);
      await admin.patch(`/api/v1/settings/categories/${categoryId}`, { data: { isActive: false, updatedAt: (await (await admin.get("/api/v1/settings/categories")).json()).data.find((c: { id: string }) => c.id === categoryId).updatedAt } });
    }
  });
});
