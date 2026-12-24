import { expect, test, request, type APIRequestContext } from "@playwright/test";
import stack from "../test-stack.cjs";
import { psql } from "../settings/people";
import { API, as, auth, bangkokDay, myId, report, tag } from "./helpers";

// CR-076 (owner 2026-12-09, replaces CR-074's SLA settings): SLA = the expected date the technician sets. The daily
// 09:00 reminder (forced through the non-production maintenance call): T − 1 / T → the responsible technician;
// T + 1 onwards → the technician + the Admin ผู้ดูแล + the category's CC. แดชบอร์ด: SLA from the expected date, filter
// การแก้ไข (ส่งช่าง / ทีมแก้เอง), rankings โซน / หมวดงาน / อาการ, a button to the conditions on settings อีเมลแจ้งเตือน.
// A category of its own (its CC and tickets stay out of the other specs); desktop only, serial.

const SETTINGS = "/api/v1/settings";
const SUPER_EMAIL = "sla-super@e2e.bambam.test", CC = "sla-cc@e2e.bambam.test", ADMIN_EMAIL = "admin@e2e.bambam.test";
// CR-084: the ticket-mail CC list is separate — it never gets the SLA reminder.
const TICKET_CC = "sla-ticket-cc@e2e.bambam.test";
const REASON_ADMIN = "Admin ผู้ดูแลงานที่เกินกำหนด", REASON_CC = "สำเนา (CC) ของหมวดงานที่มีงานเกินกำหนด";

/** One maintenance run. Another spec's run may hold the maintenance lock (`{ skipped: true }`): wait and try again. */
async function maintenance(baseURL: string | undefined, force: boolean) {
  const ctx = await request.newContext({ baseURL });
  try {
    for (let attempt = 0; ; attempt++) {
      const res = await ctx.post(`/api/internal/maintenance${force ? "?sla_digest=force" : ""}`, { headers: { authorization: `Bearer ${stack.apiEnv.APP_SESSION_SECRET}` } });
      expect(res.status(), await res.text()).toBe(200);
      const body = (await res.json()).data;
      if (!body.skipped || attempt >= 20) return body;
      await new Promise((r) => setTimeout(r, 500));
    }
  } finally { await ctx.dispose(); }
}

async function putCc(admin: APIRequestContext, categoryId: string, emails: string[], ticketEmails: string[] = []) {
  // Another spec may save the CC list at the same moment (409 VERSION_CONFLICT): read again and retry.
  for (let attempt = 0; ; attempt++) {
    const now = (await (await admin.get(`${SETTINGS}/email-cc`)).json()).data as { updatedAt: string | null };
    const res = await admin.put(`${SETTINGS}/email-cc`, { data: { byCategory: { [categoryId]: ticketEmails }, slaByCategory: { [categoryId]: emails }, updatedAt: now.updatedAt } });
    if (res.status() === 409 && attempt < 10) continue;
    expect(res.status(), await res.text()).toBe(200);
    return;
  }
}

/** The latest digest mails that mention `ticketNo`: [to, role, subject, text]. */
const mailsFor = (ticketNo: string) => psql(`SELECT to_email || '|' || recipient_role || '|' || subject || '|' || replace(text_body, E'\\n', ' ')
  FROM platform.email_outbox WHERE ref_type = 'repair.sla_digest' AND text_body LIKE '%${ticketNo}%' ORDER BY created_at DESC LIMIT 20`)
  .split("\n").filter(Boolean).map((m) => m.split("|"));

