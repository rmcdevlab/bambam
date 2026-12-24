import { expect, test, type APIRequestContext } from "@playwright/test";
import { API, as, auth, bangkokToday } from "./helpers";

// CR-099 (owner 2026-12-24): the แดชบอร์ด and Home numbers open งานทั้งหมด (S11) with their filters, so the list shows the
// tickets the number counted: วันที่แจ้ง (`reported`), the scope fields, the status chips or the SLA state (`due`).

const OPEN_STEPS = "awaiting_assessment,awaiting_date,in_repair,reworking,awaiting_rating,team_working";

/** #6 total for the dashboard's period + extra query. */
async function total(admin: APIRequestContext, period: { from: string; to: string }, extra: string) {
  const from = new Date(`${period.from}T00:00:00+07:00`).toISOString(), to = new Date(`${period.to}T23:59:59.999+07:00`).toISOString();
  const res = await admin.get(`${API}/tickets?scope=all&pageSize=1&createdFrom=${encodeURIComponent(from)}&createdTo=${encodeURIComponent(to)}${extra}`);
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()).meta.total as number;
}

test.describe("API", () => {
  test("#6 counts the same tickets as #44 for every linked figure", async ({ baseURL }) => {
    const admin = await as("admin", baseURL);
    // Other specs add tickets meanwhile: compare only while the dashboard did not change around the list reads.
    for (let attempt = 0; attempt < 5; attempt++) {
      const before = (await (await admin.get(`${API}/dashboard?period=30d`)).json()).data;
      const got = {
        reported: await total(admin, before.period, ""),
        open: await total(admin, before.period, `&step=${OPEN_STEPS}`),
        closed: await total(admin, before.period, "&step=closed"),
        overdue: await total(admin, before.period, "&dueState=overdue"),
        watch: await total(admin, before.period, "&dueState=watch"),
        team: await total(admin, before.period, "&source=team"),
        inHouse: await total(admin, before.period, `&workBy=in_house&step=${OPEN_STEPS}`),
      };
      const after = (await (await admin.get(`${API}/dashboard?period=30d`)).json()).data;
      if (JSON.stringify(after.kpis) !== JSON.stringify(before.kpis)) continue;
      expect(got.reported).toBe(before.kpis.reported);
      expect(got.open).toBe(before.kpis.open);
      expect(got.closed).toBe(before.kpis.closed);
      expect(got.overdue).toBe(before.kpis.overdueOpen);
      expect(got.watch).toBe(before.watch.overdue + before.watch.soon);
      expect(got.team).toBe(before.kpis.teamHandled);
      const inHouse = (await (await admin.get(`${API}/dashboard?period=30d&workBy=in_house`)).json()).data;
      expect(got.inHouse).toBe(inHouse.kpis.open);
      return;
    }
    throw new Error("the dashboard kept changing");
  });

  test("new filters are validated; any Admin id needs scope=all", async ({ baseURL }) => {
    const admin = await as("admin", baseURL);
    for (const q of ["dueState=late", "source=x", "workBy=cpo", "adminOwner=nobody"]) expect((await admin.get(`${API}/tickets?scope=all&${q}`)).status(), q).toBe(400);
    const admins = (await (await admin.get(`${API}/admins?scope=all`)).json()).data as { id: string }[];
    expect(admins.length).toBeGreaterThan(0);
    expect((await admin.get(`${API}/tickets?scope=all&adminOwner=${admins[0].id}`)).status()).toBe(200);
    expect((await admin.get(`${API}/tickets/counts?scope=all&adminOwner=${admins[0].id}&dueState=watch`)).status()).toBe(200);
    expect((await admin.get(`${API}/tickets?adminOwner=${admins[0].id}`)).status()).toBe(400);
    const employee = await as("employee", baseURL);
    expect((await employee.get(`${API}/admins?scope=all`)).status()).toBe(403);
  });
});

test.describe("UI", () => {
  test.use({ storageState: auth("admin") });

  test("แดชบอร์ด งานคงค้าง opens S11 with the period and every open status", async ({ page }) => {
    test.slow(); // first visits compile on `next dev`
    await page.goto("/dashboard/repair");
    await page.getByRole("link", { name: "ดูงานคงค้าง" }).first().click();
    await expect(page).toHaveURL(/\/repair\/admin\/queue\?/, { timeout: 30_000 }); // first visit compiles S11
    const url = new URL(page.url());
    const today = bangkokToday();
    expect(url.searchParams.get("status")).toBe("assess,date,repair,rating,team");
    expect(url.searchParams.get("reported")).toMatch(new RegExp(`^\\d{4}-\\d{2}-\\d{2}\\.\\.${today}$`));
    // the period shows as a removable chip; removing it keeps the status chips
    const chip = page.getByRole("button", { name: "ล้างตัวกรอง วันที่แจ้ง: 30 วันล่าสุด" });
    await expect(chip).toBeVisible({ timeout: 15_000 });
    await chip.click();
    await expect(page).not.toHaveURL(/reported=/);
    await expect(page).toHaveURL(/status=assess/);
  });

  test("Home tiles open S11 filtered: reported today · every open status · past the expected date", async ({ page }) => {
    test.slow();
    await page.goto("/");
    const tiles = page.getByRole("region", { name: "ภาพรวมงานซ่อมทุกอาคาร" });
    const today = bangkokToday();
    await expect(tiles.getByRole("link", { name: /แจ้งซ่อมวันนี้/ })).toHaveAttribute("href", new RegExp(`reported=${today}\\.\\.${today}$`), { timeout: 30_000 });
    await expect(tiles.getByRole("link", { name: /งานค้างทั้งหมด/ })).toHaveAttribute("href", /status=assess,date,repair,rating,team$/);
    await tiles.getByRole("link", { name: /เลยกำหนดเสร็จ/ }).click();
    await expect(page).toHaveURL(/due=overdue/, { timeout: 30_000 });
    await expect(page.getByRole("button", { name: "ล้างตัวกรอง กำหนดเสร็จ: เลยวันที่คาดว่าจะเสร็จ" })).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("service visibility (role-permission matrix)", () => {
  test.use({ storageState: auth("admin") });

  test("without car_booking.use / room_booking.use nothing leads to จองรถ / จองห้องประชุม", async ({ page }) => {
    test.slow();
    // The account as if its role had both booking boxes unticked (the matrix group services.booking).
    await page.route("**/api/v1/me", async (route) => {
      const res = await route.fetch(), body = await res.json();
      body.data.permissions = body.data.permissions.filter((p: string) => p !== "car_booking.use" && p !== "room_booking.use");
      await route.fulfill({ response: res, json: body });
    });
    await page.goto("/dashboard/repair");
    await expect(page.getByRole("heading", { name: "แดชบอร์ด" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("navigation", { name: "แดชบอร์ดตามบริการ" })).toHaveCount(0);
    await expect(page.locator('a[href^="/car-booking"], a[href^="/room-booking"], a[href="/dashboard/car"], a[href="/dashboard/room"]')).toHaveCount(0);
    for (const path of ["/car-booking", "/car-booking/admin/vehicles", "/dashboard/car", "/room-booking"]) {
      await page.goto(path);
      await expect(page.getByText(/บัญชีนี้ไม่มีสิทธิ์ใช้ระบบ(จองรถ|จองห้องประชุม)/)).toBeVisible({ timeout: 30_000 });
    }
  });
});
