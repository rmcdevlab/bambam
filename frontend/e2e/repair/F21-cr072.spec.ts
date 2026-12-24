import { expect, test, type APIRequestContext } from "@playwright/test";
import stack from "../test-stack.cjs";
import { psql } from "../settings/people";
import { API, as, auth, bangkokDay, myId, PLACE, report, tag } from "./helpers";

// CR-072 (owner 2026-12-08):
//  (1) an Admin / Superadmin who reported the job sees เริ่มดำเนินการ (the technician band) while it is open;
//  (4) เริ่มดำเนินการ may start without a date ("ยังไม่สามารถระบุวันที่ได้" + reason); the next update must give the date;
//  (3) CC addresses per category ride on one message of each action;
//  (2) a job nobody started 24 h after the report reminds its Admin ผู้ดูแล once (maintenance).
// CR-081: an undated start is the step `awaiting_date` (รอประเมินงาน, own S11 tab / count) until the date is set → in_repair.
// CC is a global setting: only the desktop project changes it, and it is cleared in `finally`.

const SETTINGS = "/api/v1/settings";
const CC = "cc-manager@e2e.bambam.test", SLA_CC = "cc-sla-only@e2e.bambam.test";

const detail = async (api: APIRequestContext, id: string) => (await (await api.get(`${API}/tickets/${id}`)).json()).data;

