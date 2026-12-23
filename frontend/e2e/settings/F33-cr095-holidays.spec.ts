import { expect, test, type Page } from "@playwright/test";
import { psql } from "./people";
import { API as REPAIR, as, auth, report, tag } from "../repair/helpers";

// repair CR-095 (owner 2026-12-23): ปฏิทินวันหยุด (settings, `settings.repair_options.manage`) — the seed is listed
// (the page never says where a holiday came from), any row can be added / edited / removed, as a list or a calendar; the repair API lists holidays for the expected-date warning; ticket rows
// carry the SLA ขั้นรับเคส due time and S11 shows ค้างนาน only past SLA. Writes use the year 2099 (no real SLA
// effect) and are removed afterwards. Desktop only.

const SETTINGS = "/api/v1/settings";
const item = (page: Page, ticketNo: string) => page.locator("tr, li").filter({ hasText: ticketNo }).filter({ visible: true });

test.describe("CR-095 holiday calendar", () => {
  test.use({ storageState: auth("admin") });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "writes run once (desktop)"));
  const cleanUp = () => psql("DELETE FROM platform.holidays WHERE day >= '2099-01-01' OR name LIKE 'CR095 %'; DELETE FROM platform.holiday_dismissals WHERE day >= '2099-01-01' OR day = '2027-03-03'");
  test.afterAll(cleanUp);

  test("Admin sees the seed, adds / edits / removes a holiday; others are refused", async ({ page, baseURL }) => {
    test.slow();
    cleanUp();
    const since = psql("SELECT now()::text");
    await page.goto("/settings/holidays");
    await expect(page.getByRole("heading", { name: "ปฏิทินวันหยุด", level: 1 })).toBeVisible({ timeout: 30_000 });

    // the 2570 seed: Songkran; no source shown
    for (let y = Number(new Date().getFullYear()); y < 2027; y++) await page.getByRole("button", { name: `ปี ${y + 1 + 543}` }).click();
    await expect(page.getByRole("heading", { name: "ปี 2570" })).toBeVisible();
    const songkran = page.getByRole("row").filter({ hasText: "วันสงกรานต์" });
    await expect(songkran).toHaveCount(3);
    await expect(page.getByText("ธปท.")).toHaveCount(0);

    // add (2099-03-02 is a Monday)
    await page.getByRole("button", { name: "เพิ่มวันหยุด" }).first().click();
    const dialog = page.getByRole("dialog", { name: "เพิ่มวันหยุด" });
    await dialog.getByLabel("วันที่").fill("2099-03-02");
    await dialog.getByLabel("ชื่อวันหยุด").fill("วันหยุดบริษัททดสอบ");
    await dialog.getByRole("button", { name: "เพิ่มวันหยุด" }).click();
    await expect(page.getByText("เพิ่มวันหยุดแล้ว")).toBeVisible();
    await expect(page.getByRole("heading", { name: "ปี 2642" })).toBeVisible(); // the page follows the new day's year
    const row = page.getByRole("row").filter({ hasText: "วันหยุดบริษัททดสอบ" });
    await expect(row).toHaveCount(1);

    // the same day twice → refused
    await page.getByRole("button", { name: "เพิ่มวันหยุด" }).first().click();
    await dialog.getByLabel("วันที่").fill("2099-03-02");
    await dialog.getByLabel("ชื่อวันหยุด").fill("ซ้ำ");
    await dialog.getByRole("button", { name: "เพิ่มวันหยุด" }).click();
    await expect(dialog.getByText("วันนี้มีในปฏิทินแล้ว แก้ไขรายการเดิมแทน")).toBeVisible();
    page.once("dialog", (d) => void d.accept()); // closing with input asks first
    await dialog.getByRole("button", { name: "ยกเลิก" }).click();

    // edit
    await row.getByRole("button", { name: /^ตัวเลือกของ วันหยุดบริษัททดสอบ/ }).click();
    await page.getByRole("menuitem", { name: "แก้ไข" }).click();
    const edit = page.getByRole("dialog", { name: "แก้ไขวันหยุด" });
    await edit.getByLabel("ชื่อวันหยุด").fill("วันหยุดบริษัททดสอบ (แก้)");
    await edit.getByRole("button", { name: "บันทึก" }).click();
    await expect(page.getByRole("row").filter({ hasText: "วันหยุดบริษัททดสอบ (แก้)" })).toHaveCount(1);

    // the repair API (any signed-in user) lists it for the expected-date warning
    const employee = await as("employee", baseURL);
    const listed = (await (await employee.get(`${REPAIR}/holidays?from=2099-01-01&to=2099-12-31`)).json()).data as { day: string; name: string }[];
    expect(listed).toEqual([{ day: "2099-03-02", name: "วันหยุดบริษัททดสอบ (แก้)" }]);
    // settings stay Admin-only
    expect((await employee.get(`${SETTINGS}/holidays`)).status()).toBe(403);
    expect((await employee.post(`${SETTINGS}/holidays`, { data: { day: "2099-03-03", name: "x" } })).status()).toBe(403);

    // remove
    await page.getByRole("row").filter({ hasText: "วันหยุดบริษัททดสอบ (แก้)" }).getByRole("button", { name: /^ตัวเลือกของ/ }).click();
    await page.getByRole("menuitem", { name: "ลบ" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "ลบวันหยุด" }).click();
    await expect(page.getByText('ลบ "วันหยุดบริษัททดสอบ (แก้)" แล้ว')).toBeVisible();
    await expect(page.getByText(`ยังไม่มีวันหยุดปี 2642`)).toBeVisible();
    // the weekly ธปท. import will not bring a removed day back
    expect(psql("SELECT count(*) FROM platform.holiday_dismissals WHERE day = '2099-03-02'")).toBe("1");
    // audited
    expect(psql(`SELECT count(*) FROM platform.audit_log WHERE target_type = 'holiday' AND data->>'entityName' LIKE '2099-03-02 %' AND created_at >= '${since}'`)).toBe("3");
  });

  test("calendar view: the icon switches and is remembered; a free day adds, a holiday opens แก้ไข / ลบ", async ({ page }) => {
    test.slow();
    cleanUp();
    await page.goto("/settings/holidays");
    await expect(page.getByRole("heading", { name: "ปฏิทินวันหยุด", level: 1 })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("radio", { name: "แบบปฏิทิน" }).click();
    for (let y = Number(new Date().getFullYear()); y < 2027; y++) await page.getByRole("button", { name: `ปี ${y + 1 + 543}` }).click();
    await expect(page.getByRole("heading", { name: "ปี 2570" })).toBeVisible();

    // April 2570: three Songkran days (Tue–Thu) joined, one long-break chip
    const april = page.getByRole("region", { name: "เมษายน 2570" });
    await expect(april.getByRole("button", { name: /· วันหยุด วันสงกรานต์$/ })).toHaveCount(3);
    await expect(april.getByText("หยุดยาว 3 วัน")).toHaveCount(1);
    await expect(page.getByRole("region", { name: "มีนาคม 2570" }).getByText("ไม่มีวันหยุด")).toBeVisible();

    // a free day (Wed 3 Mar 2570) → the add dialog with that date
    const march = page.getByRole("region", { name: "มีนาคม 2570" });
    await march.getByRole("button", { name: /^เพิ่มวันหยุด พุธ 3 มี\.ค\. 2570/ }).click();
    const dialog = page.getByRole("dialog", { name: "เพิ่มวันหยุด" });
    await expect(dialog.getByLabel("วันที่")).toHaveValue("2027-03-03");
    await dialog.getByLabel("ชื่อวันหยุด").fill("CR095 วันหยุดปฏิทิน");
    await dialog.getByRole("button", { name: "เพิ่มวันหยุด" }).click();
    await expect(page.getByText("เพิ่มวันหยุดแล้ว")).toBeVisible();
    const added = march.getByRole("button", { name: /· วันหยุด CR095 วันหยุดปฏิทิน$/ });
    await expect(added).toBeVisible();

    // the view is remembered
    await page.reload();
    await expect(page.getByRole("radio", { name: "แบบปฏิทิน" })).toHaveAttribute("aria-checked", "true");

    // the holiday → its menu → ลบ
    for (let y = Number(new Date().getFullYear()); y < 2027; y++) await page.getByRole("button", { name: `ปี ${y + 1 + 543}` }).click();
    await added.click();
    await expect(page.getByRole("menu")).toContainText("CR095 วันหยุดปฏิทิน");
    await page.getByRole("menuitem", { name: "ลบ" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "ลบวันหยุด" }).click();
    await expect(page.getByText('ลบ "CR095 วันหยุดปฏิทิน" แล้ว')).toBeVisible();
    await expect(march.getByRole("button", { name: /^เพิ่มวันหยุด พุธ 3 มี\.ค\. 2570/ })).toBeVisible();
  });

  test("รับเคส past 24 working hours → responseDueAt in the past and ค้างนาน; a fresh job has neither", async ({ page, baseURL }, info) => {
    test.slow();
    const employee = await as("employee", baseURL), admin = await as("admin", baseURL);
    const old = await report(employee, tag(info, "cr095-old")), fresh = await report(employee, tag(info, "cr095-fresh"));
    psql(`UPDATE repair.tickets SET created_at = now() - interval '10 days' WHERE id = '${old.id}'`);
    const row = async (id: string) => (await (await admin.get(`${REPAIR}/tickets/${id}`)).json()).data as { responseDueAt: string | null; daysLate: number | null };
    const o = await row(old.id), f = await row(fresh.id);
    expect(Date.parse(o.responseDueAt!)).toBeLessThan(Date.now());
    expect(Date.parse(f.responseDueAt!)).toBeGreaterThan(Date.now());
    expect(o.daysLate).toBeNull();

    await page.goto(`/repair/admin/queue?q=${old.ticketNo}`);
    await expect(item(page, old.ticketNo).first()).toContainText("ค้างนาน", { timeout: 30_000 });
    await page.goto(`/repair/admin/queue?q=${fresh.ticketNo}`);
    await expect(item(page, fresh.ticketNo).first()).toBeVisible({ timeout: 30_000 });
    await expect(item(page, fresh.ticketNo).first()).not.toContainText("ค้างนาน");

    // in repair, expected date passed → daysLate (working days) and ค้างนาน; started on time → no longer the รับเคส SLA
    psql(`UPDATE repair.tickets SET work_by = 'in_house', assessed_at = created_at + interval '1 hour', expected_done_on = (now() AT TIME ZONE 'Asia/Bangkok')::date - 7 WHERE id = '${old.id}'`);
    const late = await row(old.id);
    expect(late.responseDueAt).toBeNull();
    expect(late.daysLate).toBeGreaterThanOrEqual(3);
    expect(late.daysLate).toBeLessThanOrEqual(5);
    await page.goto(`/repair/admin/queue?q=${old.ticketNo}`);
    await expect(item(page, old.ticketNo).first()).toContainText("ค้างนาน", { timeout: 30_000 });
  });
});
