import { writeFileSync } from "node:fs";
import { expect, test, type APIRequestContext } from "@playwright/test";
import stack from "../test-stack.cjs";
import { person, psql, upsertPerson } from "../settings/people";
import { API, as, assess, auth, confirmPopup, myId, PNG, report, resolve, confirm, tag } from "./helpers";

// CR-065 (F32): โยกงาน with an accept step + Admin ผู้ดูแลหมวด. The demo Admin moves a ticket to a second Admin
// (the sample Admin EMP0122 ชไมพร — no extra Admin, so S25 still counts 2) who accepts with a confirm, or declines with a reason; the sender cancels; closing
// cancels. S11 รอคุณรับ. Transfers are staff only and mail only the other Admin. Category Admins: saving mails the
// added / removed Admins and narrows the ticket e-mail. The e2e stack has no SMTP: messages stay in the outbox.
// Messages are matched by user id and Admin-side role (F21-cr063-email sets the demo addresses in parallel).

const SECOND = person("EMP0122");
const NAME = /ชไมพร รัตนพันธ์/;
type Mail = { to_user_id: string; recipient_role: string; topic: string; subject: string; text_body: string };

/** The Admin-side messages about `refId` (ticket or category), oldest first. */
function outbox(refId: string, topic?: string): Mail[] {
  return JSON.parse(psql(`SELECT coalesce(json_agg(m ORDER BY m.created_at, m.to_user_id), '[]')::text FROM (
    SELECT to_user_id, recipient_role, topic, subject, text_body, created_at FROM platform.email_outbox
    WHERE ref_id = '${refId}' AND recipient_role IN ('admin', 'transfer', 'category_admin')${topic ? ` AND topic = '${topic}'` : ""}) m`) || "[]");
}
const to = (mails: Mail[]) => mails.map((m) => m.to_user_id);

let second: APIRequestContext;
let secondId: string;
let adminId: string;

test.beforeAll(async ({ baseURL }) => {
  upsertPerson(SECOND, "admin", false); // keeps its sample role; sample people have an @example.co.th address
  psql(`UPDATE platform.users SET email = 'admin@e2e.bambam.test' WHERE employee_code = 'DEMO-ADMIN' AND email IS NULL;`);
  const state = { cookies: [{ name: "bam_session", value: stack.sessionToken(`code:${SECOND.code}`), domain: "localhost", path: "/", expires: Math.floor(Date.now() / 1000) + 3600, httpOnly: true, secure: true, sameSite: "Lax" as const }], origins: [] };
  writeFileSync(auth("cr065-second"), JSON.stringify(state));
  second = await as("cr065-second", baseURL);
  secondId = await myId(second);
  adminId = await myId(await as("admin", baseURL));
});

async function move(api: APIRequestContext, ticketId: string, toUserId: string, reason = "งานแอร์อยู่ในหมวดที่คุณดูแล") {
  return api.post(`${API}/tickets/${ticketId}/transfer`, { data: { toUserId, reason } });
}