test.describe("API", () => {
  test("(4) start without a date → reason required, everything but the date blocked, then the date", async ({ baseURL }, info) => {
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL);
    const ticket = await report(employee, tag(info, "cr072-undated"));
    const me = await myId(admin);
    const assess = (data: object) => admin.post(`${API}/tickets/${ticket.id}/assess`, { data: { workBy: "in_house", assigneeId: me, ...data } });

    // the reason is required
    const noReason = await assess({ expectedDoneOn: null });
    expect((await noReason.json()).error).toMatchObject({ code: "VALIDATION_FAILED", fields: { undatedReason: "REQUIRED" } });

    const started = await assess({ expectedDoneOn: null, undatedReason: "รอช่างภายนอกเข้าสำรวจหน้างาน" });
    expect(started.status(), await started.text()).toBe(200);
    let d = (await started.json()).data;
    expect(d.step).toBe("awaiting_date"); // CR-081 รอประเมินงาน
    expect(d.expectedDoneOn).toBeNull();
    expect(d.allowedActions).toContain("assess");
    for (const a of ["resolve", "change_repairer", "update_progress"]) expect(d.allowedActions).not.toContain(a);
    expect(d.blockedActions).toEqual({ resolve: "DATE_REQUIRED" });
    expect(d.timeline[0]).toMatchObject({ type: "assessed", data: { expectedDoneOn: null, undatedReason: "รอช่างภายนอกเข้าสำรวจหน้างาน" } });

    // CR-081: the reporter finds it under รอประเมินงาน, not กำลังดำเนินการ; S11 counts it on its own
    const mine = async (step: string) => ((await (await employee.get(`${API}/tickets/mine?step=${step}&pageSize=100`)).json()).data as { id: string }[]).some((t) => t.id === ticket.id);
    expect([await mine("awaiting_date"), await mine("in_repair")]).toEqual([true, false]);
    const counts = async () => (await (await admin.get(`${API}/tickets/counts?scope=all&q=${ticket.ticketNo}`)).json()).data;
    expect(await counts()).toMatchObject({ awaitingDate: 1, inRepair: 0, awaitingAssessment: 0, inProgress: 1 });
    const tab = (await (await admin.get(`${API}/tickets?scope=all&step=awaiting_date&q=${ticket.ticketNo}`)).json()).data;
    expect(tab.map((t: { id: string }) => t.id)).toEqual([ticket.id]);

    // nothing else until the date is given
    const progress = await admin.post(`${API}/tickets/${ticket.id}/progress`, { data: { note: "ทดสอบ", photoIds: [] } });
    expect([progress.status(), (await progress.json()).error.code]).toEqual([409, "DATE_REQUIRED"]);
    const again = await assess({ expectedDoneOn: null, undatedReason: "ยังไม่ทราบ" });
    expect((await again.json()).error.fields).toMatchObject({ expectedDoneOn: "DATE_REQUIRED" });

    // the date: no move reason needed; the job is now a normal one
    const dated = await assess({ expectedDoneOn: bangkokDay(2) });
    expect(dated.status(), await dated.text()).toBe(200);
    d = (await dated.json()).data;
    expect(d.expectedDoneOn).toBe(bangkokDay(2));
    expect(d.step).toBe("in_repair"); // CR-081: กำลังดำเนินการ once dated
    expect(await counts()).toMatchObject({ awaitingDate: 0, inRepair: 1 });
    expect([await mine("awaiting_date"), await mine("in_repair")]).toEqual([false, true]);
    expect(d.allowedActions).toEqual(expect.arrayContaining(["resolve", "change_repairer", "update_progress"]));
    expect(d.timeline[0]).toMatchObject({ type: "assessment_changed", data: { expectedDoneOn: bangkokDay(2) } });

    // a dated job never goes back to "no date"
    const back = await assess({ expectedDoneOn: null, undatedReason: "ย้อนกลับ" });
    expect((await back.json()).error.fields).toMatchObject({ expectedDoneOn: "REQUIRED" });
  });

  test("(3) CC per category: validation, one copy per action, cleared", async ({ baseURL }, info) => {
    test.skip(info.project.name !== "desktop", "global setting: changed by one project only");
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL);
    psql(`UPDATE platform.users SET email = CASE employee_code WHEN 'DEMO-EMPLOYEE' THEN 'employee@e2e.bambam.test' ELSE 'admin@e2e.bambam.test' END
      WHERE is_demo AND employee_code IN ('DEMO-EMPLOYEE', 'DEMO-ADMIN')`);
    const get = async () => (await (await admin.get(`${SETTINGS}/email-cc`)).json()).data as { categories: { id: string; name: string; emails: string[] }[]; updatedAt: string | null };
    const category = (await get()).categories.find((c) => c.name === PLACE.category)!;
    expect(category).toBeTruthy();
    const put = async (emails: unknown[]) => admin.put(`${SETTINGS}/email-cc`, { data: { byCategory: { [category.id]: emails }, updatedAt: (await get()).updatedAt } });
    try {
      expect((await (await put(["not-an-email"])).json()).error.fields).toMatchObject({ [`byCategory.${category.id}`]: "INVALID_EMAIL" });
      expect((await (await put(Array.from({ length: 11 }, (_, i) => `p${i}@e2e.bambam.test`))).json()).error.fields).toMatchObject({ [`byCategory.${category.id}`]: "MAX_ITEMS" });
      const ok = await put([CC, CC.toUpperCase()]);
      expect(ok.status(), await ok.text()).toBe(200);
      expect((await ok.json()).data.categories.find((c: { id: string }) => c.id === category.id).emails).toEqual([CC]); // duplicates dropped
      // CR-084: the SLA list is its own — validated the same way, saved without touching the ticket-mail list
      const putSla = async (emails: unknown[]) => admin.put(`${SETTINGS}/email-cc`, { data: { slaByCategory: { [category.id]: emails }, updatedAt: (await get()).updatedAt } });
      expect((await (await putSla(["nope"])).json()).error.fields).toMatchObject({ [`slaByCategory.${category.id}`]: "INVALID_EMAIL" });
      const sla = await putSla([SLA_CC]);
      expect(sla.status(), await sla.text()).toBe(200);
      expect((await sla.json()).data.categories.find((c: { id: string }) => c.id === category.id)).toMatchObject({ emails: [CC], slaEmails: [SLA_CC] });

      const ticket = await report(employee, tag(info, "cr072-cc"));
      const rows = psql(`SELECT recipient_role FROM platform.email_outbox WHERE ref_id = '${ticket.id}' AND topic = 'created' AND '${CC}' = ANY(cc_emails)`);
      expect(rows.split("\n").filter(Boolean)).toHaveLength(1); // one copy per action
      expect(Number(psql(`SELECT count(*) FROM platform.email_outbox WHERE ref_id = '${ticket.id}' AND to_email = '${CC}'`))).toBe(0);
      expect(Number(psql(`SELECT count(*) FROM platform.email_outbox WHERE ref_id = '${ticket.id}' AND ('${SLA_CC}' = ANY(cc_emails) OR to_email = '${SLA_CC}')`))).toBe(0); // CR-084
      expect(Number(psql(`SELECT count(*) FROM platform.audit_log WHERE target_id = 'repair.email_cc'`))).toBeGreaterThan(0);

      // only `settings.repair_options.manage`
      expect((await (await as("employee", baseURL)).get(`${SETTINGS}/email-cc`)).status()).toBe(403);
    } finally {
      expect((await put([])).status()).toBe(200);
      expect((await admin.put(`${SETTINGS}/email-cc`, { data: { slaByCategory: { [category.id]: [] }, updatedAt: (await get()).updatedAt } })).status()).toBe(200);
    }
  });

  test("(2) not started 24 h after the report → a reminder to the Admin ผู้ดูแล, again every day until started (CR-077)", async ({ baseURL }, info) => {
    const employee = await as("employee", baseURL);
    psql(`UPDATE platform.users SET email = 'admin@e2e.bambam.test' WHERE is_demo AND employee_code = 'DEMO-ADMIN' AND (email IS NULL OR btrim(email) = '')`);
    // CR-095: never on a non-working day (weekend / holiday in the calendar).
    const offToday = psql(`SELECT (extract(isodow FROM (now() AT TIME ZONE 'Asia/Bangkok')::date) > 5
      OR EXISTS (SELECT 1 FROM platform.holidays WHERE day = (now() AT TIME ZONE 'Asia/Bangkok')::date))::text`) === "true";
    test.skip(offToday, "no SLA reminder on a non-working day");
    const ticket = await report(employee, tag(info, "cr072-remind"));
    // Another spec's maintenance run may hold the lock (`{ skipped: true }`): wait and try again.
    const run = async () => {
      const ctx = await (await import("@playwright/test")).request.newContext({ baseURL });
      try {
        for (let attempt = 0; ; attempt++) {
          const res = await ctx.post("/api/internal/maintenance", { headers: { authorization: `Bearer ${stack.apiEnv.APP_SESSION_SECRET}` } });
          expect(res.status(), await res.text()).toBe(200);
          if (!(await res.json()).data.skipped || attempt >= 20) return;
          await new Promise((r) => setTimeout(r, 500));
        }
      } finally { await ctx.dispose(); }
    };
    const reminders = () => Number(psql(`SELECT count(*) FROM platform.email_outbox WHERE ref_id = '${ticket.id}' AND topic = 'assess_reminder'`));

    await run();
    expect(reminders()).toBe(0); // fresh ticket: not yet

    // CR-095: 24 working hours — ten days back is past it whatever the weekday.
    psql(`UPDATE repair.tickets SET created_at = now() - interval '10 days' WHERE id = '${ticket.id}'`);
    await run();
    expect(reminders()).toBeGreaterThan(0);
    expect(psql(`SELECT DISTINCT recipient_role FROM platform.email_outbox WHERE ref_id = '${ticket.id}' AND topic = 'assess_reminder'`)).toBe("admin");
    expect(psql(`SELECT subject FROM platform.email_outbox WHERE ref_id = '${ticket.id}' AND topic = 'assess_reminder' LIMIT 1`)).toContain("ไม่ผ่าน SLA · งานรอรับเคสเกิน 24 ชม. ทำการ"); // CR-095
    const sent = reminders();
    await run();
    expect(reminders()).toBe(sent); // at most once a day
    // CR-077: a day after the last reminder, still not started → another one.
    psql(`UPDATE repair.tickets SET assess_reminded_at = now() - interval '10 days' WHERE id = '${ticket.id}'`);
    await run();
    const again = reminders();
    expect(again).toBeGreaterThan(sent); // (exact count varies: parallel specs change who has an e-mail)
    // Started (a repairer chosen) → no more reminders.
    psql(`UPDATE repair.tickets SET work_by = 'in_house', assess_reminded_at = now() - interval '10 days' WHERE id = '${ticket.id}'`);
    await run();
    expect(reminders()).toBe(again);
  });
});

