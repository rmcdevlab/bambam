import { expect, test, type Page } from "@playwright/test";
import { API, as, assess, attachVia, auth, confirm, confirmPopup, report, resolve, sendBack, tag, uploadPhoto } from "./helpers";

// CR-062: S10 บันทึกผลซ่อม asks ประเภทค่าใช้จ่าย under รายละเอียดการซ่อม (GA · CAPEX · ไม่มีค่าใช้จ่าย, required);
// GA → Budget (บาท), CAPEX → Budget + เลขที่ IO. Technicians and Admin see the cost; reporters and followers never do.

const nextAction = (page: Page) => page.getByRole("region", { name: "สิ่งที่เกิดขึ้นตอนนี้" });

test.describe("admin working tickets (CR-066: technicians are Admins)", () => {
  test.use({ storageState: auth("admin") });

  test("AC1: CAPEX needs Budget + เลขที่ IO; staff see the cost, the reporter does not", async ({ page, baseURL }, info) => {
    test.slow(); // first visits compile on `next dev`
    const employee = await as("employee", baseURL);
    const technician = await as("admin", baseURL);
    const ticket = await report(employee, tag(info));
    await assess(technician, ticket.id);

    await page.goto(`/repair/tickets/${ticket.id}`);
    await nextAction(page).getByRole("button", { name: "บันทึกผลซ่อม" }).click();
    const sheet = page.getByRole("dialog", { name: "บันทึกผลซ่อม" });
    await attachVia(page, sheet.locator("input[type=file]"));
    await sheet.getByLabel("รายละเอียดการซ่อม").fill("เปลี่ยนคอมเพรสเซอร์ใหม่");
    // The choice is required and nothing is preselected
    await expect(sheet.getByRole("radiogroup", { name: "ประเภทค่าใช้จ่าย" }).getByRole("radio", { checked: true })).toHaveCount(0);
    await sheet.getByRole("button", { name: "ส่งผลการซ่อม" }).click();
    await expect(sheet.getByRole("alert").filter({ hasText: "เลือกประเภทค่าใช้จ่าย" })).toBeVisible();

    // GA: Budget only
    await sheet.getByRole("radio", { name: "GA" }).click();
    await expect(sheet.getByLabel(/Budget \(บาท\)/)).toBeVisible();
    await expect(sheet.getByLabel(/เลขที่ IO/)).toHaveCount(0);
    // CAPEX: Budget + เลขที่ IO, both required; the amount must be > 0 with ≤ 2 decimals
    await sheet.getByRole("radio", { name: "CAPEX" }).click();
    await sheet.getByRole("button", { name: "ส่งผลการซ่อม" }).click();
    await expect(sheet.getByRole("alert").filter({ hasText: "กรอก Budget" })).toBeVisible();
    await expect(sheet.getByRole("alert").filter({ hasText: "กรอกเลขที่ IO" })).toBeVisible();
    await sheet.getByLabel(/Budget \(บาท\)/).fill("0");
    await sheet.getByLabel(/เลขที่ IO/).fill("4500012345");
    await sheet.getByRole("button", { name: "ส่งผลการซ่อม" }).click();
    await expect(sheet.getByRole("alert").filter({ hasText: "กรอกจำนวนเงินมากกว่า 0 ทศนิยมไม่เกิน 2 ตำแหน่ง" })).toBeVisible();
    await sheet.getByLabel(/Budget \(บาท\)/).fill("12,500.50");
    await sheet.getByRole("button", { name: "ส่งผลการซ่อม" }).click();
    await confirmPopup(page, "ส่งผลการซ่อม"); // CR-044
    await expect(page.getByText("ส่งผลแล้ว รอผู้แจ้งตรวจรับ")).toBeVisible();

    const staff = (await (await technician.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(staff.result.cost).toEqual({ type: "capex", budget: 12500.5, poNo: "4500012345" });
    const reporter = (await (await employee.get(`${API}/tickets/${ticket.id}`)).json()).data;
    expect(reporter.result.cost).toBeNull();
    expect(JSON.stringify(reporter)).not.toContain("4500012345");

    // S07 ผลการซ่อม shows it to staff
    await page.getByRole("tab", { name: /ผลการซ่อม/ }).click();
    await expect(page.getByRole("tabpanel", { name: "ผลการซ่อม" }).getByText("CAPEX · 12,500.50 บาท · IO 4500012345")).toBeVisible();
    // …and the PDF report (print-only) has the ค่าใช้จ่าย row
    await expect(page.getByTestId("ticket-report")).toContainText("ค่าใช้จ่ายCAPEX · 12,500.50 บาท · IO 4500012345");

    // A rework starts from the previous cost
    await sendBack(employee, ticket.id);
    await page.reload();
    await nextAction(page).getByRole("button", { name: "บันทึกผลอีกครั้ง" }).click();
    const again = page.getByRole("dialog", { name: "บันทึกผลการแก้ไข" });
    await expect(again.getByRole("radio", { name: "CAPEX" })).toBeChecked();
    await expect(again.getByLabel(/เลขที่ IO/)).toHaveValue("4500012345");
    await page.keyboard.press("Escape");
    await resolve(technician, ticket.id, undefined, { costType: "ga", costBudget: 800 });
    expect((await (await technician.get(`${API}/tickets/${ticket.id}`)).json()).data.result.cost).toEqual({ type: "ga", budget: 800, poNo: null });
    await confirm(employee, ticket.id);
  });

  test("AC2 (API): costType required; GA → costBudget; CAPEX → costBudget + costPoNo", async ({ baseURL }, info) => {
    const employee = await as("employee", baseURL);
    const technician = await as("admin", baseURL);
    const ticket = await report(employee, tag(info));
    await assess(technician, ticket.id);
    const post = async (cost: object) => {
      const res = await technician.post(`${API}/tickets/${ticket.id}/resolve`, { data: { note: "ซ่อมแล้ว", photoIds: [await uploadPhoto(technician)], ...cost } });
      return [res.status(), (await res.json()).error?.fields] as const;
    };
    expect(await post({})).toEqual([400, { costType: "REQUIRED" }]);
    expect(await post({ costType: "opex" })).toEqual([400, { costType: "INVALID" }]);
    expect(await post({ costType: "ga" })).toEqual([400, { costBudget: "REQUIRED" }]);
    expect(await post({ costType: "ga", costBudget: 0 })).toEqual([400, { costBudget: "INVALID" }]);
    expect(await post({ costType: "ga", costBudget: 1.234 })).toEqual([400, { costBudget: "INVALID" }]);
    expect(await post({ costType: "capex", costBudget: 5000 })).toEqual([400, { costPoNo: "REQUIRED" }]);
    expect(await post({ costType: "capex", costBudget: 5000, costPoNo: "P".repeat(31) })).toEqual([400, { costPoNo: "TOO_LONG" }]);
    // ไม่มีค่าใช้จ่าย ignores stray amounts
    const [status] = await post({ costType: "none", costBudget: 999, costPoNo: "X1" });
    expect(status).toBe(200);
    expect((await (await technician.get(`${API}/tickets/${ticket.id}`)).json()).data.result.cost).toEqual({ type: "none", budget: null, poNo: null });
    await confirm(employee, ticket.id);
  });
});
