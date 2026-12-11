import { expect, test, type APIRequestContext } from "@playwright/test";
import { psql } from "../settings/people";
import { API, as, attachPhoto, attachVia, auth, confirmPopup, fillPlace, placeIds, postTicket, submitReady, tag, uploadPhoto } from "./helpers";

// CR-079 (owner 2026-12-09): a team lead may open the team job first (เปิดเคสไว้ก่อน → `team_working`) and close it
// later on S07 (ปิดงานทีม: what the team did + after photos) — the lead who opened it or an Admin. While open it never
// reaches the technician (no queue, no เริ่มดำเนินการ, no โยกงาน) but can still be forwarded (F05). Real API.

type Detail = { id: string; ticketNo: string; status: string; step: string; closedReason: string | null; allowedActions: string[]; timeline: { type: string; note: string | null; photos: unknown[] }[] };

async function openTeamJob(lead: APIRequestContext, spot: string): Promise<Detail> {
  const ids = await placeIds(lead);
  const res = await lead.post(`${API}/tickets`, {
    data: { categoryId: ids.categoryId, symptomIds: [ids.symptomId], buildingId: ids.buildingId, floorId: ids.floorId, roomId: ids.roomId,
      locationDetail: spot, photoIds: [await uploadPhoto(lead)], teamHandled: { mode: "open" } },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()).data;
}

const detail = async (api: APIRequestContext, id: string): Promise<Detail> => (await (await api.get(`${API}/tickets/${id}`)).json()).data;

type Mail = { to_email: string; recipient_role: string; topic: string; cc: number };
/** Every queued message about this ticket (any address), with its CC count. */
const outbox = (ticketId: string): Mail[] => JSON.parse(psql(`SELECT coalesce(json_agg(m ORDER BY m.topic, m.to_email), '[]')::text FROM (
  SELECT to_email, recipient_role, topic, cardinality(cc_emails) AS cc FROM platform.email_outbox WHERE ref_type = 'repair.ticket' AND ref_id = '${ticketId}') m`) || "[]");

test.describe("housekeeper lead", () => {
  test.use({ storageState: auth("housekeeper_lead") });

  test("S03 เปิดเคสไว้ก่อน → team_working (not at the technician) → ทีมแก้เอง tab → S07 ปิดงานทีม", async ({ page, baseURL }, info) => {
    test.slow(); // first visits compile on `next dev`
    await fillPlace(page, tag(info), "/repair/new?mode=team");
    await attachPhoto(page);
    await page.getByRole("radio", { name: "เปิดเคสไว้ก่อน" }).click();
    // what the team did + after photos move to the close step
    await expect(page.getByLabel("สิ่งที่ทีมทำ")).toBeHidden();
    await submitReady(page, "ยืนยันเปิดเคส");
    await confirmPopup(page, "เปิดเคส");
    await expect(page).toHaveURL(/\/repair\/new\/done\?id=/, { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "เปิดเคสงานทีมแล้ว" })).toBeVisible();

    const id = new URL(page.url()).searchParams.get("id")!;
    const lead = await as("housekeeper_lead", baseURL);
    const d = await detail(lead, id);
    expect(d).toMatchObject({ status: "team_working", step: "team_working", closedReason: null });
    expect(d.allowedActions).toEqual(expect.arrayContaining(["team_close", "handover"]));
    expect(d.timeline.map((e) => e.type)).toEqual(["created"]);

    // never in the technician's lists
    const technician = await as("admin", baseURL); // CR-066: no technician role — the Admin does technician work
    for (const q of ["status=in_progress", "step=awaiting_assessment", "step=in_repair,reworking"]) {
      const list = (await (await technician.get(`${API}/tickets?scope=all&${q}&q=${d.ticketNo}`)).json()).data;
      expect(list, q).toHaveLength(0);
    }

    // the lead finds it under ทีมแก้เอง (#35 team=true)
    await page.goto(`/repair/my?scope=team&q=${d.ticketNo}`);
    const row = page.locator("tr, li").filter({ hasText: d.ticketNo }).filter({ visible: true }).first();
    await expect(row).toContainText("ทีมกำลังแก้ไข");

    // S07: ปิดงานทีม needs the note and an after photo
    await page.goto(`/repair/tickets/${id}`);
    await expect(page.getByRole("heading", { name: "ทีมกำลังแก้ไขงานนี้" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "ปิดงานทีม" }).click();
    const dialog = page.getByRole("dialog", { name: "ปิดงานทีม" });
    await dialog.getByRole("button", { name: "ปิดงานทีม" }).click();
    await expect(dialog.getByText("กรุณาบอกสิ่งที่ทีมทำ")).toBeVisible();
    await dialog.getByLabel(/สิ่งที่ทีมทำ/).fill("เช็ดพื้นและวางป้ายระวังลื่นแล้ว");
    await dialog.getByRole("button", { name: "ปิดงานทีม" }).click();
    await expect(dialog.getByText("แนบรูปหลังทำอย่างน้อย 1 รูป")).toBeVisible();
    await attachVia(page, dialog.locator("input[type=file]").first());
    await dialog.getByRole("button", { name: "ปิดงานทีม" }).click();
    await confirmPopup(page, "ปิดงาน");
    await expect(page.getByText("ปิดงานทีมแล้ว").first()).toBeVisible({ timeout: 15_000 });

    const closed = await detail(lead, id);
    expect(closed).toMatchObject({ status: "closed", step: "closed", closedReason: "team_handled" });
    expect(closed.timeline[0]).toMatchObject({ type: "team_handled", note: "เช็ดพื้นและวางป้ายระวังลื่นแล้ว" });
    expect(closed.timeline[0].photos).toHaveLength(1);
    expect(closed.allowedActions).toContain("handover");
    expect(closed.allowedActions).not.toContain("team_close");

    // Owner 2026-12-11: ผลการซ่อม shows the team's note and its after photo under หลังซ่อม.
    await page.reload();
    await page.getByRole("tab", { name: "ผลการซ่อม" }).click();
    const result = page.getByRole("tabpanel", { name: "ผลการซ่อม" });
    await expect(result.getByText("สิ่งที่ทีมดำเนินการ")).toBeVisible();
    await expect(result.getByText("เช็ดพื้นและวางป้ายระวังลื่นแล้ว")).toBeVisible();
    await expect(result.getByText("จากทีม")).toBeVisible();
    await expect(result.getByRole("button", { name: /^ขยายรูปหลังซ่อม 1 จาก 1/ })).toBeVisible();
  });
});

test.describe("e-mail", () => {
  test("owner 2026-12-09: a team job mails nobody responsible (no technician, Admin or CC) — only the opener's receipt", async ({ baseURL }, info) => {
    const lead = await as("housekeeper_lead", baseURL), admin = await as("admin", baseURL);
    const me = (await (await lead.get("/api/v1/me")).json()).data as { id: string };
    const mail = `cr079-lead-${info.project.name}@e2e.bambam.test`.toLowerCase();
    const before = psql(`SELECT coalesce(email, '') FROM platform.users WHERE id = '${me.id}'`);
    psql(`UPDATE platform.users SET email = '${mail}' WHERE id = '${me.id}'`);
    try {
      // control: a normal report from the same lead and place still reaches the Admin ผู้ดูแล
      const normal = await postTicket(lead, tag(info));
      expect(normal.status(), await normal.text()).toBe(201);
      expect(outbox((await normal.json()).data.id).some((m) => m.recipient_role === "admin")).toBe(true);

      // open → close later: nothing to an Admin / technician, no CC; the opener gets the receipt of the report
      const job = await openTeamJob(lead, tag(info));
      const closed = await admin.post(`${API}/tickets/${job.id}/team-close`, { data: { note: "ทีมเช็ดเรียบร้อย", photoIds: [await uploadPhoto(admin)] } });
      expect(closed.status(), await closed.text()).toBe(200);
      const mails = outbox(job.id);
      expect(mails.filter((m) => m.recipient_role !== "reporter" && m.recipient_role !== "subscriber")).toEqual([]);
      expect(mails.filter((m) => m.cc > 0)).toEqual([]);
      expect(mails.filter((m) => m.to_email === mail).map((m) => m.topic)).toContain("created");

      // ปิดงานเลย (close at once): the same
      const ids = await placeIds(lead);
      const now = await lead.post(`${API}/tickets`, { data: { categoryId: ids.categoryId, symptomIds: [ids.symptomId], buildingId: ids.buildingId, floorId: ids.floorId,
        roomId: ids.roomId, locationDetail: tag(info), photoIds: [await uploadPhoto(lead)], teamHandled: { note: "แก้แล้ว", photoIds: [await uploadPhoto(lead)] } } });
      expect(now.status(), await now.text()).toBe(201);
      expect(outbox((await now.json()).data.id).filter((m) => m.recipient_role !== "reporter" && m.recipient_role !== "subscriber" || m.cc > 0)).toEqual([]);
    } finally {
      psql(`UPDATE platform.users SET email = ${before ? `'${before}'` : "NULL"} WHERE id = '${me.id}'`);
    }
  });
});

test.describe("API rules", () => {
  test("open needs no result; only the opener or an Admin closes; no technician action / move; duplicates; forward while open", async ({ baseURL }, info) => {
    const lead = await as("housekeeper_lead", baseURL), other = await as("security_lead", baseURL), employee = await as("employee", baseURL);
    const technician = await as("admin", baseURL), admin = technician; // CR-066: the Admin does technician work
    const spot = tag(info);

    // a result with mode=open is refused
    const ids = await placeIds(lead);
    const bad = await lead.post(`${API}/tickets`, { data: { categoryId: ids.categoryId, symptomIds: [ids.symptomId], buildingId: ids.buildingId, floorId: ids.floorId, roomId: ids.roomId,
      locationDetail: spot, photoIds: [await uploadPhoto(lead)], teamHandled: { mode: "open", note: "เช็ดแล้ว", photoIds: [] } } });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).error.fields).toMatchObject({ "teamHandled.mode": "OPEN_HAS_RESULT" });

    const job = await openTeamJob(lead, spot);
    expect(job.status).toBe("team_working");

    // an open team job counts as open for F03: the same place + spot is a duplicate
    const dup = await postTicket(employee, spot);
    const dupBody = await dup.json();
    expect([dup.status(), dupBody.error.code]).toEqual([409, "DUPLICATE_FOUND"]);
    expect(dupBody.error.details.tickets.map((t: { id: string }) => t.id)).toContain(job.id);

    // the technician cannot start it; the Admin cannot move it
    expect((await technician.post(`${API}/tickets/${job.id}/assess`, { data: { expectedDoneOn: null, undatedReason: "x", workBy: "cpo" } })).status()).toBe(409);
    expect((await admin.post(`${API}/tickets/${job.id}/transfer`, { data: { toUserId: "00000000-0000-0000-0000-000000000001", reason: "x" } })).status()).toBe(409);
    expect((await detail(admin, job.id)).allowedActions).not.toContain("transfer");

    // counts: S11 ทีมกำลังแก้
    const counts = (await (await admin.get(`${API}/tickets/counts?scope=all&q=${job.ticketNo}`)).json()).data;
    expect(counts).toMatchObject({ teamWorking: 1, inProgress: 0, awaitingAssessment: 0 });

    // only the opener or an Admin closes; the result rules of BR-F04-2
    expect((await employee.post(`${API}/tickets/${job.id}/team-close`, { data: { note: "x", photoIds: [await uploadPhoto(employee)] } })).status()).toBe(403);
    expect((await other.post(`${API}/tickets/${job.id}/team-close`, { data: { note: "x", photoIds: [await uploadPhoto(other)] } })).status()).toBe(403);
    const noPhoto = await lead.post(`${API}/tickets/${job.id}/team-close`, { data: { note: "เช็ดแล้ว", photoIds: [] } });
    expect(noPhoto.status()).toBe(400);
    expect((await noPhoto.json()).error.fields).toMatchObject({ photoIds: "MIN_ITEMS" });

    // F05 while open: back to the technician, same number
    const handed = await lead.post(`${API}/tickets/${job.id}/handover`, { data: { reason: "ทีมแก้เองไม่ได้" } });
    expect(handed.status(), await handed.text()).toBe(200);
    expect((await handed.json()).data).toMatchObject({ ticketNo: job.ticketNo, status: "in_progress", step: "awaiting_assessment", closedReason: null });
    const late = await lead.post(`${API}/tickets/${job.id}/team-close`, { data: { note: "x", photoIds: [await uploadPhoto(lead)] } });
    expect([late.status(), (await late.json()).error.code]).toEqual([409, "NOT_TEAM_WORKING"]);

    // an Admin may close a lead's open team job
    const second = await openTeamJob(lead, tag(info));
    const byAdmin = await admin.post(`${API}/tickets/${second.id}/team-close`, { data: { note: "Admin ปิดแทนหัวหน้าทีม", photoIds: [await uploadPhoto(admin)] } });
    expect(byAdmin.status(), await byAdmin.text()).toBe(200);
    expect((await byAdmin.json()).data).toMatchObject({ status: "closed", closedReason: "team_handled" });
  });
});