test.describe("API", () => {
  test("AC1: move → pending → accept: owner Admin, staff-only timeline, e-mail to the other Admin only", async ({ baseURL }, info) => {
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL), technician = await as("admin", baseURL);
    const lead = await as("housekeeper_lead", baseURL); // CR-066: no technician role — a lead is the non-Admin here
    const ticket = await report(employee, tag(info));

    // #39 lists the second Admin, never the caller
    const targets = (await (await admin.get(`${API}/admins?ticketId=${ticket.id}`)).json()).data as { id: string }[];
    expect(targets.some((t) => t.id === secondId)).toBe(true);
    expect(targets.some((t) => t.id === adminId)).toBe(false);

    // validation and the target rules
    expect((await (await admin.post(`${API}/tickets/${ticket.id}/transfer`, { data: { toUserId: secondId, reason: " " } })).json()).error.fields).toMatchObject({ reason: "REQUIRED" });
    const self = await move(admin, ticket.id, adminId);
    expect([self.status(), (await self.json()).error.code]).toEqual([422, "TRANSFER_TARGET_INVALID"]);
    const notAdmin = await move(admin, ticket.id, await myId(lead));
    expect([notAdmin.status(), (await notAdmin.json()).error.code]).toEqual([422, "TRANSFER_TARGET_INVALID"]);
    // other roles cannot move a job
    expect((await move(lead, ticket.id, secondId)).status()).toBe(403);

    const sent = await move(admin, ticket.id, secondId);
    expect(sent.status(), await sent.text()).toBe(200);
    const pending = (await sent.json()).data;
    expect(pending.pendingTransfer).toMatchObject({ to: { id: secondId }, reason: "งานแอร์อยู่ในหมวดที่คุณดูแล" });
    expect(pending.allowedActions).toContain("cancel_transfer");
    expect(pending.allowedActions).not.toContain("transfer");
    // one pending move per ticket
    const again = await move(admin, ticket.id, secondId);
    expect([again.status(), (await again.json()).error.code]).toEqual([409, "TRANSFER_PENDING"]);
    // only the receiver accepts
    const wrong = await admin.post(`${API}/tickets/${ticket.id}/transfer/accept`);
    expect([wrong.status(), (await wrong.json()).error.code]).toEqual([403, "NOT_TRANSFER_TARGET"]);

    // the receiver: in รอคุณรับ (#6 / #7), may accept or decline
    const list = (await (await second.get(`${API}/tickets?scope=all&transfer=to_me&pageSize=100`)).json()).data as { id: string }[];
    expect(list.some((t) => t.id === ticket.id)).toBe(true);
    expect((await (await second.get(`${API}/tickets/counts?scope=all`)).json()).data.transferToMe).toBeGreaterThanOrEqual(1);
    const mine = (await (await second.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(mine.allowedActions).toEqual(expect.arrayContaining(["accept_transfer", "decline_transfer"]));

    const accepted = await second.post(`${API}/tickets/${ticket.id}/transfer/accept`);
    expect(accepted.status(), await accepted.text()).toBe(200);
    const after = (await accepted.json()).data;
    expect(after.pendingTransfer).toBeNull();
    expect(after.ownerAdmin).toMatchObject({ kind: "owner", admins: [{ id: secondId }] });
    expect(after.timeline.map((e: { type: string }) => e.type)).toEqual(expect.arrayContaining(["transfer_requested", "transfer_accepted"]));
    // decided: nothing to accept any more
    const late = await second.post(`${API}/tickets/${ticket.id}/transfer/accept`);
    expect([late.status(), (await late.json()).error.code]).toEqual([409, "TRANSFER_NOT_PENDING"]);

    // staff only: the reporter sees no transfer events
    const reporterView = (await (await employee.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(reporterView.timeline.some((e: { type: string }) => e.type.startsWith("transfer_"))).toBe(false);
    expect(reporterView.ownerAdmin ?? null).toBeNull();

    // e-mail: request → receiver, accept → sender; nobody else
    expect(to(outbox(ticket.id, "transfer_requested"))).toEqual([secondId]);
    expect(outbox(ticket.id, "transfer_requested")[0].subject).toBe(`[BAMBAM] ${ticket.ticketNo} · มีงานโยกมาให้คุณ`);
    expect(to(outbox(ticket.id, "transfer_accepted"))).toEqual([adminId]);

    // CR-083: the job is the receiver's now — the demo Admin may no longer start it (S07: no เริ่มดำเนินการ, #9 → 403)
    const blocked = (await (await technician.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(blocked.allowedActions).not.toContain("assess");
    expect(blocked.blockedActions).toMatchObject({ assess: "NOT_ADMIN_OWNER" });
    const refused = await technician.post(`${API}/tickets/${ticket.id}/assess`, { data: { expectedDoneOn: null, undatedReason: "x", workBy: "cpo" } });
    expect([refused.status(), (await refused.json()).error.code]).toEqual([403, "NOT_ADMIN_OWNER"]);
    // BR-F06-5: later ticket e-mail goes to the owner Admin only (not the demo Admin); Superadmin works every job (CR-083)
    await assess(await as("super_admin", baseURL), ticket.id);
    const assessed = outbox(ticket.id, "assessed");
    expect(to(assessed)).toEqual([secondId]);
    expect(assessed[0].text_body).toContain("Admin ผู้ดูแลงานนี้");
  });

  test("AC2: decline with a reason, cancel by the sender, closing cancels — no owner change", async ({ baseURL }, info) => {
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL), technician = await as("admin", baseURL);
    const ticket = await report(employee, tag(info));

    expect((await move(admin, ticket.id, secondId)).status()).toBe(200);
    const noReason = await second.post(`${API}/tickets/${ticket.id}/transfer/decline`, { data: { reason: "" } });
    expect((await noReason.json()).error.fields).toMatchObject({ reason: "REQUIRED" });
    const declined = await second.post(`${API}/tickets/${ticket.id}/transfer/decline`, { data: { reason: "หมวดนี้ไม่ได้อยู่ในความดูแลของฉัน" } });
    expect(declined.status(), await declined.text()).toBe(200);
    expect((await declined.json()).data.ownerAdmin.kind).not.toBe("owner");
    expect(to(outbox(ticket.id, "transfer_declined"))).toEqual([adminId]);

    // the sender cancels; only the sender may
    expect((await move(admin, ticket.id, secondId)).status()).toBe(200);
    const notSender = await second.post(`${API}/tickets/${ticket.id}/transfer/cancel`);
    expect([notSender.status(), (await notSender.json()).error.code]).toEqual([403, "NOT_TRANSFER_SENDER"]);
    expect((await admin.post(`${API}/tickets/${ticket.id}/transfer/cancel`)).status()).toBe(200);
    expect(to(outbox(ticket.id, "transfer_cancelled"))).toEqual([secondId]);

    // BR-F08B-2: closing (here: the reporter's rating) cancels a waiting move, without e-mail
    expect((await move(admin, ticket.id, secondId)).status()).toBe(200);
    await assess(technician, ticket.id);
    await resolve(technician, ticket.id);
    await confirm(employee, ticket.id);
    const closed = (await (await admin.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(closed.pendingTransfer).toBeNull();
    const auto = closed.timeline.find((e: { type: string; data: { auto?: boolean } }) => e.type === "transfer_cancelled" && e.data.auto);
    expect(auto).toBeTruthy();
    expect(outbox(ticket.id, "transfer_cancelled").length).toBe(1); // only the sender's earlier cancel
    // nothing can be moved once closed
    const onClosed = await move(admin, ticket.id, secondId);
    expect([onClosed.status(), (await onClosed.json()).error.code]).toEqual([409, "TICKET_CLOSED"]);
  });
});

// CR-084: โยกงานมาที่ตัวเอง — at once, no accept step; the previous Admin ผู้ดูแล is mailed and stops getting the ticket mail.
test.describe("CR-084 take", () => {
  test("AC6 API: take → owner at once, transfer_taken (staff only), mail to the previous owner; rules", async ({ baseURL }, info) => {
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL), lead = await as("housekeeper_lead", baseURL);
    const ticket = await report(employee, tag(info));
    expect((await (await admin.get(`${API}/tickets/${ticket.id}`)).json()).data.allowedActions).toContain("take_transfer");
    // only Admins (`repair.ticket.transfer`)
    expect((await lead.post(`${API}/tickets/${ticket.id}/transfer/take`, { data: {} })).status()).toBe(403);
    expect((await (await admin.post(`${API}/tickets/${ticket.id}/transfer/take`, { data: { reason: "x".repeat(501) } })).json()).error.fields).toMatchObject({ reason: "TOO_LONG" });

    // the demo Admin takes it first (no note), then the second Admin takes it from them (with a note)
    const first = await admin.post(`${API}/tickets/${ticket.id}/transfer/take`, { data: {} });
    expect(first.status(), await first.text()).toBe(200);
    const mineNow = (await first.json()).data;
    expect(mineNow.ownerAdmin).toMatchObject({ kind: "owner", admins: [{ id: adminId }] });
    expect(mineNow.allowedActions).not.toContain("take_transfer"); // already its only Admin ผู้ดูแล
    expect(mineNow.pendingTransfer ?? null).toBeNull();
    const twice = await admin.post(`${API}/tickets/${ticket.id}/transfer/take`, { data: {} });
    expect([twice.status(), (await twice.json()).error.code]).toEqual([409, "ALREADY_ADMIN_OWNER"]);

    const taken = await second.post(`${API}/tickets/${ticket.id}/transfer/take`, { data: { reason: "อยู่ในพื้นที่ที่ฉันดูแล" } });
    expect(taken.status(), await taken.text()).toBe(200);
    const detail = (await taken.json()).data;
    expect(detail.ownerAdmin).toMatchObject({ kind: "owner", admins: [{ id: secondId }] });
    const line = (detail.timeline as { type: string; note: string | null; data: { from?: { id: string }[]; to?: { id: string } } }[]).find((e) => e.type === "transfer_taken" && e.data.to?.id === secondId)!;
    expect(line.note).toBe("อยู่ในพื้นที่ที่ฉันดูแล");
    expect(line.data.from?.map((p) => p.id)).toEqual([adminId]);
    // staff only
    expect(((await (await employee.get(`${API}/tickets/${ticket.id}`)).json()).data.timeline as { type: string }[]).some((e) => e.type === "transfer_taken")).toBe(false);
    // mail: the previous owner only (not the one who took it)
    const mails = outbox(ticket.id, "transfer_taken");
    expect(to(mails)).toContain(adminId);
    expect(to(mails.filter((m) => m.text_body.includes("อยู่ในพื้นที่ที่ฉันดูแล")))).not.toContain(secondId);
    expect(mails.find((m) => m.to_user_id === adminId)!.subject).toContain("Admin รับงานของคุณไปดูแลเอง");

    // the ticket mail now goes to the new owner Admin, not the previous one
    await assess(second, ticket.id);
    const after = outbox(ticket.id, "assessed").filter((m) => m.recipient_role === "admin");
    expect(to(after)).not.toContain(adminId);

    // a waiting move must be settled first
    expect((await move(second, ticket.id, adminId)).status()).toBe(200);
    const blocked = await admin.post(`${API}/tickets/${ticket.id}/transfer/take`, { data: {} });
    expect([blocked.status(), (await blocked.json()).error.code]).toEqual([409, "TRANSFER_PENDING"]);
    expect((await second.post(`${API}/tickets/${ticket.id}/transfer/cancel`)).status()).toBe(200);
  });

  test("AC7 S07: โยกงาน → โยกมาที่ฉัน → confirm; the option is greyed once it is mine", async ({ browser, baseURL }, info) => {
    const employee = await as("employee", baseURL);
    const ticket = await report(employee, tag(info));
    const page = await (await browser.newContext({ storageState: auth("cr065-second") })).newPage();
    await page.goto(`/repair/tickets/${ticket.id}`);
    await page.getByRole("button", { name: "โยกงาน", exact: true }).click();
    await page.getByRole("menuitem", { name: /โยกมาที่ฉัน/ }).click();
    const dialog = page.getByRole("dialog", { name: "โยกงานมาที่คุณ" });
    await expect(dialog).toContainText("ผู้ดูแลใหม่");
    await dialog.getByLabel(/หมายเหตุ/).fill("รับไปดูเอง");
    await dialog.getByRole("button", { name: "โยกมาที่ฉัน" }).click();
    await expect(page.getByText(`คุณเป็น Admin ผู้ดูแลงาน ${ticket.ticketNo} แล้ว`)).toBeVisible();
    await expect(page.getByText(/รับงานมาดูแลเอง/).first()).toBeVisible();
    await page.getByRole("button", { name: "โยกงาน", exact: true }).click();
    await expect(page.getByRole("menuitem", { name: /โยกมาที่ฉัน/ })).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("menuitem", { name: /โยกมาที่ฉัน/ })).toContainText("คุณเป็น Admin ผู้ดูแลงานนี้อยู่แล้ว");
  });
});

test.describe("S07 / S11", () => {
  test("AC3: the sender moves from S07, the receiver accepts on S11 after the confirm", async ({ browser, baseURL }, info) => {
    test.slow();
    const employee = await as("employee", baseURL);
    const ticket = await report(employee, tag(info));

    const senderPage = await (await browser.newContext({ storageState: auth("admin") })).newPage();
    await senderPage.goto(`/repair/tickets/${ticket.id}`);
    await senderPage.getByRole("button", { name: "โยกงาน", exact: true }).click();
    await senderPage.getByRole("menuitem", { name: /โยกให้ Admin คนอื่น/ }).click(); // CR-084: the button opens a menu
    const dialog = senderPage.getByRole("dialog");
    await dialog.getByRole("radio", { name: NAME }).check();
    await dialog.getByLabel("เหตุผล").fill("ช่วยดูแลงานนี้ต่อ");
    await dialog.getByRole("button", { name: "โยกงาน", exact: true }).click();
    await confirmPopup(senderPage, "โยกงาน");
    await expect(senderPage.getByText("รอ ชไมพร รัตนพันธ์ รับงาน").first()).toBeVisible();
    await expect(senderPage.getByRole("button", { name: "ยกเลิกการโยก" })).toBeVisible();

    const page = await (await browser.newContext({ storageState: auth("cr065-second") })).newPage();
    await page.goto(`/repair/admin/queue?view=transfer&q=${ticket.ticketNo}`);
    const row = page.locator("tr, li").filter({ hasText: ticket.ticketNo }).filter({ visible: true });
    await expect(row).toContainText("ช่วยดูแลงานนี้ต่อ");
    await row.getByRole("button", { name: `รับงาน ${ticket.ticketNo}`, exact: true }).click();
    await confirmPopup(page, "ยืนยันรับงาน");
    await expect(page.getByText("รับงานแล้ว คุณเป็นผู้ดูแลงานนี้")).toBeVisible();
    await expect(row).toHaveCount(0);

    // S07 for the new owner: info fact + timeline line; no latest-update card in the band (owner 2026-12-01)
    await page.goto(`/repair/tickets/${ticket.id}`);
    await expect(page.getByText("ชไมพร รัตนพันธ์ เป็น Admin ผู้ดูแลงาน").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "โยกงาน", exact: true })).toBeVisible();
  });

  test("AC4: the receiver declines from the S07 strip", async ({ browser, baseURL }, info) => {
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL);
    const ticket = await report(employee, tag(info));
    expect((await move(admin, ticket.id, secondId, "ลองโยกจากหน้าเว็บ")).status()).toBe(200);
    const page = await (await browser.newContext({ storageState: auth("cr065-second") })).newPage();
    await page.goto(`/repair/tickets/${ticket.id}`);
    const strip = page.getByRole("region", { name: /โยกงานนี้มาให้คุณ/ });
    await expect(strip).toContainText("ลองโยกจากหน้าเว็บ");
    await strip.getByRole("button", { name: "ไม่รับ" }).click();
    await page.getByLabel("เหตุผลที่ไม่รับ").fill("ไม่ใช่หมวดของฉัน");
    await page.getByRole("button", { name: "ไม่รับงาน" }).click();
    await expect(page.getByText(/ไม่รับงานแล้ว แจ้ง .* ทางอีเมลแล้ว/)).toBeVisible();
    await expect(page.getByRole("region", { name: /โยกงานนี้มาให้คุณ/ })).toHaveCount(0);
  });

  test("AC8 (CR-085): S11 จัดการงาน keeps its slots while a move waits; รอคุณรับ strip", async ({ browser, baseURL }, info) => {
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL);
    const ticket = await report(employee, tag(info));
    const page = await (await browser.newContext({ storageState: auth("admin") })).newPage();
    await page.goto(`/repair/admin/queue?q=${ticket.ticketNo}`);
    const group = page.getByRole("group", { name: `จัดการงาน ${ticket.ticketNo}` }).filter({ visible: true });
    const close = group.getByRole("button", { name: `ปิดงาน ${ticket.ticketNo}` });
    const open = group.getByRole("link", { name: `ดูงาน ${ticket.ticketNo}` });
    await expect(group.getByRole("button", { name: `โยกงาน ${ticket.ticketNo}` })).toBeVisible({ timeout: 15_000 });
    const before = [await close.boundingBox(), await open.boundingBox()];

    // the sender's move waits: the first slot turns into รอ … รับ (cancel), ปิดงาน / ดูงาน do not move
    expect((await move(admin, ticket.id, secondId, "ช่วยดูแลต่อ")).status()).toBe(200);
    await page.reload();
    const waiting = group.getByRole("button", { name: /ยกเลิกการโยกงาน .* \(รอ ชไมพร รัตนพันธ์ รับงาน\)/ });
    await expect(waiting).toBeVisible({ timeout: 15_000 });
    const after = [await close.boundingBox(), await open.boundingBox()];
    for (const i of [0, 1]) {
      expect(Math.abs(after[i]!.x - before[i]!.x)).toBeLessThan(1);
      expect(Math.abs(after[i]!.y - before[i]!.y) < 40).toBe(true); // same row (the caption may add a line)
    }
    await waiting.click();
    await confirmPopup(page, "ยกเลิกการโยก");
    await expect(page.getByText("ยกเลิกการโยกงานแล้ว")).toBeVisible();
    await expect(group.getByRole("button", { name: `โยกงาน ${ticket.ticketNo}` })).toBeVisible();

    // a move to me: the slot offers รับงาน / ไม่รับ, and the strip opens the รอคุณรับ view
    expect((await move(second, ticket.id, adminId, "ฝากรับงานนี้")).status()).toBe(200);
    try {
      await page.reload();
      await group.getByRole("button", { name: /ชไมพร รัตนพันธ์ โยกงาน .* มาให้คุณ/ }).click();
      await expect(page.getByRole("menuitem", { name: "รับงาน" })).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "ดูงานที่รอคุณรับ" }).click();
      await expect(page).toHaveURL(/[?&]view=transfer/);
      await expect(page.getByRole("group", { name: "สถานะ" })).toHaveCount(0);
      await expect(group.getByRole("button", { name: `รับงาน ${ticket.ticketNo}`, exact: true })).toBeVisible();
      await page.getByRole("button", { name: "กลับไปดูงานทั้งหมด" }).click();
      await expect(page).not.toHaveURL(/view=transfer/);
    } finally {
      await second.post(`${API}/tickets/${ticket.id}/transfer/cancel`);
    }
  });
});