test.describe("S07", () => {
  test.use({ storageState: auth("admin") });

  test("(1) + (4) the Admin's own report shows เริ่มดำเนินการ; start without a date; then ระบุวันที่คาดว่าจะเสร็จ", async ({ page, baseURL }, info) => {
    test.slow();
    const admin = await as("admin", baseURL);
    const ticket = await report(admin, tag(info, "cr072-own"));
    expect((await detail(admin, ticket.id)).viewerRelation).toBe("reporter");
    await page.goto(`/repair/tickets/${ticket.id}`);
    await expect(page.getByRole("heading", { name: "งานใหม่ รอคุณเริ่มดำเนินการ" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "เริ่มดำเนินการ" }).click();

    const dialog = page.getByRole("dialog", { name: "เริ่มดำเนินการ" });
    await dialog.getByRole("radio", { name: /ยังไม่สามารถระบุวันที่ได้/ }).click();
    await dialog.getByRole("button", { name: "เริ่มดำเนินการ" }).click();
    await expect(dialog.getByText("กรุณาใส่เหตุผลที่ยังระบุวันที่ไม่ได้")).toBeVisible();
    await dialog.getByLabel(/เหตุผลที่ยังระบุวันที่ไม่ได้/).fill("รออะไหล่จากผู้ผลิต ยังไม่ทราบวันส่ง");
    // in-house: the picker defaults to me when I am listed; otherwise pick the first technician
    if (await dialog.getByText("เลือกช่างผู้รับผิดชอบ").first().isVisible()) {
      await dialog.locator("#assigneeId").click();
      await page.getByRole("option").first().click();
    }
    await dialog.getByRole("button", { name: "เริ่มดำเนินการ" }).click();
    await page.getByRole("alertdialog", { name: "เริ่มดำเนินการงานนี้?" }).getByRole("button", { name: "เริ่มดำเนินการ" }).click();

    await expect(page.getByRole("button", { name: "ระบุวันที่คาดว่าจะเสร็จ" })).toBeVisible();
    await expect(page.getByText("รอประเมินงาน", { exact: true }).first()).toBeVisible(); // CR-081 status badge
    await expect(page.getByText("เหตุผล: รออะไหล่จากผู้ผลิต ยังไม่ทราบวันส่ง").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "บันทึกผลซ่อม" })).toHaveCount(0);

    await page.getByRole("button", { name: "ระบุวันที่คาดว่าจะเสร็จ" }).click();
    const dating = page.getByRole("dialog", { name: "ระบุวันที่คาดว่าจะเสร็จ" });
    await expect(dating.getByRole("radio", { name: /ยังไม่สามารถระบุวันที่ได้/ })).toHaveCount(0);
    await dating.getByRole("radio", { name: /พรุ่งนี้/ }).click();
    await dating.getByRole("button", { name: "บันทึกวันที่" }).click();
    await page.getByRole("alertdialog", { name: "บันทึกวันที่คาดว่าจะเสร็จ?" }).getByRole("button", { name: "บันทึกวันที่" }).click();
    await expect(page.getByRole("button", { name: "บันทึกผลซ่อม" })).toBeVisible();
    await expect(page.getByText("รับเรื่อง/กำลังดำเนินการ", { exact: true }).first()).toBeVisible(); // CR-095
    await expect(page.getByText("รอประเมินงาน", { exact: true })).toHaveCount(0);
    expect((await detail(admin, ticket.id)).expectedDoneOn).toBe(bangkokDay(1));
  });
});
