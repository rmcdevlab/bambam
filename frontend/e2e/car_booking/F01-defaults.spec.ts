import { test as base, expect, type Page } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import stack from "../test-stack.cjs";

type Person = { email: string; phone: string; costCenter: string; db: Pool };
const test = base.extend<{ person: Person }>({
  person: async ({ context }, provide) => {
    stack.assertNotDevDb();
    if (!/(?:_e2e|_test)(?:_|$)/.test(new URL(stack.DATABASE_URL).pathname)) throw new Error("Use a dedicated test database");
    const db = new Pool({ connectionString: stack.DATABASE_URL, connectionTimeoutMillis: 5000 });
    const id = randomUUID(), code = `BOOKING-${id}`, email = `booking-${id}@example.com`;
    const phone = "0810000000", costCenter = "000123", token = randomBytes(32).toString("base64url");
    try {
      await db.query("INSERT INTO platform.users(id,employee_code,email,first_name_th,last_name_th) VALUES($1,$2,$3,'ทดสอบ','ค่าเริ่มต้น')", [id, code, email]);
      await db.query("INSERT INTO platform.user_booking_defaults(email,phone_number,cost_center) VALUES($1,$2,$3)", [email, phone, costCenter]);
      await db.query("INSERT INTO platform.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')", [createHash("sha256").update(token).digest(), id]);
      await context.addCookies([{ name: "bam_session", value: token, domain: "localhost", path: "/", httpOnly: true, secure: true, sameSite: "Lax" }]);
      await provide({ email, phone, costCenter, db });
    } finally {
      await db.query("DELETE FROM platform.user_booking_defaults WHERE email=$1", [email]);
      await db.query("DELETE FROM platform.sessions WHERE user_id=$1", [id]);
      await db.query("DELETE FROM platform.users WHERE id=$1", [id]);
      await db.end();
    }
  },
});

async function openForm(page: Page) {
  await page.goto("/car-booking/search");
  await page.locator("button:not([disabled])").filter({ has: page.locator("span").filter({ hasText: /^[123] คัน$/ }) }).first().click();
  await page.getByRole("button", { name: "ดูรถว่าง", exact: true }).click();
  await page.getByRole("button", { name: "จองรถคันนี้", exact: true }).first().click();
  await expect(page.getByLabel(/เบอร์โทรศัพท์ติดต่อ/)).toBeVisible();
}

async function completeForm(page: Page) {
  await page.getByRole("button", { name: "เลือกภาค", exact: true }).click();
  await page.getByRole("button", { name: "ภาคกลาง", exact: true }).click();
  await page.getByRole("button", { name: "เลือกจังหวัด", exact: true }).click();
  await page.getByRole("button", { name: "กรุงเทพมหานคร", exact: true }).click();
  await page.getByPlaceholder("ระบุสถานที่ปลายทาง").fill("Isolated booking test");
  await page.getByPlaceholder("พิมพ์อีเมลผู้อนุมัติ หรือเลือกจากรายการ").fill("approver@scg.com");
  for (const checkbox of await page.getByRole("checkbox").all()) await checkbox.check();
  await page.getByRole("button", { name: "ยืนยันส่งคำขอ", exact: true }).click();
}

test("saved defaults prefill from the authenticated user's email", async ({ page, person }) => {
  await openForm(page);
  await expect(page.getByLabel(/เบอร์โทรศัพท์ติดต่อ/)).toHaveValue(person.phone);
  await expect(page.getByLabel(/Cost Center/)).toHaveValue(person.costCenter);
  const response = await page.request.get("/api/v1/car-booking/contact?email=another@example.com");
  expect(await response.json()).toEqual({ data: { phoneNumber: person.phone, costCenter: person.costCenter, canSavePhone: true } });
});