test.describe("CR-076 SLA = expected date", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "creates a category and forces the daily mail: one project only"));

  test("reminder T − 1 / T + 1 recipients, once a day; dashboard figures, source filter and rankings", async ({ baseURL }, info) => {
    test.slow();
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL), lead = await as("housekeeper_lead", baseURL);
    const adminId = await myId(admin), superId = await myId(await as("super_admin", baseURL));
    psql(`UPDATE platform.users SET email = '${ADMIN_EMAIL}' WHERE is_demo AND employee_code = 'DEMO-ADMIN' AND (email IS NULL OR btrim(email) = '')`);
    const setSuperEmail = psql(`UPDATE platform.users SET email = '${SUPER_EMAIL}' WHERE id = '${superId}' AND (email IS NULL OR btrim(email) = '') RETURNING id`) !== "";
    const buildings = (await (await admin.get(`${API}/buildings`)).json()).data as { name: string; buildingType: { id: string } | null }[];
    const created = await admin.post(`${SETTINGS}/categories`, { data: { name: `CR076 ${Date.now().toString(36)}`, icon: "wrench", defaultPriority: "medium",
      buildingTypeIds: [buildings.find((b) => b.name === "อาคาร 1")!.buildingType!.id] } });
    expect(created.status(), await created.text()).toBe(201);
    const category = (await created.json()).data as { id: string; name: string };
    const ids: string[] = [];
    try {
      await putCc(admin, category.id, [CC], [TICKET_CC]);
      // the SLA settings are gone
      expect((await admin.get(`${SETTINGS}/sla`)).status()).toBe(404);

      // late: expected yesterday (T + 1) · soon: expected tomorrow (T − 1); both started by the technician (super admin)
      const late = await report(employee, tag(info, "cr076-late")), soon = await report(employee, tag(info, "cr076-soon"));
      const team = await report(lead, tag(info, "cr076-team"), { note: "ทีมแก้เองแล้ว" });
      ids.push(late.id, soon.id, team.id);
      psql(`UPDATE repair.tickets SET category_id = '${category.id}' WHERE id IN ('${late.id}', '${soon.id}', '${team.id}')`);
      for (const [t, day] of [[late, -1], [soon, 1]] as const) {
        psql(`UPDATE repair.tickets SET work_by = 'in_house', assignee_id = '${superId}', owner_admin_id = '${adminId}', assessed_at = created_at + interval '2 hours',
          expected_done_on = '${bangkokDay(day)}' WHERE id = '${t.id}'`);
      }

      const run = await maintenance(baseURL, true);
      expect(run.slaDigest).toBeGreaterThan(0);
      // T + 1: technician (responsible) + Admin ผู้ดูแล + CC
      const lateMails = mailsFor(late.ticketNo);
      expect(lateMails.find((m) => m[0] === SUPER_EMAIL)?.[1]).toBe("responsible");
      expect(lateMails.find((m) => m[0] === SUPER_EMAIL)?.[2]).toContain("เกินกำหนด");
      expect(lateMails.find((m) => m[0] === ADMIN_EMAIL)?.[3]).toContain(REASON_ADMIN);
      const ccMail = lateMails.find((m) => m[0] === CC);
      expect(ccMail?.[1]).toBe("cc");
      expect(ccMail?.[3]).toContain(REASON_CC);
      expect(ccMail?.[3]).not.toContain(soon.ticketNo);
      expect(lateMails.some((m) => m[0] === TICKET_CC)).toBe(false); // CR-084
      // T − 1: the technician only
      const soonMails = mailsFor(soon.ticketNo);
      expect(soonMails.map((m) => m[0])).toContain(SUPER_EMAIL);
      expect(soonMails.find((m) => m[0] === SUPER_EMAIL)?.[3]).toContain("ครบกำหนดพรุ่งนี้");
      expect(soonMails.some((m) => m[0] === ADMIN_EMAIL || m[0] === CC)).toBe(false);
      // once a day
      expect((await maintenance(baseURL, false)).slaDigest).toBe(0);

      // แดชบอร์ด
      const dash = async (extra = "") => {
        const res = await admin.get(`${API}/dashboard?categoryId=${category.id}&period=30d${extra}`);
        expect(res.status(), await res.text()).toBe(200);
        return (await res.json()).data;
      };
      const all = await dash();
      expect(all.slaConfigured).toBeUndefined();
      expect(all.canSeeEmailRules).toBe(true);
      expect(all.kpis).toMatchObject({ reported: 3, teamHandled: 1, overdueOpen: 1 });
      expect(all.kpis.response).toMatchObject({ met: 2, measured: 2, averageHours: 2 });
      expect(all.watch.items.find((w: { id: string }) => w.id === late.id)).toMatchObject({ status: "overdue", daysLate: 1, expectedDoneOn: bangkokDay(-1) });
      expect(all.watch.items.find((w: { id: string }) => w.id === soon.id)).toMatchObject({ status: "soon", daysLate: -1 });
      expect(all.breakdown.zones[0]).toMatchObject({ building: "อาคาร 1", floor: "4", count: 3 });
      expect(all.breakdown.categories[0]).toMatchObject({ name: category.name, count: 3 });
      expect(all.breakdown.symptoms[0]).toMatchObject({ name: "แอร์ไม่เย็น", category: category.name });
      expect((await dash("&source=team")).kpis).toMatchObject({ reported: 1, teamHandled: 1, open: 0 });
      expect((await dash("&source=technician")).kpis).toMatchObject({ reported: 2, teamHandled: 0 });
      expect((await admin.get(`${API}/dashboard?source=bad`)).status()).toBe(400);

      // CR-096: เลื่อนแผน = the expected date moved from one date to another (late: −3 → −1; soon: date set once)
      psql(`INSERT INTO repair.ticket_events (ticket_id, type, actor_id, data, created_at) VALUES
        ('${late.id}', 'assessed', '${superId}', '{"expectedDoneOn":"${bangkokDay(-3)}","workBy":"in_house"}', now() - interval '2 minutes'),
        ('${late.id}', 'assessment_changed', '${superId}', '{"expectedDoneOn":"${bangkokDay(-1)}","reason":"รออะไหล่"}', now() - interval '1 minute'),
        ('${soon.id}', 'assessed', '${superId}', '{"expectedDoneOn":"${bangkokDay(1)}","workBy":"in_house"}', now() - interval '1 minute')`);
      expect((await dash()).kpis).toMatchObject({ open: 2, rescheduledOpen: 1, rescheduledClosed: 0 });
      // CR-096: ผู้รับผิดชอบ = the job's Admin ผู้ดูแล (owner Admin, else the category's Admins); ประเภทช่าง apart
      expect(all.filters.admins.map((a: { id: string }) => a.id)).toContain(adminId);
      expect(all.filters.technicians).toBeUndefined();
      expect((await dash(`&adminId=${adminId}`)).kpis).toMatchObject({ reported: 2 });
      expect((await dash(`&adminId=${superId}`)).kpis).toMatchObject({ reported: 0, open: 0 });
      expect((await dash("&workBy=in_house")).kpis).toMatchObject({ reported: 2 });
      expect((await dash("&workBy=outside")).kpis).toMatchObject({ reported: 0, open: 0 });
      expect((await admin.get(`${API}/dashboard?workBy=bad`)).status()).toBe(400);
      // CR-096: งานคงค้าง follows the period — a month without reports shows no open work
      const prev = (await (await admin.get(`${API}/dashboard?categoryId=${category.id}&period=prev`)).json()).data;
      expect(prev.kpis).toMatchObject({ reported: 0, open: 0, overdueOpen: 0, rescheduledOpen: 0 });
      expect(prev.watch.items).toHaveLength(0);
    } finally {
      for (const id of ids) psql(`UPDATE repair.tickets SET status = 'closed', closed_reason = coalesce(closed_reason, 'admin_closed'), closed_at = coalesce(closed_at, now()), auto_close_at = NULL WHERE id = '${id}'`);
      await putCc(admin, category.id, []);
      await admin.patch(`${SETTINGS}/categories/${category.id}`, { data: { isActive: false, updatedAt: (await (await admin.get(`${SETTINGS}/categories`)).json()).data.find((c: { id: string }) => c.id === category.id).updatedAt } });
      if (setSuperEmail) psql(`UPDATE platform.users SET email = NULL WHERE id = '${superId}' AND email = '${SUPER_EMAIL}'`);
    }
  });

  test.describe("screens", () => {
    test.use({ storageState: auth("admin") });

    test("แดชบอร์ด: rankings, การแก้ไข filter, underlined SLA link in the Watchlist → อีเมลแจ้งเตือน", async ({ page }) => {
      test.slow();
      await page.goto("/dashboard");
      await expect(page.getByRole("heading", { name: "แดชบอร์ด", level: 1 })).toBeVisible({ timeout: 30_000 });
      for (const name of ["โซนที่แจ้งซ่อมมากที่สุด", "หมวดงานที่แจ้งบ่อย", "อาการที่พบบ่อยที่สุด"]) await expect(page.getByRole("heading", { name: new RegExp(`^${name}`) })).toBeVisible();
      // owner 2026-12-11: filter bar — การแก้ไข is a segmented radio group (CR-091: ช่วงเวลา a field); อาคาร / ชั้น … are scope fields (ชั้น disabled until อาคาร).
      const filters = page.getByRole("region", { name: "ตัวกรองแดชบอร์ด" });
      const source = filters.getByRole("radiogroup", { name: "การแก้ไข" });
      await source.getByRole("radio", { name: "ทีมแก้เอง" }).click();
      await expect(source.getByRole("radio", { name: "ทีมแก้เอง" })).toBeChecked();
      await expect(filters.getByRole("button", { name: "ช่วงเวลา: 30 วันล่าสุด" })).toBeVisible(); // CR-091: a field, not a 5-choice radio group
      await expect(filters.getByRole("button", { name: "ชั้น: เลือกอาคารก่อน" })).toBeDisabled();
      await filters.getByRole("button", { name: /^อาคาร:/ }).click();
      await page.getByRole("option").nth(1).click();
      await expect(filters.getByRole("button", { name: /^ล้างตัวกรองอาคาร$/ })).toBeVisible();
      await expect(filters.getByRole("button", { name: /^ชั้น:/ })).toBeEnabled();
      await page.getByRole("link", { name: /^SLA = รับเคสภายใน 24 ชม. ทำการ/ }).click(); // CR-095
      await expect(page).toHaveURL(/\/settings\/email#sla-reminder$/);
      const section = page.locator("#sla-reminder");
      await expect(section.getByRole("heading", { name: "แจ้งเตือนตาม SLA (รับเคส และวันที่คาดว่าจะเสร็จ)" })).toBeVisible();
      // Owner 2026-12-21: six steps — the CR-093 รอประเมินงาน reminder sits between รับเรื่อง + 1 วัน and T − 1.
      await expect(section.getByRole("list", { name: "เงื่อนไขการส่งอีเมลแจ้งเตือน SLA" }).getByRole("listitem")).toHaveCount(6);
      await expect(section.getByText("ไม่ผ่าน SLA ขั้นรับเคส", { exact: true })).toBeVisible(); // CR-095
      await expect(section.getByRole("link", { name: "ปฏิทินวันหยุด" })).toHaveAttribute("href", /\/settings\/holidays$/);
      await expect(section.getByText("รอประเมินงาน", { exact: true })).toBeVisible();
      await expect(section.getByText("แจ้งเตือนช่าง Admin ผู้ดูแล และ CC เกินกำหนด SLA ของหมวดงาน")).toBeVisible();
      await page.goto("/settings/sla");
      await expect(page.getByRole("heading", { name: "ตั้งค่า SLA", level: 1 })).toHaveCount(0);
    });
  });
});

test.describe("CR-076 repair home", () => {
  test.use({ storageState: auth("housekeeper_lead") });

  test("the team button has no caption under it", async ({ page }) => {
    await page.goto("/repair/my");
    await expect(page.getByRole("link", { name: /บันทึกงานโดยทีม BAM/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("แจ้งช่าง หรือบันทึกงานที่ทีมแก้ไขแล้ว")).toHaveCount(0);
  });
});
