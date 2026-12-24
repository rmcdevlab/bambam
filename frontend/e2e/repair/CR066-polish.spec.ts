import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { API, as, assess, auth, confirm, myId, report, resolve, secondAdmin, tag } from "./helpers";

// repair CR-066 (owner polish round, 2026-12-07). Real API.
//  1 the transfer bell (Admin): count of transfers waiting for me, a list → S07, rings on every page change
//  2 one back arrow instead of the page path (none on S06 ติดตามงานซ่อม); S11 / S18 show no visible page title
//  3 transfer lines under the stage they happened in (รับเรื่อง · กำลังดำเนินการ · ประเมินความพึงพอใจ), bullets, Admin only
//  7 no ธีมสี in the account menu
//  8 the send-back switch (settings ตั้งค่างานซ่อม): off → the reporter can only rate; 409 SEND_BACK_DISABLED
// Items 4 (IO) and 6 (no copy from Superadmin) are checked in F21-cr062-resolve-cost and F29-*; item 5 (no technician
// role) across the specs that used the technician.

const SETTINGS = "/api/v1/settings";
const progress = (page: Page) => page.getByRole("region", { name: "ความคืบหน้าของงาน" });
const stage = (page: Page, title: string | RegExp) =>
  progress(page).locator("li").filter({ has: page.getByRole("heading", { level: 3, name: title }) }).first();

async function move(from: APIRequestContext, ticketId: string, toUserId: string, reason: string) {
  const res = await from.post(`${API}/tickets/${ticketId}/transfer`, { data: { toUserId, reason } });
  expect(res.status(), await res.text()).toBe(200);
}

