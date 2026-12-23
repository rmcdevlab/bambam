import path from "node:path";
import { expect, request as playwrightRequest, test, type APIRequestContext, type Page } from "@playwright/test";

// F22 / F08-B (Stage 3, CR-015): S11 งานทั้งหมด for admin (no executive, repair CR-024), admin close with a reason.
// Runs against the real API; each test reports its own ticket as the demo employee through the API.
const auth = (role: string) => path.join(__dirname, "..", ".auth", `${role}.json`);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const API = "/api/v1/repair";

type Ref = { id: string; name: string };
type Category = Ref & { symptoms: Ref[] };
type Building = Ref & { floors: (Ref & { rooms: Ref[] })[] };

/** The ticket's row (desktop table) or card (phone) — `q` narrows the list to it. */
const item = (page: Page, ticketNo: string) => page.locator("tr, li").filter({ hasText: ticketNo }).filter({ visible: true });

async function as(role: string, baseURL: string | undefined): Promise<APIRequestContext> {
  return playwrightRequest.newContext({ baseURL, storageState: auth(role) });
}

/** Reports one ticket as the employee and returns { id, ticketNo }. */
async function reportTicket(api: APIRequestContext): Promise<{ id: string; ticketNo: string }> {
  const categories: Category[] = (await (await api.get(`${API}/categories`)).json()).data;
  const buildings: Building[] = (await (await api.get(`${API}/buildings`)).json()).data;
  const category = categories.find((c) => c.symptoms.length > 0)!;
  const building = buildings.find((b) => b.floors.some((f) => f.rooms.length > 0))!;
  const floor = building.floors.find((f) => f.rooms.length > 0)!;
  const photo = await api.post(`${API}/photos`, { multipart: { file: { name: "problem.png", mimeType: "image/png", buffer: PNG } } });
  expect(photo.ok()).toBeTruthy();
  const res = await api.post(`${API}/tickets`, {
    data: {
      categoryId: category.id, symptomIds: [category.symptoms[0].id], buildingId: building.id, floorId: floor.id, roomId: floor.rooms[0].id,
      // a unique extra spot: never a duplicate of another run's ticket in the same room (CR-020)
      locationDetail: `e2e ${Date.now()}${Math.floor(Math.random() * 1000)}`,
      photoIds: [(await photo.json()).data.id], teamHandled: null,
    },
  });
  expect(res.status()).toBe(201);
  const t = (await res.json()).data;
  return { id: t.id, ticketNo: t.ticketNo };
}

test.describe("admin", () => {
  test.use({ storageState: auth("admin") });

  test("AC1 + AC2: oldest first, priority shown but not editable, close with a reason", async ({ page, baseURL }) => {
    const ticket = await reportTicket(await as("employee", baseURL));
    await page.goto(`/repair/admin/queue?q=${ticket.ticketNo}`);
    await expect(item(page, ticket.ticketNo).first()).toBeVisible();
    // CR-015: no priority select on the ticket (the filter bar has its own selects)
    await expect(page.getByRole("row").filter({ hasText: ticket.ticketNo }).getByRole("combobox")).toHaveCount(0);

    await page.getByRole("button", { name: /^ปิดงาน/ }).filter({ visible: true }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "ปิดงาน", exact: true }).click();
    await expect(dialog.getByText("กรุณาใส่เหตุผล")).toBeVisible();
    await dialog.getByLabel(/เหตุผลที่ปิดงาน/).fill("ส่งเรื่องเปลี่ยนเครื่องใหม่ผ่านฝ่ายจัดซื้อแล้ว");
    await dialog.getByRole("button", { name: "ปิดงาน", exact: true }).click();
    await expect(page.getByText("ปิดงานแล้ว").first()).toBeVisible();
    // CR-085: ทั้งหมด (the default) keeps closed jobs — the row stays, now closed, without ปิดงาน
    await expect(item(page, ticket.ticketNo).first()).toContainText("ปิดงานแล้ว");
    await expect(page.getByRole("button", { name: `ปิดงาน ${ticket.ticketNo}` }).filter({ visible: true })).toHaveCount(0);
    // the สถานะ chips: several at once, every chip folds back to ทั้งหมด
    const chips = page.getByRole("group", { name: "สถานะ" });
    await chips.getByRole("button", { name: /^รับเคส/ }).click(); // CR-095
    await expect(page).toHaveURL(/[?&]status=assess(&|$)/);
    await expect(item(page, ticket.ticketNo)).toHaveCount(0);
    await chips.getByRole("button", { name: /ปิดแล้ว/ }).click();
    await expect(page).toHaveURL(/[?&]status=assess%2Cclosed|[?&]status=assess,closed/);
    await expect(item(page, ticket.ticketNo).first()).toBeVisible();
    await chips.getByRole("button", { name: /^ทั้งหมด/ }).click();
    await expect(page).not.toHaveURL(/status=/);
    await expect(chips.getByRole("button", { name: /^ทั้งหมด/ })).toHaveAttribute("aria-pressed", "true");

    // an old `tab=` link (bookmark) still opens the same list: it becomes status=closed
    await page.goto(`/repair/admin/queue?tab=closed&reason=admin_closed&q=${ticket.ticketNo}`);
    await expect(page).toHaveURL(/[?&]status=closed/);
    await expect(page.getByText("Admin ปิดงาน").filter({ visible: true }).first()).toBeVisible();
    await expect(item(page, ticket.ticketNo).first()).toBeVisible();

    // The reporter sees who closed it and why.
    const reporter = await (await as("employee", baseURL)).get(`${API}/tickets/${ticket.id}`);
    const detail = (await reporter.json()).data;
    expect(detail.closedReason).toBe("admin_closed");
    expect(detail.timeline[0]).toMatchObject({ type: "admin_closed", note: "ส่งเรื่องเปลี่ยนเครื่องใหม่ผ่านฝ่ายจัดซื้อแล้ว" });
  });

  test("open tabs list the oldest report first (BR-F22-1)", async ({ request }) => {
    const res = await request.get(`${API}/tickets?scope=all&step=awaiting_assessment&sort=createdAt:asc&pageSize=100`);
    const created: string[] = (await res.json()).data.map((t: { createdAt: string }) => t.createdAt);
    expect(created).toEqual([...created].sort());
    expect((await request.get(`${API}/tickets?scope=all&sort=priority:asc`)).status()).toBe(400); // CR-015
  });

  test("S07: admin closes from the ticket page", async ({ page, baseURL }) => {
    const ticket = await reportTicket(await as("employee", baseURL));
    await page.goto(`/repair/tickets/${ticket.id}`);
    await page.getByRole("button", { name: "ปิดงาน" }).click();
    await page.getByRole("dialog").getByLabel(/เหตุผลที่ปิดงาน/).fill("ซ้ำกับงานอื่น");
    await page.getByRole("dialog").getByRole("button", { name: "ปิดงาน", exact: true }).click();
    await expect(page.getByText("Admin ปิดงานนี้").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "ปิดงาน" })).toHaveCount(0);
  });
});


for (const role of ["employee"]) { // CR-066: no technician role
  test.describe(role, () => {
    test.use({ storageState: auth(role) });
    test(`${role} gets the forbidden state`, async ({ page }) => {
      await page.goto("/repair/admin/queue");
      await expect(page.getByText("หน้านี้สำหรับ Admin เท่านั้น")).toBeVisible();
    });
  });
}