test("a late defaults response cannot overwrite in-progress edits or write on typing", async ({ page, person }) => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/car-booking/contact", async route => { await pending; await route.continue(); });
  try {
    await openForm(page);
    await page.getByLabel(/เบอร์โทรศัพท์ติดต่อ/).fill("0891111111");
    await page.getByLabel(/Cost Center/).fill("000777");
    release();
    await expect(page.getByRole("status").filter({ hasText: "กำลังโหลดเบอร์โทร" })).toHaveCount(0);
    await expect(page.getByLabel(/เบอร์โทรศัพท์ติดต่อ/)).toHaveValue("0891111111");
    await expect(page.getByLabel(/Cost Center/)).toHaveValue("000777");
    expect((await person.db.query("SELECT phone_number,cost_center FROM platform.user_booking_defaults WHERE email=$1", [person.email])).rows[0])
      .toEqual({ phone_number: person.phone, cost_center: person.costCenter });
  } finally { release(); }
});

test("failed phone save preserves the form; confirmed retry persists the phone and creates one local booking", async ({ page, person }) => {
  let writes = 0;
  await page.route("**/api/v1/car-booking/contact", async route => {
    if (route.request().method() === "PATCH" && ++writes === 1) {
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL" } }) });
    } else await route.continue();
  });
  await openForm(page);
  await expect(page.getByLabel(/เบอร์โทรศัพท์ติดต่อ/)).toHaveValue(person.phone);
  await page.getByLabel(/เบอร์โทรศัพท์ติดต่อ/).fill("0892222222");
  await completeForm(page);
  const dialog = page.getByRole("dialog", { name: "ยืนยันการจองรถ" });
  await expect(dialog.getByText(/ทดสอบ ค่าเริ่มต้น/)).toBeVisible();
  await dialog.getByRole("button", { name: "ยืนยัน", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("บันทึกเบอร์โทรไม่สำเร็จ");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]").length)).toBe(0);
  await dialog.getByRole("button", { name: "ยืนยัน", exact: true }).click();
  await expect(page).toHaveURL(/\/car-booking$/);
  expect(writes).toBe(2);
  const records = await page.evaluate(() => JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]"));
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({ phone: "0892222222", requesterEmail: person.email, requesterName: "ทดสอบ ค่าเริ่มต้น" });
  expect((await person.db.query("SELECT phone_number,cost_center FROM platform.user_booking_defaults WHERE email=$1", [person.email])).rows[0])
    .toEqual({ phone_number: "0892222222", cost_center: person.costCenter });
  await openForm(page);
  await expect(page.getByLabel(/เบอร์โทรศัพท์ติดต่อ/)).toHaveValue("0892222222");
});

test("load failure can be retried and empty defaults remain blank", async ({ page, person }) => {
  await person.db.query("UPDATE platform.user_booking_defaults SET phone_number=NULL,cost_center=NULL WHERE email=$1", [person.email]);
  let failing = true;
  await page.route("**/api/v1/car-booking/contact", async route => {
    if (failing) await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL" } }) });
    else await route.continue();
  });
  await openForm(page);
  await expect(page.getByRole("alert").filter({ hasText: "โหลดเบอร์โทรและ Cost Center ไม่สำเร็จ" })).toBeVisible();
  failing = false;
  await page.getByRole("button", { name: "ลองใหม่", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "โหลดเบอร์โทร" })).toHaveCount(0);
  await expect(page.getByLabel(/เบอร์โทรศัพท์ติดต่อ/)).toHaveValue("");
  await expect(page.getByLabel(/Cost Center/)).toHaveValue("");
});

test("read-only contact metadata shows saved values and disables confirmation", async ({ page, person }) => {
  await page.route("**/api/v1/car-booking/contact", route => route.fulfill({
    contentType: "application/json", body: JSON.stringify({ data: { phoneNumber: person.phone, costCenter: person.costCenter, canSavePhone: false } }),
  }));
  await openForm(page);
  await expect(page.getByLabel(/เบอร์โทรศัพท์ติดต่อ/)).toHaveValue(person.phone);
  await expect(page.getByRole("status").filter({ hasText: "โหมดอ่านอย่างเดียว" })).toBeVisible();
  await expect(page.getByRole("button", { name: "ยืนยันส่งคำขอ", exact: true })).toBeDisabled();
});
