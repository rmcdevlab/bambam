import { expect, test } from "@playwright/test";
import stack from "../test-stack.cjs";
import { psql } from "../settings/people";
import { API, as, assess, confirm, report, resolve, tag, secondAdmin } from "./helpers";

// CR-063: every action that adds to a ticket's timeline queues one e-mail per recipient in platform.email_outbox, in
// the same transaction — including the report itself (the reporter gets a receipt). Recipients: reporter, followers,
// responsible technician(s), every Admin; never the person who acted (except that receipt). The e2e stack has no SMTP,
// so messages stay `pending`; this spec reads the outbox of the test database.

const MAIL = { employee: "employee@e2e.bambam.test", admin: "admin@e2e.bambam.test" };
type Mail = { to_email: string; recipient_role: string; topic: string; subject: string; html_body: string; text_body: string; status: string };

/** Messages about this ticket for the demo addresses, oldest first. */
function outbox(ticketId: string, topic?: string): Mail[] {
  const where = `ref_type = 'repair.ticket' AND ref_id = '${ticketId}' AND to_email LIKE '%@e2e.bambam.test'${topic ? ` AND topic = '${topic}'` : ""}`;
  return JSON.parse(psql(`SELECT coalesce(json_agg(m ORDER BY m.created_at, m.to_email), '[]')::text FROM (
    SELECT to_email, recipient_role, topic, subject, html_body, text_body, status, created_at FROM platform.email_outbox WHERE ${where}) m`) || "[]");
}
const to = (mails: Mail[]) => mails.map((m) => m.to_email).sort();

test.beforeAll(() => {
  // Demo users have no e-mail by default (D-005); give the three this spec uses one on the test database only.
  psql(`UPDATE platform.users SET email = CASE employee_code WHEN 'DEMO-EMPLOYEE' THEN '${MAIL.employee}' ELSE '${MAIL.admin}' END
    WHERE is_demo AND employee_code IN ('DEMO-EMPLOYEE', 'DEMO-ADMIN')`);
});

test("CR-078: sent / failed / expired mail older than 90 days is deleted by maintenance; newer mail stays", async ({ baseURL }, info) => {
  const ref = "00000000-0000-4000-8000-0000000c0780", kind = `e2e.cr078.${info.project.name}`; // one set per project (they run side by side)
  const row = (status: string, days: number) => `('${kind}', '${ref}', '${status}-${days}', 'cr078@e2e.bambam.test', 'test', 'cr078', '<p>x</p>', 'x',
    '${status}', now() - interval '${days} days', now() - interval '${days} days', now() - interval '${days} days')`;
  psql(`DELETE FROM platform.email_outbox WHERE ref_type = '${kind}'`);
  psql(`INSERT INTO platform.email_outbox (ref_type, ref_id, topic, to_email, recipient_role, subject, html_body, text_body, status, next_attempt_at, created_at, updated_at)
    VALUES ${[row("sent", 91), row("failed", 91), row("expired", 91), row("sent", 89)].join(", ")}`);
  const ctx = await (await import("@playwright/test")).request.newContext({ baseURL });
  try {
    for (let attempt = 0; ; attempt++) { // another spec's run may hold the maintenance lock
      const res = await ctx.post("/api/internal/maintenance", { headers: { authorization: `Bearer ${stack.apiEnv.APP_SESSION_SECRET}` } });
      expect(res.status(), await res.text()).toBe(200);
      if (!(await res.json()).data.skipped || attempt >= 20) break;
      await new Promise((r) => setTimeout(r, 500));
    }
  } finally { await ctx.dispose(); }
  expect(psql(`SELECT string_agg(topic, ',' ORDER BY topic) FROM platform.email_outbox WHERE ref_type = '${kind}'`)).toBe("sent-89");
  psql(`DELETE FROM platform.email_outbox WHERE ref_type = '${kind}'`);
});

