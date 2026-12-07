import { expect, test, type Page } from "@playwright/test";
import { API, as, assess, auth, bangkokDay, confirm, confirmPopup, myId, newContractor, report, resolve, sendBack, tag } from "./helpers";

// CR-064: S17 has a third repairer kind, จัดหาผ่าน CPO (nobody named yet). A CPO job cannot record its result until
// the technician names the repairer (ระบุผู้ซ่อม, #38); the repairer can also be changed later (เปลี่ยนผู้ซ่อม). Every
// change is a `repairer_changed` timeline event; shop names stay staff-only. Real API.

const nextAction = (page: Page) => page.getByRole("region", { name: "สิ่งที่เกิดขึ้นตอนนี้" });
const progress = (page: Page) => page.getByRole("region", { name: "ความคืบหน้าของงาน" });
type Detail = { workBy: string; expectedDoneOn: string; allowedActions: string[]; blockedActions: Record<string, string>; assignee: { id: string } | null;
  timeline: { type: string; note: string | null; data: Record<string, unknown> }[] };

test.describe("admin working tickets (CR-066: technicians are Admins)", () => {
  test.use({ storageState: auth("admin") });

  test("AC1: start with จัดหาผ่าน CPO, result blocked, ระบุผู้ซ่อม → timeline + resolve allowed", async ({ page, baseURL }, info) => {
    test.slow(); // first visits compile on `next dev`
    const employee = await as("employee", baseURL);
    const technician = await as("admin", baseURL);
    const me = (await (await technician.get("/api/v1/me")).json()).data as { id: string; name: string };
    const ticket = await report(employee, tag(info));

    await page.goto(`/repair/tickets/${ticket.id}`);
    await nextAction(page).getByRole("button", { name: "เริ่มดำเนินการ" }).click();
    const start = page.getByRole("dialog", { name: "เริ่มดำเนินการ" });
    await start.getByRole("radio", { name: /^พรุ่งนี้/ }).click();
    await start.getByRole("radio", { name: "จัดหาผ่าน CPO" }).click();
    await expect(start.getByText(/ยังไม่ระบุผู้ซ่อม รอจัดหาผ่าน CPO/)).toBeVisible();
    await expect(start.getByRole("combobox", { name: /ช่างผู้รับผิดชอบ/ })).toHaveCount(0);
    await start.getByRole("button", { name: "เริ่มดำเนินการ" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("จัดหาผ่าน CPO");
    await confirmPopup(page, "เริ่มดำเนินการ"); // CR-044
    await expect(page.getByText("เริ่มดำเนินการแล้ว ผู้แจ้งจะเห็นวันที่คาดว่าจะเสร็จในหน้างาน")).toBeVisible();

    // The band asks to name the repairer; no บันทึกผลซ่อม
    await expect(nextAction(page)).toContainText("รอจัดหาผู้ซ่อมผ่าน CPO");
    await expect(nextAction(page).getByRole("button", { name: "บันทึกผลซ่อม" })).toHaveCount(0);
    let seen: Detail = (await (await technician.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(seen).toMatchObject({ workBy: "cpo", assignee: null, blockedActions: { resolve: "REPAIRER_REQUIRED" } });
    expect(seen.allowedActions).toContain("change_repairer");
    expect(seen.allowedActions).not.toContain("resolve");
    const early = await technician.post(`${API}/tickets/${ticket.id}/resolve`, { data: { note: "ซ่อมแล้ว", photoIds: [], costType: "none" } });
    expect([early.status(), (await early.json()).error.code]).toEqual([422, "REPAIRER_REQUIRED"]);
    // The reporter reads it as CPO procurement
    const reporterView: Detail = (await (await employee.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(reporterView.workBy).toBe("cpo");

    // ระบุผู้ซ่อม: in-house, the picker defaults to me; the date stays
    await nextAction(page).getByRole("button", { name: "ระบุผู้ซ่อม" }).click();
    const name = page.getByRole("dialog", { name: "ระบุผู้ซ่อม" });
    await expect(name).toContainText("จัดหาผ่าน CPO (ยังไม่ระบุผู้ซ่อม)");
    await name.getByRole("radio", { name: "ช่างของบริษัท" }).click();
    await expect(name.getByRole("combobox", { name: /ช่างผู้รับผิดชอบ/ })).toContainText(`${me.name} (ฉัน)`);
    await name.getByLabel(/เหตุผล/).fill("CPO ส่งเรื่องกลับ ให้ช่างบริษัทซ่อมเอง");
    await name.getByRole("button", { name: "ระบุผู้ซ่อม" }).click();
    await confirmPopup(page, "ระบุผู้ซ่อม"); // CR-044
    await expect(page.getByText("ระบุผู้ซ่อมแล้ว บันทึกผลซ่อมได้เมื่อซ่อมเสร็จ")).toBeVisible();
    await expect(progress(page)).toContainText(`จาก จัดหาผ่าน CPO เป็น ช่างของบริษัท (${me.name})`);
    await expect(nextAction(page).getByRole("button", { name: "บันทึกผลซ่อม" })).toBeVisible();
    await expect(nextAction(page).getByRole("button", { name: "เปลี่ยนผู้ซ่อม" })).toBeVisible();

    seen = (await (await technician.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(seen).toMatchObject({ workBy: "in_house", assignee: { id: me.id }, expectedDoneOn: bangkokDay(1) });
    expect(seen.allowedActions).toContain("resolve");
    expect(seen.timeline[0]).toMatchObject({ type: "repairer_changed", note: "CPO ส่งเรื่องกลับ ให้ช่างบริษัทซ่อมเอง",
      data: { fromRepairer: { workBy: "cpo" }, toRepairer: { workBy: "in_house", assignee: { id: me.id, name: me.name } } } });

    // Close the job so it leaves the shared queue
    await resolve(technician, ticket.id);
    await confirm(employee, ticket.id);
  });

  test("AC2 (API): validation, shop names staff-only, re-assess with a new repairer, closed refused", async ({ baseURL }, info) => {
    const employee = await as("employee", baseURL);
    const technician = await as("admin", baseURL);
    const me = await myId(technician);
    const ticket = await report(employee, tag(info));
    const post = (data: object, who = technician) => who.post(`${API}/tickets/${ticket.id}/repairer`, { data });

    // Not started yet → INVALID_STATE; the reporter is no technician
    let res = await post({ workBy: "cpo" });
    expect([res.status(), (await res.json()).error.code]).toEqual([409, "INVALID_STATE"]);
    res = await post({ workBy: "cpo" }, employee);
    expect([res.status(), (await res.json()).error.code]).toEqual([403, "NOT_TECHNICIAN"]);

    await assess(technician, ticket.id); // in house, me
    // Same repairer → UNCHANGED; missing picks → REQUIRED; reason ≤ 200
    res = await post({ workBy: "in_house", assigneeId: me });
    expect([res.status(), (await res.json()).error.fields]).toEqual([400, { workBy: "UNCHANGED" }]);
    res = await post({ workBy: "contractor" });
    expect((await res.json()).error.fields).toEqual({ contractorId: "REQUIRED" });
    res = await post({ workBy: "plumber" });
    expect((await res.json()).error.fields).toEqual({ workBy: "INVALID" });
    res = await post({ workBy: "cpo", reason: "ก".repeat(201) });
    expect((await res.json()).error.fields).toEqual({ reason: "TOO_LONG" });

    // To a shop: staff see the shop's name in the event; the reporter does not (BR-F24-4)
    const shop = await newContractor(technician, tag(info, "ร้านซีพีโอ"));
    res = await post({ workBy: "contractor", contractorId: shop.id });
    expect(res.status(), await res.text()).toBe(200);
    const staff: Detail = (await res.json()).data;
    expect(staff.timeline[0]).toMatchObject({ type: "repairer_changed", data: { fromRepairer: { workBy: "in_house" }, toRepairer: { workBy: "contractor", contractor: { id: shop.id, name: shop.name } } } });
    const reporter: Detail = (await (await employee.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(reporter.timeline[0]).toMatchObject({ type: "repairer_changed", data: { toRepairer: { workBy: "contractor" } } });
    expect(JSON.stringify(reporter)).not.toContain(shop.name);

    // เลื่อนวันเสร็จ with another repairer: the date change + one repairer_changed (flagged on the date event)
    const moved = await assess(technician, ticket.id, { on: bangkokDay(2), reason: "รอของจาก CPO" }) as unknown as Detail;
    expect(moved.timeline.slice(0, 2).map((e) => e.type)).toEqual(["repairer_changed", "assessment_changed"]);
    expect(moved.timeline[1].data).toMatchObject({ repairerChanged: true, workBy: "in_house" });
    // A date move with the same repairer adds no repairer event
    const again = await assess(technician, ticket.id, { on: bangkokDay(3), reason: "รออะไหล่" }) as unknown as Detail;
    expect(again.timeline[0].type).toBe("assessment_changed");
    expect(again.timeline[0].data.repairerChanged).toBeUndefined();

    // Rework: CPO again, the band's ระบุผู้ซ่อม and the result gate work the same
    await resolve(technician, ticket.id);
    await sendBack(employee, ticket.id);
    res = await post({ workBy: "cpo" });
    expect(res.status()).toBe(200);
    expect((await res.json()).data.blockedActions).toEqual({ resolve: "REPAIRER_REQUIRED" });
    res = await post({ workBy: "in_house", assigneeId: me });
    expect(res.status()).toBe(200);
    await resolve(technician, ticket.id);
    await confirm(employee, ticket.id);
    res = await post({ workBy: "cpo" });
    expect([res.status(), (await res.json()).error.code]).toEqual([409, "TICKET_CLOSED"]);
  });
});

test.describe("reporter", () => {
  test.use({ storageState: auth("employee") });

  test("AC3: reads CPO and the change without names; no repairer buttons", async ({ page, baseURL }, info) => {
    test.slow();
    const employee = await as("employee", baseURL);
    const technician = await as("admin", baseURL);
    const ticket = await report(employee, tag(info));
    const cpo = await technician.post(`${API}/tickets/${ticket.id}/assess`, { data: { expectedDoneOn: bangkokDay(1), workBy: "cpo" } });
    expect(cpo.status(), await cpo.text()).toBe(200);

    await page.goto(`/repair/tickets/${ticket.id}`);
    await expect(page.getByRole("heading", { name: "กำลังจัดหาผู้ซ่อมผ่าน CPO" })).toBeVisible();
    await expect(page.getByRole("button", { name: /ระบุผู้ซ่อม|เปลี่ยนผู้ซ่อม/ })).toHaveCount(0);

    const shop = await newContractor(technician, tag(info, "ร้านจากซีพีโอ"));
    expect((await technician.post(`${API}/tickets/${ticket.id}/repairer`, { data: { workBy: "contractor", contractorId: shop.id, reason: "CPO ได้ร้านแล้ว" } })).status()).toBe(200);
    await page.reload();
    await expect(progress(page)).toContainText("จาก จัดหาผ่าน CPO เป็น ช่างภายนอก");
    await expect(progress(page)).toContainText("CPO ได้ร้านแล้ว");
    await expect(page.getByText(shop.name)).toHaveCount(0);
  });
});
