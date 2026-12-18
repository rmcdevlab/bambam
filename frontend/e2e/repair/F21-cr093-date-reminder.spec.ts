import { expect, test, request, type APIRequestContext } from "@playwright/test";
import stack from "../test-stack.cjs";
import { psql } from "../settings/people";
import { OPTION_CELLS } from "../../src/lib/repair-email-rules";
import { as, myId, report, tag } from "./helpers";

// CR-093 (owner 2026-12-18): jobs started without an expected date (รอประเมินงาน, step awaiting_date) → every Monday and
// Thursday 09:00 one mail per responsible technician listing them, the jobs' Admin ผู้ดูแล in CC; a job without a
// technician in the system (contractor / CPO) → to its Admin ผู้ดูแล. Forced through the non-production maintenance
// call (`?date_reminder=force`); a second, unforced run the same day sends nothing. Settings row `date_reminder`:
// ผู้รับผิดชอบงาน off → the job goes to the Admin ผู้ดูแล. Desktop only, serial (it changes the shared e-mail rules).

const SETTINGS = "/api/v1/settings";
const SUPER_EMAIL = "date-super@e2e.bambam.test", ADMIN_EMAIL = "admin@e2e.bambam.test";

async function maintenance(baseURL: string | undefined, force: boolean) {
  const ctx = await request.newContext({ baseURL });
  try {
    for (let attempt = 0; ; attempt++) { // another spec's run may hold the maintenance lock
      const res = await ctx.post(`/api/internal/maintenance${force ? "?date_reminder=force" : ""}`, { headers: { authorization: `Bearer ${stack.apiEnv.APP_SESSION_SECRET}` } });
      expect(res.status(), await res.text()).toBe(200);
      const body = (await res.json()).data;
      if (!body.skipped || attempt >= 20) return body;
      await new Promise((r) => setTimeout(r, 500));
    }
  } finally { await ctx.dispose(); }
}

/** [to, role, cc (comma list), subject] of the reminder mails that list a ticket, newest first. */
const mailsFor = (ticketNo: string) => psql(`SELECT to_email || '|' || recipient_role || '|' || array_to_string(cc_emails, ',') || '|' || subject
  FROM platform.email_outbox WHERE ref_type = 'repair.date_reminder' AND text_body LIKE '%${ticketNo}%' ORDER BY created_at DESC, to_email LIMIT 20`)
  .split("\n").filter(Boolean).map((m) => m.split("|"));

async function putRules(admin: APIRequestContext, cells: Record<string, boolean>) {
  const now = (await (await admin.get(`${SETTINGS}/email-rules`)).json()).data;
  const res = await admin.put(`${SETTINGS}/email-rules`, { data: { cells, noOwnerFallback: "all_admins", updatedAt: now.updatedAt } });
  expect(res.status(), await res.text()).toBe(200);
}