test("AC1: report → receipt + Admin; each later step mails everyone involved except who acted", async ({ baseURL }, info) => {
  const employee = await as("employee", baseURL);
  const technician = await secondAdmin(baseURL); // CR-066: a second Admin works the job; the demo Admin still hears it
  const ticket = await report(employee, tag(info));

  // The report: a receipt for the reporter, "new job" for Admin; no technician holds it yet
  const created = outbox(ticket.id, "created");
  expect(to(created)).toEqual([MAIL.admin, MAIL.employee]);
  const receipt = created.find((m) => m.to_email === MAIL.employee)!;
  expect(receipt).toMatchObject({ recipient_role: "reporter", status: "pending", subject: `[BAMBAM] ${ticket.ticketNo} · ได้รับเรื่องแจ้งซ่อมของคุณแล้ว` });
  expect(receipt.html_body).toContain(`/repair/tickets/${ticket.id}`);
  expect(receipt.text_body).toContain("คุณได้รับอีเมลนี้เพราะเป็นผู้แจ้งของงานนี้");
  // Owner 2026-12-01: the plain layout with the app font — no images loaded from the web
  expect(receipt.html_body).toContain("family=Anuphan");
  expect(receipt.html_body).toContain('src="cid:bam-logo-white.png@bambam"'); // header logo, attached inline
  expect(receipt.html_body).not.toMatch(/src="https?:/);
  expect(created.find((m) => m.to_email === MAIL.admin)!.subject).toBe(`[BAMBAM] ${ticket.ticketNo} · มีงานแจ้งซ่อมใหม่`);

  // เริ่มดำเนินการ by the technician: the reporter and Admin hear it, the technician does not
  await assess(technician, ticket.id);
  const assessed = outbox(ticket.id, "assessed");
  expect(to(assessed)).toEqual([MAIL.admin, MAIL.employee]);
  // Staff-only facts (priority) reach Admin, not the reporter
  expect(assessed.find((m) => m.to_email === MAIL.admin)!.text_body).toContain("ความเร่งด่วน");
  expect(assessed.find((m) => m.to_email === MAIL.employee)!.text_body).not.toContain("ความเร่งด่วน");

  // A progress update: user text is escaped in the HTML
  const note = 'สั่งอะไหล่แล้ว <b>"ด่วน"</b> & รอของ';
  expect((await technician.post(`${API}/tickets/${ticket.id}/progress`, { data: { note, photoIds: [] } })).status()).toBe(200);
  const update = outbox(ticket.id, "progress_updated").find((m) => m.to_email === MAIL.employee)!;
  expect(update.subject).toBe(`[BAMBAM] ${ticket.ticketNo} · อัปเดตความคืบหน้า`);
  expect(update.text_body).toContain("อัปเดตความคืบหน้า");
  expect(update.html_body).toContain("สั่งอะไหล่แล้ว &lt;b&gt;&quot;ด่วน&quot;&lt;/b&gt; &amp; รอของ");
  expect(update.html_body).not.toContain("<b>\"ด่วน\"</b>");
  expect(update.text_body).toContain(note);

  // ซ่อมเสร็จ: the reporter is asked to rate
  await resolve(technician, ticket.id);
  expect(outbox(ticket.id, "resolved").find((m) => m.to_email === MAIL.employee)!.subject).toBe(`[BAMBAM] ${ticket.ticketNo} · ซ่อมเสร็จแล้ว รอคุณประเมินความพึงพอใจ`);

  // The reporter closes it: now the technician (holder) and Admin get it, the reporter does not
  await confirm(employee, ticket.id);
  const closed = outbox(ticket.id, "confirmed");
  // CR-066: the worker is the sample Admin EMP0122 (an @example.co.th address, outside this outbox filter)
  expect(to(closed)).toEqual([MAIL.admin]);
  expect(closed.find((m) => m.to_email === MAIL.admin)!.recipient_role).toBe("admin");
});

test("AC2: a validation error queues nothing; one action = one mail per person", async ({ baseURL }, info) => {
  const employee = await as("employee", baseURL);
  const technician = await secondAdmin(baseURL); // CR-066: a second Admin works the job; the demo Admin still hears it
  const ticket = await report(employee, tag(info));
  await assess(technician, ticket.id);
  const before = outbox(ticket.id).length;
  const bad = await technician.post(`${API}/tickets/${ticket.id}/progress`, { data: { note: "", photoIds: [] } });
  expect(bad.status()).toBe(400);
  expect(outbox(ticket.id)).toHaveLength(before);

  // A date move with a new repairer writes two events but sends one mail per person
  await assess(technician, ticket.id, { on: new Date(Date.now() + 7 * 3600_000 + 2 * 86_400_000).toISOString().slice(0, 10), reason: "รอของ" });
  const cpo = await technician.post(`${API}/tickets/${ticket.id}/assess`, { data: { expectedDoneOn: new Date(Date.now() + 7 * 3600_000 + 3 * 86_400_000).toISOString().slice(0, 10), workBy: "cpo", reason: "ส่งจัดหาผ่าน CPO" } });
  expect(cpo.status(), await cpo.text()).toBe(200);
  const both = outbox(ticket.id, "assessment_changed,repairer_changed");
  expect(to(both)).toEqual([MAIL.admin, MAIL.employee]);
  expect(both[0].text_body).toContain("เลื่อนวันเสร็จ");
  expect(both[0].text_body).toContain("เปลี่ยนผู้ซ่อม");

  // tidy up: name the repairer, finish and close
  expect((await technician.post(`${API}/tickets/${ticket.id}/repairer`, { data: { workBy: "in_house", assigneeId: (await (await technician.get("/api/v1/me")).json()).data.id } })).status()).toBe(200);
  await resolve(technician, ticket.id);
  await confirm(employee, ticket.id);
});