test.describe("Admin", () => {
  test.use({ storageState: auth("admin") });

  test("item 1: the bell counts transfers waiting for me, lists them and rings on every page change", async ({ page, baseURL }, info) => {
    test.slow(); // first visits compile on `next dev`
    const employee = await as("employee", baseURL), second = await secondAdmin(baseURL), admin = await as("admin", baseURL);
    const ticket = await report(employee, tag(info));
    const reason = `ส่งให้ดูแลต่อ ${info.project.name}`;
    await move(second, ticket.id, await myId(admin), reason);
    try {
      await page.goto("/");
      const bell = page.getByTestId("transfer-bell").filter({ visible: true });
      await expect(bell).toHaveAccessibleName(/รอคุณรับ \d+ งาน/);
      await expect(bell).toHaveAttribute("data-ringing", "true");
      await expect(bell.getByTestId("transfer-bell-count")).toHaveText(/^\d+$|^99\+$/);

      await bell.click();
      const row = page.getByRole("link").filter({ hasText: ticket.ticketNo });
      // the list shows the oldest five; ours is new, so look for it in รอคุณรับ when the list is full
      if (await row.count()) {
        await expect(row).toContainText("โยกจาก ชไมพร รัตนพันธ์");
        await row.click();
        await expect(page).toHaveURL(new RegExp(`/repair/tickets/${ticket.id}`));
      } else {
        await page.getByRole("link", { name: /^ดูทั้งหมด/ }).click();
        await expect(page).toHaveURL(/\/repair\/admin\/queue\?view=transfer/);
      }

      // a page change inside the app (client navigation) rings again while the transfer still waits
      await page.getByRole("link", { name: "ย้อนกลับ" }).filter({ visible: true }).first().click();
      await expect(page).not.toHaveURL(new RegExp(`/repair/tickets/${ticket.id}`));
      await expect(page.getByTestId("transfer-bell").filter({ visible: true })).toHaveAttribute("data-ringing", "true");
    } finally {
      await second.post(`${API}/tickets/${ticket.id}/transfer/cancel`);
      await admin.post(`${API}/tickets/${ticket.id}/close`, { data: { reason: "ล้างข้อมูลทดสอบ" } });
    }
  });

  test("item 2: no back arrow on S06; S11 and S18 have no visible page title", async ({ page }) => {
    test.slow();
    await page.goto("/repair/admin/queue");
    await expect(page.getByLabel("ค้นหาเลขงาน หรือสถานที่").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "งานทั้งหมด", level: 1 })).toHaveClass(/sr-only/);
    await expect(page.getByText("ทุกงานแจ้งซ่อม ค้นหา กรอง และเรียงลำดับได้")).toHaveCount(0);

    await page.goto("/repair/contractors");
    await expect(page.getByRole("heading", { name: "ช่างภายนอก", level: 1 })).toHaveClass(/sr-only/);
    await expect(page.getByRole("button", { name: "เพิ่มช่างภายนอก" }).filter({ visible: true })).toBeVisible();

    await page.goto("/repair/my");
    await expect(page.getByLabel("ค้นหาเลขงาน หรือสถานที่").filter({ visible: true }).first()).toBeVisible();
    await expect(page.locator("main [data-back-button]")).toHaveCount(0);
  });

  test("item 2: S07 has one back arrow, no page path; from S11 it returns to the list", async ({ page, baseURL }, info) => {
    test.slow();
    const employee = await as("employee", baseURL), admin = await as("admin", baseURL);
    const ticket = await report(employee, tag(info));
    try {
      await page.goto(`/repair/tickets/${ticket.id}`); // opened directly: the arrow links to the list
      await expect(page.getByRole("navigation", { name: "เส้นทางหน้า" })).toHaveCount(0);
      const back = page.getByRole("link", { name: "ย้อนกลับ" }).filter({ visible: true }).first();
      await expect(back).toHaveAttribute("href", /\/repair\/admin\/queue/);
      await expect(back).not.toHaveText(/\S/); // arrow only, no words

      await page.goto(`/repair/admin/queue?q=${encodeURIComponent(ticket.ticketNo)}`);
      await page.getByRole("link", { name: `ดูงาน ${ticket.ticketNo}` }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(new RegExp(`/repair/tickets/${ticket.id}`));
      await page.getByRole("link", { name: "ย้อนกลับ" }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/repair\/admin\/queue/);
    } finally {
      await admin.post(`${API}/tickets/${ticket.id}/close`, { data: { reason: "ล้างข้อมูลทดสอบ" } });
    }
  });

  test("item 3: transfer lines sit under the stage they happened in, with bullets; the reporter never sees them", async ({ page, baseURL }, info) => {
    test.slow();
    const employee = await as("employee", baseURL), second = await secondAdmin(baseURL), admin = await as("admin", baseURL);
    const adminId = await myId(admin);
    const ticket = await report(employee, tag(info));

    // รับเรื่อง: moved, then declined
    await move(second, ticket.id, adminId, "ลองโยกตอนรับเรื่อง");
    expect((await admin.post(`${API}/tickets/${ticket.id}/transfer/decline`, { data: { reason: "ไม่ใช่หมวดของฉัน" } })).status()).toBe(200);
    // กำลังดำเนินการ: moved, then cancelled by the sender
    await assess(admin, ticket.id);
    await move(second, ticket.id, adminId, "ลองโยกตอนซ่อม");
    expect((await second.post(`${API}/tickets/${ticket.id}/transfer/cancel`)).status()).toBe(200);
    // ประเมินความพึงพอใจ: moved while waiting for the rating, then accepted
    await resolve(admin, ticket.id);
    await move(second, ticket.id, adminId, "ลองโยกตอนรอประเมิน");
    expect((await admin.post(`${API}/tickets/${ticket.id}/transfer/accept`)).status()).toBe(200);

    await page.goto(`/repair/tickets/${ticket.id}`);
    const received = stage(page, "รับเคส"), work = stage(page, "รับเรื่อง/กำลังดำเนินการ"), // CR-095
      review = stage(page, /ประเมินความพึงพอใจ/);
    await expect(received).toContainText("ลองโยกตอนรับเรื่อง");
    await expect(received).toContainText("ไม่รับงาน");
    await expect(work).toContainText("ลองโยกตอนซ่อม");
    await expect(work).toContainText("ยกเลิกการโยกงาน");
    await expect(work).not.toContainText("ลองโยกตอนรับเรื่อง");
    await expect(review).toContainText("ลองโยกตอนรอประเมิน");
    await expect(review).toContainText("รับงาน");
    // every sub-activity line has a bullet
    const line = received.locator("[data-sub-activity]").filter({ hasText: "ไม่รับงาน" });
    await expect(line.locator("span[aria-hidden]").first()).toBeVisible();

    // the reporter: no transfer line anywhere (API and page)
    const seen = (await (await employee.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(seen.timeline.some((e: { type: string }) => e.type.startsWith("transfer_"))).toBe(false);
    await confirm(employee, ticket.id);
  });

  test("item 7: no ธีมสี / โทนสบายตา in the account menu", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^เมนูบัญชี/ }).click();
    await expect(page.getByRole("menu", { name: "เมนูบัญชี" })).toBeVisible();
    await expect(page.getByText("ธีมสี")).toHaveCount(0);
    await expect(page.getByText("โทนสบายตา")).toHaveCount(0);
  });
});

