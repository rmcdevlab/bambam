import { expect, test } from "@playwright/test";
import { API, as, auth } from "./helpers";

// CR-091 (owner 2026-12-18): แดชบอร์ด ช่วงเวลา = the 5 presets + any month + a custom range (to ≤ today, ≤ 366 days);
// the trend ends in the period's last month. CR-092: one tab per service — แจ้งซ่อม | จองรถ | จองห้องประชุม
// (/dashboard → /dashboard/repair); the tabs keep the period; จองรถ / จองห้องประชุม have no data yet (empty state).

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const monthsBack = (n: number) => { const [y, m] = today().split("-").map(Number); return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7); };
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const monthText = (month: string) => `${MONTHS[Number(month.slice(5)) - 1]} ${Number(month.slice(0, 4)) + 543}`;

test.describe("API #44 periods", () => {
  test("month and custom windows, labels, trend end and validation", async ({ baseURL }) => {
    const admin = await as("admin", baseURL);
    const get = (q: string) => admin.get(`${API}/dashboard?${q}`);
    const prev = monthsBack(2);
    const m = await get(`period=month&month=${prev}`);
    expect(m.status(), await m.text()).toBe(200);
    const md = (await m.json()).data;
    expect(md.period).toMatchObject({ key: "month", from: `${prev}-01`, month: prev, label: monthText(prev) });
    expect(md.period.to.slice(0, 7)).toBe(prev);
    expect(md.trend.at(-1).month).toBe(prev); // the trend ends in the picked month
    expect(md.trend).toHaveLength(6);

    const from = shift(today(), -10), to = shift(today(), -3);
    const c = await get(`period=custom&from=${from}&to=${to}`);
    expect(c.status(), await c.text()).toBe(200);
    expect((await c.json()).data.period).toMatchObject({ key: "custom", from, to, month: null });

    for (const [q, field] of [
      [`period=custom&from=${from}`, "to"], [`period=custom&from=${to}&to=${from}`, "from"], [`period=custom&from=${from}&to=${shift(today(), 1)}`, "to"],
      [`period=custom&from=${shift(today(), -400)}&to=${today()}`, "to"], [`period=custom&from=2026-02-30&to=${today()}`, "from"],
      [`period=month&month=${shift(today(), 40).slice(0, 7)}`, "month"], ["period=month&month=2026-13", "month"],
    ] as const) {
      const res = await get(q);
      expect(res.status(), q).toBe(400);
      expect(Object.keys((await res.json()).error.fields ?? {}), q).toContain(field);
    }
    // the presets are unchanged
    expect((await (await get("period=30d")).json()).data.period.label).toBe("30 วันล่าสุด");
    await admin.dispose();
  });
});

test.describe("screens", () => {
  test.use({ storageState: auth("admin") });

  test("CR-092: /dashboard opens แจ้งซ่อม; tabs keep the period; จองรถ / จองห้องประชุม show the empty state", async ({ page }) => {
    test.slow();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/dashboard\/repair$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "แดชบอร์ด", level: 1 })).toBeVisible();
    const tabs = page.getByRole("navigation", { name: "แดชบอร์ดตามบริการ" });
    await expect(tabs.getByRole("link")).toHaveText(["แจ้งซ่อม", "จองรถ", "จองห้องประชุม"]);
    await expect(tabs.getByRole("link", { name: "แจ้งซ่อม" })).toHaveAttribute("aria-current", "page");

    // CR-091: pick a month → the address and the figures follow
    const prev = monthsBack(1);
    await page.getByTestId("period-field").click();
    const panel = page.getByTestId("period-panel");
    if (prev.slice(0, 4) !== today().slice(0, 4)) await panel.getByRole("button", { name: "ปีก่อนหน้า" }).click();
    await panel.getByRole("button", { name: monthText(prev) }).click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/repair\\?period=month&month=${prev}$`));
    await expect(page.getByTestId("period-field")).toContainText(monthText(prev));
    await expect(page.getByRole("heading", { name: /^งานแจ้งทั้งหมด/ })).toContainText(monthText(prev));

    await tabs.getByRole("link", { name: "จองรถ" }).click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/car\\?period=month&month=${prev}$`));
    await expect(page.getByTestId("dashboard-car")).toContainText("ยังไม่มีข้อมูลแดชบอร์ดจองรถ");
    await tabs.getByRole("link", { name: "จองห้องประชุม" }).click();
    await expect(page.getByTestId("dashboard-room")).toContainText("ยังไม่มีข้อมูลแดชบอร์ดจองห้องประชุม");
    await tabs.getByRole("link", { name: "แจ้งซ่อม" }).click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/repair\\?period=month&month=${prev}$`));
    await expect(page.getByTestId("period-field")).toContainText(monthText(prev));
  });

  test("CR-091: custom range — invalid ranges explain why; a valid one applies; presets go back", async ({ page }) => {
    test.slow();
    await page.goto("/dashboard/repair");
    await page.getByTestId("period-field").click({ timeout: 30_000 });
    const panel = page.getByTestId("period-panel");
    const from = panel.getByLabel("ตั้งแต่วันที่"), to = panel.getByLabel("ถึงวันที่");
    await from.fill(shift(today(), -2));
    await to.fill(shift(today(), -5));
    await panel.getByRole("button", { name: "ใช้ช่วงวันที่นี้" }).click();
    await expect(panel.getByRole("alert")).toHaveText("วันที่เริ่มต้องไม่อยู่หลังวันที่สิ้นสุด");
    await from.fill(shift(today(), -400));
    await to.fill(today());
    await expect(panel.getByRole("alert")).toHaveText("เลือกช่วงได้ไม่เกิน 366 วัน");
    const start = shift(today(), -14), end = shift(today(), -1);
    await from.fill(start);
    await to.fill(end);
    await panel.getByRole("button", { name: "ใช้ช่วงวันที่นี้" }).click();
    await expect(page).toHaveURL(new RegExp(`period=custom&from=${start}&to=${end}$`));
    await expect(page.getByTestId("period-panel")).toHaveCount(0);

    // reload keeps it; a preset clears it
    await page.reload();
    await expect(page.getByTestId("period-field")).toContainText("–", { timeout: 30_000 });
    await page.getByTestId("period-field").click();
    await page.getByTestId("period-panel").getByRole("button", { name: "เดือนก่อน" }).click();
    await expect(page).toHaveURL(/\/dashboard\/repair\?period=prev$/);
    await expect(page.getByTestId("period-field")).toContainText("เดือนก่อน");
  });

  test("an out-of-range custom period in the address falls back to 30 วันล่าสุด", async ({ page }) => {
    await page.goto(`/dashboard/repair?period=custom&from=${today()}&to=${shift(today(), 5)}`);
    await expect(page.getByTestId("period-field")).toContainText("30 วันล่าสุด", { timeout: 30_000 });
  });
});

test.describe("forbidden", () => {
  test.use({ storageState: auth("employee") });

  test("an employee gets Forbidden on every tab", async ({ page }) => {
    for (const path of ["/dashboard/repair", "/dashboard/car"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "คุณไม่มีสิทธิ์เข้าหน้านี้" })).toBeVisible({ timeout: 30_000 });
    }
  });
});
