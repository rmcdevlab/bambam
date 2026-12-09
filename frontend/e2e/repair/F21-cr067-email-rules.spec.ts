import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { psql } from "../settings/people";
import { OPTION_CELLS } from "../../src/lib/repair-email-rules";
import { API, as, auth, phoneLayout, report, tag } from "./helpers";

// CR-067: e-mail rules in settings ตั้งค่างานซ่อม → อีเมลแจ้งเตือน (#62 / #63 / #64). The setting is global and other
// specs read the outbox in parallel, so this spec only switches `ปิดงาน · ผู้แจ้ง` (no other spec asserts a reporter's
// closing mail), only on the desktop project, and restores the defaults in `finally`. The "no Admin ผู้ดูแล → nobody"
// choice is checked on the recipient query itself instead of switching it for everyone.

const SETTINGS = "/api/v1/settings";
const EMPLOYEE_MAIL = "employee@e2e.bambam.test";

async function rules(admin: APIRequestContext) {
  const res = await admin.get(`${SETTINGS}/email-rules`);
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()).data as { cells: Record<string, boolean>; noOwnerFallback: string; sendBackEnabled: boolean; updatedAt: string | null };
}
async function put(admin: APIRequestContext, data: Record<string, unknown>) {
  const now = await rules(admin);
  return admin.put(`${SETTINGS}/email-rules`, { data: { cells: {}, noOwnerFallback: now.noOwnerFallback, updatedAt: now.updatedAt, ...data } });
}
async function restore(admin: APIRequestContext) {
  const res = await put(admin, { cells: Object.fromEntries(OPTION_CELLS.map((k) => [k, true])), noOwnerFallback: "all_admins" });
  expect(res.status(), await res.text()).toBe(200);
}
/** The reporter's (demo employee's) messages about a ticket for one topic. */
const reporterMails = (ticketId: string, topic: string) =>
  Number(psql(`SELECT count(*) FROM platform.email_outbox WHERE ref_id = '${ticketId}' AND topic = '${topic}' AND to_email = '${EMPLOYEE_MAIL}'`));

test.beforeAll(() => {
  psql(`UPDATE platform.users SET email = CASE employee_code WHEN 'DEMO-EMPLOYEE' THEN '${EMPLOYEE_MAIL}' ELSE 'admin@e2e.bambam.test' END
    WHERE is_demo AND employee_code IN ('DEMO-EMPLOYEE', 'DEMO-ADMIN')`);
});

test.describe("API", () => {
  test("AC1: defaults, only option cells change, stale save 409, preview, forbidden for non-managers", async ({ baseURL }) => {
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL);
    const now = await rules(admin);
    expect(Object.keys(now.cells).sort()).toEqual([...OPTION_CELLS].sort());
    expect(["all_admins", "none"]).toContain(now.noOwnerFallback);

    // locked ("must act") and not-allowed cells are refused
    for (const cell of ["resolved.reporter", "transfer.subscriber", "nope.admin"]) {
      const res = await put(admin, { cells: { [cell]: false } });
      expect((await res.json()).error, cell).toMatchObject({ code: "VALIDATION_FAILED", fields: { [`cells.${cell}`]: "NOT_CONFIGURABLE" } });
    }
    expect((await (await put(admin, { noOwnerFallback: "everyone" })).json()).error.fields).toMatchObject({ noOwnerFallback: "INVALID" });
    const stale = await admin.put(`${SETTINGS}/email-rules`, { data: { cells: {}, noOwnerFallback: "all_admins", updatedAt: "2020-01-01T00:00:00Z" } });
    if (now.updatedAt) expect((await stale.json()).error.code).toBe("VERSION_CONFLICT");

    // #64 preview: rendered like the real mail; a column that never gets the row is refused
    const preview = await admin.get(`${SETTINGS}/email-rules/preview?group=resolved&relationship=reporter`);
    expect(preview.status(), await preview.text()).toBe(200);
    const mail = (await preview.json()).data as { subject: string; html: string };
    expect(mail.subject).toContain("ซ่อมเสร็จแล้ว รอคุณประเมินความพึงพอใจ");
    expect(mail.html).toContain("cid:bam-logo-white.png@bambam");
    expect(mail.html).toContain("ความเคลื่อนไหว");
    expect((await (await admin.get(`${SETTINGS}/email-rules/preview?group=transfer&relationship=reporter`)).json()).error.fields).toMatchObject({ relationship: "NOT_SENT" });

    // only `settings.repair_options.manage` (Admin / Superadmin)
    expect((await employee.get(`${SETTINGS}/email-rules`)).status()).toBe(403);
    expect((await employee.put(`${SETTINGS}/email-rules`, { data: { cells: {}, noOwnerFallback: "all_admins", updatedAt: null } })).status()).toBe(403);
    expect((await employee.get(`${SETTINGS}/email-rules/preview?group=closed&relationship=reporter`)).status()).toBe(403);
  });

  test("AC3: no Admin ผู้ดูแล → every Admin or nobody (recipient query)", async ({ baseURL }, info) => {
    const employee = await as("employee", baseURL);
    const ticket = await report(employee, tag(info));
    const catalog = JSON.parse(readFileSync(path.join(__dirname, "..", "..", "src", "server", "sql", "queries.json"), "utf8"));
    const q = catalog["repair.ListTicketEmailRecipients"] as { sql: string; params: string[] };
    expect(q.params).toEqual(["ticket_id", "all_admins_fallback"]);
    const admins = (fallback: boolean) => {
      const sql = q.sql.trim().replace(/;$/, "").replace(/\$1\b/g, `'${ticket.id}'::uuid`).replace(/\$2\b/g, String(fallback));
      return Number(psql(`SELECT count(*) FROM (${sql}) r WHERE r.role = 'admin'`));
    };
    const hasCategoryAdmins = Number(psql(`SELECT count(*) FROM repair.category_admins ca JOIN repair.tickets t ON t.category_id = ca.category_id WHERE t.id = '${ticket.id}'`)) > 0;
    test.skip(hasCategoryAdmins, "the test category has Admins on this database");
    expect(admins(true)).toBeGreaterThan(0);
    expect(admins(false)).toBe(0);
  });
});