test.describe("Admin ผู้ดูแลหมวด", () => {
  test.use({ storageState: auth("admin") });

  test("AC5: S22 save mails added / removed Admins (not the actor), audits, and narrows the ticket e-mail", async ({ page, baseURL }, info) => {
    test.slow();
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL);
    // a category of its own, so other specs keep the every-Admin e-mail on ระบบปรับอากาศ
    const buildings = (await (await admin.get(`${API}/buildings`)).json()).data as { name: string; buildingType: { id: string } | null; floors: { id: string; name: string; rooms: { id: string; name: string }[] }[]; id: string }[];
    const building = buildings.find((b) => b.name === "อาคาร 1")!;
    const name = `CR065 ${Date.now().toString(36)}`;
    const created = await admin.post("/api/v1/settings/categories", { data: { name, icon: "wrench", defaultPriority: "medium", buildingTypeIds: [building.buildingType!.id] } });
    expect(created.status(), await created.text()).toBe(201);
    const category = (await created.json()).data as { id: string };
    const symptom = (await (await admin.post(`/api/v1/settings/categories/${category.id}/symptoms`, { data: { name: "ทดสอบโยกงาน" } })).json()).data as { id: string };
    try {
      // S22: add the second Admin through the dialog
      await page.goto(`/settings/categories/${category.id}`);
      const section = page.getByTestId("category-admins").filter({ visible: true });
      await expect(section).toContainText("ยังไม่มี Admin ผู้ดูแล");
      await section.getByRole("button", { name: "แก้ไข" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("Admin ที่ถูกเพิ่มหรือนำออกจะได้รับอีเมลแจ้ง");
      await dialog.getByRole("checkbox", { name: NAME }).check();
      await dialog.getByRole("button", { name: "บันทึก" }).click();
      await expect(page.getByText("บันทึก Admin ผู้ดูแลแล้ว")).toBeVisible();
      await expect(section).toContainText("ชไมพร รัตนพันธ์");
      const added = outbox(category.id, "category_admins_changed");
      expect(to(added)).toEqual([secondId]);
      expect(added[0].subject).toBe(`[BAMBAM] หมวดงาน ${name} · คุณได้รับมอบหมายให้ดูแลหมวดนี้`);

      // a ticket in this category: Admin e-mail goes to the category Admin only
      const floor = building.floors.find((f) => f.name === "4")!, room = floor.rooms.find((r) => r.name === "อ.1 ห้อง 401")!;
      const photo = await employee.post(`${API}/photos`, { multipart: { file: { name: "p.png", mimeType: "image/png", buffer: PNG } } });
      const res = await employee.post(`${API}/tickets`, { data: { categoryId: category.id, symptomIds: [symptom.id], buildingId: building.id, floorId: floor.id, roomId: room.id,
        locationDetail: tag(info), photoIds: [(await photo.json()).data.id], teamHandled: null } });
      expect(res.status(), await res.text()).toBe(201);
      const ticket = (await res.json()).data as { id: string };
      expect(to(outbox(ticket.id, "created"))).toEqual([secondId]);
      expect((await (await admin.get(`${API}/tickets/${ticket.id}`)).json()).data.ownerAdmin).toMatchObject({ kind: "category", admins: [{ id: secondId }] });

      // remove them again (API): the removed Admin hears it; the audit has the change
      const saved = await admin.put(`/api/v1/settings/categories/${category.id}/admins`, { data: { userIds: [] } });
      expect(saved.status(), await saved.text()).toBe(200);
      const all = outbox(category.id, "category_admins_changed");
      expect(all.length).toBe(2);
      expect(all[1].subject).toBe(`[BAMBAM] หมวดงาน ${name} · คุณไม่ได้ดูแลหมวดนี้แล้ว`);
      const audit = psql(`SELECT count(*) FROM platform.audit_log WHERE action = 'category_admins_change' AND target_id = '${category.id}'`);
      expect(audit).toBe("2");
      // non-Admins cannot be picked
      const bad = await admin.put(`/api/v1/settings/categories/${category.id}/admins`, { data: { userIds: [await myId(employee)] } });
      expect([bad.status(), (await bad.json()).error.code]).toEqual([422, "ADMIN_INVALID"]);
    } finally {
      await admin.patch(`/api/v1/settings/categories/${category.id}`, { data: { isActive: false, updatedAt: (await (await admin.get("/api/v1/settings/categories")).json()).data.find((c: { id: string }) => c.id === category.id).updatedAt } });
    }
  });
});