test.describe("CR-093 รอประเมินงาน reminder", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "forces the shared reminder: one project only"));

  test("Mon / Thu reminder: technician with the Admin ผู้ดูแล in CC; no technician → Admin; once a day; settings row", async ({ baseURL }, info) => {
    test.slow();
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL), superApi = await as("super_admin", baseURL);
    const adminId = await myId(admin), superId = await myId(superApi);
    psql(`UPDATE platform.users SET email = '${ADMIN_EMAIL}' WHERE is_demo AND employee_code = 'DEMO-ADMIN' AND (email IS NULL OR btrim(email) = '')`);
    const setSuperEmail = psql(`UPDATE platform.users SET email = '${SUPER_EMAIL}' WHERE id = '${superId}' AND (email IS NULL OR btrim(email) = '') RETURNING id`) !== "";
    const superEmail = psql(`SELECT email FROM platform.users WHERE id = '${superId}'`).trim();
    const adminEmail = psql(`SELECT email FROM platform.users WHERE id = '${adminId}'`).trim();
    const inHouse = await report(employee, tag(info, "cr093-in-house")), outside = await report(employee, tag(info, "cr093-outside"));
    const dated = await report(employee, tag(info, "cr093-dated"));
    try {
      // started 3 days ago, no expected date (awaiting_date); the third one has a date → not in the reminder
      psql(`UPDATE repair.tickets SET work_by = 'in_house', assignee_id = '${superId}', holder_id = NULL, owner_admin_id = '${adminId}',
        assessed_at = now() - interval '3 days', expected_done_on = NULL WHERE id = '${inHouse.id}'`);
      psql(`UPDATE repair.tickets SET work_by = 'cpo', assignee_id = NULL, holder_id = NULL, owner_admin_id = '${adminId}',
        assessed_at = now() - interval '1 day', expected_done_on = NULL WHERE id = '${outside.id}'`);
      psql(`UPDATE repair.tickets SET work_by = 'in_house', assignee_id = '${superId}', owner_admin_id = '${adminId}', assessed_at = now(),
        expected_done_on = current_date + 3 WHERE id = '${dated.id}'`);

      const run = await maintenance(baseURL, true);
      expect(run.dateReminder).toBeGreaterThan(0);
      const tech = mailsFor(inHouse.ticketNo);
      const toTech = tech.find((m) => m[0] === superEmail);
      expect(toTech?.[1]).toBe("technician");
      expect(toTech?.[2].split(",")).toContain(adminEmail); // Admin ผู้ดูแล in CC
      expect(toTech?.[3]).toContain("เตือนงานรอประเมินงาน");
      expect(tech.some((m) => m[0] === adminEmail)).toBe(false); // the Admin is copied, not mailed separately for it
      const out = mailsFor(outside.ticketNo);
      expect(out.find((m) => m[0] === adminEmail)?.[1]).toBe("admin"); // CPO: no technician in the system → the Admin ผู้ดูแล
      expect(mailsFor(dated.ticketNo)).toHaveLength(0);
      expect(psql(`SELECT text_body FROM platform.email_outbox WHERE ref_type = 'repair.date_reminder' AND to_email = '${superEmail}'
        AND text_body LIKE '%${inHouse.ticketNo}%' ORDER BY created_at DESC LIMIT 1`)).toContain("รอประเมินงาน 3 วัน");
      // once a day
      expect((await maintenance(baseURL, false)).dateReminder).toBe(0);

      // settings: ผู้รับผิดชอบงาน off → the job goes to its Admin ผู้ดูแล
      await putRules(admin, { "date_reminder.technician": false });
      expect((await maintenance(baseURL, true)).dateReminder).toBeGreaterThan(0);
      const latest = mailsFor(inHouse.ticketNo)[0];
      expect(latest[0]).toBe(adminEmail);
      expect(latest[1]).toBe("admin");
    } finally {
      await putRules(admin, Object.fromEntries(OPTION_CELLS.map((k) => [k, true])));
      psql(`UPDATE repair.tickets SET status = 'closed', closed_reason = 'admin_closed', closed_at = now() WHERE id IN ('${inHouse.id}', '${outside.id}', '${dated.id}')`);
      if (setSuperEmail) psql(`UPDATE platform.users SET email = NULL WHERE id = '${superId}' AND email = '${SUPER_EMAIL}'`);
      await Promise.all([admin.dispose(), employee.dispose(), superApi.dispose()]);
    }
  });

  test("settings อีเมลแจ้งเตือน lists the row and previews the mail", async ({ baseURL }) => {
    const admin = await as("admin", baseURL);
    const res = await admin.get(`${SETTINGS}/email-rules/preview?group=date_reminder&relationship=technician`);
    expect(res.status(), await res.text()).toBe(200);
    expect((await res.json()).data.subject).toContain("เตือนงานรอประเมินงาน");
    expect((await admin.get(`${SETTINGS}/email-rules/preview?group=date_reminder&relationship=reporter`)).status()).toBe(400);
    await admin.dispose();
  });
});