test.describe("S: อีเมลแจ้งเตือน (CR-072: settings/email)", () => {
  test.use({ storageState: auth("admin") });

  test("AC2: switch off ปิดงาน · ผู้แจ้ง on the page → the reporter gets no closing mail; audited; back on", async ({ page, baseURL }, info) => {
    test.skip(info.project.name !== "desktop", "global setting: changed by one project only");
    test.slow();
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL);
    await restore(admin);
    try {
      await page.goto("/settings/email"); // CR-072: its own page
      const section = page.getByRole("region", { name: "ผู้รับอีเมลแต่ละประเภท" });
      await expect(section.getByRole("table", { name: "ผู้รับอีเมลแต่ละเรื่อง" })).toBeVisible();
      // locked and not-allowed cells are not controls
      await expect(section.getByRole("img", { name: /ซ่อมเสร็จ รอประเมิน · ผู้แจ้ง — ส่งเสมอ/ })).toBeVisible();
      await expect(section.getByRole("img", { name: /โยกงาน · ผู้แจ้ง — ไม่ส่ง/ })).toBeVisible();
      const save = section.getByRole("button", { name: "บันทึก" });
      await expect(save).toBeDisabled();

      const cell = section.getByRole("checkbox", { name: "ปิดงาน · ผู้แจ้ง" });
      await expect(cell).toBeChecked();
      await cell.click();
      await expect(save).toBeEnabled();
      await save.click();
      await expect(page.getByText("บันทึกการตั้งค่าอีเมลแล้ว")).toBeVisible();
      await expect(save).toBeDisabled();
      expect((await rules(admin)).cells["closed.reporter"]).toBe(false);
      await expect(section).toContainText("เปลี่ยนล่าสุดโดย");

      // effect: an Admin closes a job → no mail for the reporter
      const off = await report(employee, tag(info, "cr067-off"));
      expect((await admin.post(`${API}/tickets/${off.id}/close`, { data: { reason: "ทดสอบอีเมล" } })).ok()).toBeTruthy();
      expect(reporterMails(off.id, "admin_closed")).toBe(0);
      expect(reporterMails(off.id, "created")).toBe(1); // other rows untouched: the receipt still goes

      // audited (F30)
      expect(Number(psql(`SELECT count(*) FROM platform.audit_log WHERE target_type = 'repair_option' AND target_id = 'repair.email_rules'
        AND data::text LIKE '%ปิดงาน · ผู้แจ้ง%'`))).toBeGreaterThan(0);

      // preview of the row, one tab per column
      await section.getByRole("button", { name: "ดูตัวอย่างอีเมล ปิดงาน" }).click();
      const dialog = page.getByRole("dialog", { name: /ตัวอย่างอีเมล · ปิดงาน/ });
      await expect(dialog.getByText("ผู้แจ้งประเมินความพึงพอใจแล้ว งานปิดแล้ว")).toBeVisible();
      await dialog.getByRole("radio", { name: "Admin ผู้ดูแล" }).click();
      await expect(dialog.frameLocator("iframe").getByText("ความเร่งด่วน")).toBeVisible();
      await page.keyboard.press("Escape");

      // back on → the reporter hears it again
      await restore(admin);
      const on = await report(employee, tag(info, "cr067-on"));
      expect((await admin.post(`${API}/tickets/${on.id}/close`, { data: { reason: "ทดสอบอีเมล" } })).ok()).toBeTruthy();
      expect(reporterMails(on.id, "admin_closed")).toBe(1);
    } finally {
      await restore(admin);
    }
  });

  test("AC4: phone cards, switches, locked rows; cancel discards", async ({ page }) => {
    await page.goto("/settings/email"); // CR-072: its own page
    const section = page.getByRole("region", { name: "ผู้รับอีเมลแต่ละประเภท" });
    if (!phoneLayout(page)) {
      await expect(section.getByRole("table")).toBeVisible();
      return;
    }
    await expect(section.getByRole("table")).toHaveCount(0);
    const card = section.locator('[data-group="progress"]');
    const sw = card.getByRole("switch", { name: "อัปเดตความคืบหน้า · ผู้ติดตาม" });
    await expect(sw).toBeChecked();
    await sw.click();
    await expect(sw).not.toBeChecked();
    await section.getByRole("button", { name: "ยกเลิก" }).click();
    await expect(sw).toBeChecked();
    await expect(section.locator('[data-group="resolved"] [data-cell="resolved.reporter"]')).toContainText("ส่งเสมอ");
    await expect(section.getByRole("radio", { name: "ส่งถึง Admin ทุกคน" })).toBeVisible();
    await section.getByRole("radio", { name: "ไม่ต้องส่ง" }).click();
    await expect(section.getByRole("note")).toContainText("จะไม่มี Admin คนไหนได้รับอีเมลเลย");
    await section.getByRole("button", { name: "ยกเลิก" }).click();
    // the body fits the screen
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
