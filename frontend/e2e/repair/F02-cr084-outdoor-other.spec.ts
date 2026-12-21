import { expect, test } from "@playwright/test";
import { API, as, auth, pickBuilding, pickFloor, tag, uploadPhoto } from "./helpers";

// CR-084 (5): พื้นที่ภายนอกอาคาร has a last zone `อื่น ๆ` with one spot the reporter types (rooms.is_other). Picking the
// zone picks the spot; ระบุจุดที่เกิด (= locationDetail) is then required, on S03 and in #5.

const OUTDOOR = "พื้นที่ภายนอกอาคาร", OTHER = "อื่น ๆ";
type Building = { id: string; name: string; floors: { id: string; name: string; rooms: { id: string; name: string; isOther?: boolean }[] }[] };

test.describe("CR-084 outdoor อื่น ๆ", () => {
  test("API: the zone and its typed spot are listed; #5 needs locationDetail there", async ({ baseURL }, info) => {
    const employee = await as("employee", baseURL);
    const buildings = (await (await employee.get(`${API}/buildings`)).json()).data as Building[];
    const outdoor = buildings.find((b) => b.name === OUTDOOR)!;
    const zone = outdoor.floors.find((f) => f.name === OTHER)!;
    expect(zone.rooms).toEqual([expect.objectContaining({ name: OTHER, isOther: true })]);
    // other rooms do not carry the flag
    expect(outdoor.floors.filter((f) => f !== zone).flatMap((f) => f.rooms).every((r) => !r.isOther)).toBe(true);

    const categories = (await (await employee.get(`${API}/categories`)).json()).data as { id: string; isOther: boolean; buildingTypeIds: string[]; symptoms: { id: string }[] }[];
    const category = categories.find((c) => c.isOther)!;
    const body = (spot?: string) => ({ categoryId: category.id, categoryOther: "ป้ายชำรุด", symptomIds: [], symptomOther: "ป้ายหลุด", buildingId: outdoor.id, floorId: zone.id,
      roomId: zone.rooms[0].id, ...(spot ? { locationDetail: spot } : {}) });
    const missing = await employee.post(`${API}/tickets`, { data: { ...body(), photoIds: [await uploadPhoto(employee)] } });
    expect(missing.status()).toBe(400);
    expect((await missing.json()).error.fields).toMatchObject({ locationDetail: "REQUIRED" });
    const ok = await employee.post(`${API}/tickets`, { data: { ...body(`หน้าป้อมยาม ${tag(info)}`), photoIds: [await uploadPhoto(employee)] } });
    expect(ok.status(), await ok.text()).toBe(201);
  });

  test("S03: picking อื่น ๆ asks ระบุจุดที่เกิด (required) instead of a spot list", async ({ browser }) => {
    const page = await (await browser.newContext({ storageState: auth("employee") })).newPage();
    await page.goto("/repair/new");
    const s = page.locator('[data-step="location"]');
    await expect(s.getByRole("heading", { name: "ปัญหาเกิดขึ้นที่ไหน" })).toBeVisible({ timeout: 30_000 });
    const restart = page.getByRole("button", { name: "เริ่มใหม่" });
    if (await restart.isVisible()) await restart.click();
    await pickBuilding(page, OUTDOOR);
    await pickFloor(page, OTHER);
    const spot = s.getByLabel(/ระบุจุดที่เกิด/);
    await expect(spot).toBeVisible();
    await expect(s.getByRole("radiogroup", { name: /ห้องหรือจุดที่เกิด/ })).toHaveCount(0);
    await expect(s.getByLabel("บอกจุดเพิ่มเติม")).toHaveCount(0);
    const next = page.getByRole("button", { name: "ถัดไป", exact: true });
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await spot.fill("ข้างโกดัง 3 ริมรั้ว");
    await expect(next).not.toHaveAttribute("aria-disabled", "true");
    await next.click();
    await expect(page.locator('[data-step="problem"]')).toBeVisible();
  });
});