test.describe("item 8: send-back switch", () => {
  // One switch for the whole system: writes run once (desktop) and the off window stays short.
  test.describe.configure({ mode: "serial" });
  test.skip(({ isMobile }) => isMobile, "writes run once (desktop)");
  test.use({ storageState: auth("admin") });

  test("Admin turns it off on ตั้งค่างานซ่อม → the reporter can only rate (UI + 409), audited; back on", async ({ page, browser, baseURL }, info) => {
    test.slow();
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL);
    const ticket = await report(employee, tag(info));
    await assess(admin, ticket.id);
    await resolve(admin, ticket.id);
    const turn = async (on: boolean) => {
      const now = (await (await admin.get(`${SETTINGS}/repair-options`)).json()).data;
      return admin.put(`${SETTINGS}/repair-options`, { data: { sendBackEnabled: on, updatedAt: now.updatedAt } });
    };
    try {
      await page.goto("/settings/repair-options");
      await expect(page.getByRole("heading", { name: "ตั้งค่างานซ่อม", level: 1 })).toBeVisible();
      const sw = page.getByRole("switch", { name: "ผู้แจ้งส่งกลับให้แก้ได้" });
      await expect(sw).toBeChecked();
      await sw.click();
      await page.getByRole("alertdialog", { name: "ปิดการส่งกลับให้แก้?" }).getByRole("button", { name: "ปิด" }).click();
      await expect(page.getByText("ปิดการส่งกลับให้แก้แล้ว")).toBeVisible();
      await expect(sw).not.toBeChecked();

      // the reporter: only ประเมินความพึงพอใจ
      const d = (await (await employee.get(`${API}/tickets/${ticket.id}`)).json()).data;
      expect(d.allowedActions).toEqual(["confirm"]);
      const res = await employee.post(`${API}/tickets/${ticket.id}/send-back`, { data: { reason: "ยังไม่หาย", photoIds: [] } });
      expect([res.status(), (await res.json()).error.code]).toEqual([409, "SEND_BACK_DISABLED"]);
      const reporter = await browser.newContext({ storageState: auth("employee"), baseURL });
      const rp = await reporter.newPage();
      await rp.goto(`/repair/tickets/${ticket.id}`);
      await expect(rp.getByRole("button", { name: /ประเมินพร้อมความคิดเห็น/ })).toBeVisible();
      await expect(rp.getByRole("button", { name: /ส่งกลับให้แก้/ })).toHaveCount(0);
      await reporter.close();

      // audited (F30)
      const audit = (await (await admin.get(`${SETTINGS}/audit?q=${encodeURIComponent("ตั้งค่างานซ่อม")}`)).json()).data as { entityType: string; changes: { field: string; after: string }[] }[];
      expect(audit[0]).toMatchObject({ entityType: "repair_option", changes: [{ field: "sendBackEnabled", after: "ปิด" }] });

      // back on from the page
      await sw.click();
      await page.getByRole("alertdialog", { name: "เปิดให้ผู้แจ้งส่งกลับให้แก้?" }).getByRole("button", { name: "เปิด" }).click();
      await expect(page.getByText("เปิดการส่งกลับให้แก้แล้ว")).toBeVisible();
      expect((await (await employee.get(`${API}/tickets/${ticket.id}`)).json()).data.allowedActions).toEqual(["confirm", "send_back"]);
    } finally {
      const now = (await (await admin.get(`${SETTINGS}/repair-options`)).json()).data;
      if (!now.sendBackEnabled) expect((await turn(true)).status()).toBe(200);
      await confirm(employee, ticket.id);
    }
  });

  test("API: only settings.repair_options.manage; a boolean is required; a stale updatedAt conflicts", async ({ baseURL }) => {
    const employee = await as("employee", baseURL), admin = await as("admin", baseURL);
    expect((await employee.get(`${SETTINGS}/repair-options`)).status()).toBe(403);
    expect((await (await as("housekeeper_lead", baseURL)).put(`${SETTINGS}/repair-options`, { data: { sendBackEnabled: false } })).status()).toBe(403);
    const now = (await (await admin.get(`${SETTINGS}/repair-options`)).json()).data;
    expect(now.sendBackEnabled).toBe(true);
    const bad = await admin.put(`${SETTINGS}/repair-options`, { data: { sendBackEnabled: "no", updatedAt: now.updatedAt } });
    expect([bad.status(), (await bad.json()).error.fields]).toEqual([400, { sendBackEnabled: "INVALID" }]);
    const stale = await admin.put(`${SETTINGS}/repair-options`, { data: { sendBackEnabled: false, updatedAt: "2020-01-01T00:00:00Z" } });
    expect([stale.status(), (await stale.json()).error.code]).toEqual([409, "VERSION_CONFLICT"]);
  });
});
