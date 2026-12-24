import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { psql } from "../settings/people";
import { API, as, attachVia, auth, expectCategory, PLACE, placeIds, confirmPopup, submitReady } from "./helpers";

// F13-B (Stage 5, CR-036). CR-094 (owner 2026-12-18): a printed QR holds the signed `BAM1.<code>.<sig>` (no link); only the
// in-app scanner reads it (#65 confirms the signature) → S03 prefilled from #25. An old `{origin}/q/{code}` label opens a
// public "label is outdated" page and nothing else. The asset is created per run in
// PLACE (อาคาร 1 ชั้น 4) as a เครื่องปรับอากาศ (type → ระบบปรับอากาศ) and deactivated afterwards. In-app scan on
// phones (mobile project): the camera is Chrome's fake device and the decoder a stubbed BarcodeDetector.
// repair CR-097 (owner 2026-12-24): settings ตั้งค่างานซ่อม switch สแกน QR แจ้งซ่อม (`repair.qr_scan_enabled`, the migration
// stores off). The switch is system-wide, so every phone test that scans runs in one serial group that turns it on first;
// the switch test turns it off and back on inside that group.

const SETTINGS = "/api/v1/settings";

// Chrome's fake camera (a test pattern) for the phone cases; launch options are per worker, so file-wide.
test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });

const AIRCON = "c016a700-0000-4000-8000-000000000001"; // platform.asset_types 'aircon' (migration CR-016)
const NAME = "แอร์ทดสอบ QR";
let code = "";
let assetId = "";
/** The signed label text of the asset (settings #56). */
let payload = "";

test.beforeAll(async ({ baseURL }, info) => {
  const admin = await as("admin", baseURL);
  const ids = await placeIds(admin);
  code = `E2E-QR${info.project.name[0].toUpperCase()}${Date.now().toString(36).toUpperCase()}`;
  const res = await admin.post(`${API}/assets`, { data: { assetTypeId: AIRCON, code, name: NAME, roomId: ids.roomId } });
  expect(res.status(), await res.text()).toBe(201);
  assetId = (await res.json()).data.id;
  const labels = await admin.get(`/api/v1/settings/assets/labels?buildingId=${ids.buildingId}&roomId=${ids.roomId}`);
  payload = (await labels.json()).data.find((a: { id: string }) => a.id === assetId).qrPayload;
  await admin.dispose();
});

test.afterAll(async ({ baseURL }) => {
  if (!assetId) return;
  const admin = await as("admin", baseURL);
  await admin.post(`${API}/assets/${assetId}/deactivate`);
  await admin.dispose();
});

const banner = (page: Page) => page.getByTestId("qr-banner");
const step = (page: Page, key: string) => page.locator(`[data-step="${key}"]`);

/** Prefilled S03: symptom, a spot of its own (no duplicate block), next, photo, send → the new ticket id. */
async function finishReport(page: Page, spot: string) {
  // an open AC case in this room from another spec can block: the extra spot makes this one different (CR-020)
  await step(page, "problem").getByRole("button", { name: "เปลี่ยน" }).click();
  await step(page, "location").getByLabel("บอกจุดเพิ่มเติม").fill(spot);
  await submitReady(page, "ถัดไป");
  await step(page, "problem").getByRole("group", { name: /อาการที่พบ/ }).getByText(PLACE.symptom, { exact: true }).click();
  await expect(page.getByRole("button", { name: "ถัดไป" })).not.toHaveAttribute("aria-disabled", "true", { timeout: 15_000 });
  await submitReady(page, "ถัดไป");
  await attachVia(page, step(page, "send").locator("input[type=file]").first());
  await submitReady(page, "ยืนยันส่งแจ้งซ่อม");
  await confirmPopup(page, "ส่งแจ้งซ่อม"); // CR-044
  await expect(page).toHaveURL(/\/repair\/new\/done\?id=/, { timeout: 15_000 });
  return new URL(page.url()).searchParams.get("id")!;
}

async function ticketAsset(api: APIRequestContext, id: string) {
  return (await (await api.get(`${API}/tickets/${id}`)).json()).data.asset as { code: string; name: string } | null;
}

test.describe("logged out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("CR-094: an old /q/{code} label (phone camera) → public outdated-label page, no login, no asset data", async ({ page }) => {
    await page.goto(`/q/${code}`);
    await expect(page).toHaveURL(new RegExp(`/q/${code}$`));
    await expect(page.getByRole("heading", { name: "ป้าย QR นี้เป็นรุ่นเก่า ใช้แจ้งซ่อมไม่ได้แล้ว" })).toBeVisible();
    await expect(page.getByText(NAME)).toHaveCount(0);
  });
});

test.describe("employee", () => {
  test.use({ storageState: auth("employee") });

  test("AC1 + AC4: a scanned label (any case of the code in the form URL) → prefilled on ปัญหาที่พบ; the ticket carries the asset, S07 shows it", async ({ page, baseURL }, info) => {
    await page.goto(`/repair/new?asset=${code.toLowerCase()}`);
    await expect(banner(page)).toContainText("เติมข้อมูลจาก QR แล้ว");
    await expect(banner(page)).toContainText(`${NAME} · ${code}`);
    await expect(step(page, "problem").getByRole("heading", { name: "ปัญหาที่พบ" })).toBeVisible();
    await expect(step(page, "problem").getByText(new RegExp(`${PLACE.building} · ชั้น ${PLACE.floor} · ${PLACE.room}`))).toBeVisible();
    await expectCategory(page, PLACE.category);

    const id = await finishReport(page, `QR ${info.project.name} ${Date.now()}`);
    const api = await as("employee", baseURL);
    expect(await ticketAsset(api, id)).toMatchObject({ code, name: NAME });
    await api.dispose();
    await page.goto(`/repair/tickets/${id}`);
    await expect(page.getByText(code).first()).toBeVisible({ timeout: 15_000 });
  });

  test("AC4: ไม่ใช่อุปกรณ์นี้ keeps the values, drops the asset from the URL and the ticket", async ({ page, baseURL }, info) => {
    await page.goto(`/repair/new?asset=${code}`);
    await expect(banner(page)).toContainText(code);
    await banner(page).getByRole("button", { name: "ไม่ใช่อุปกรณ์นี้" }).click();
    await expect(banner(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/repair\/new$/);
    await expectCategory(page, PLACE.category);
    const id = await finishReport(page, `QR no ${info.project.name} ${Date.now()}`);
    const api = await as("employee", baseURL);
    expect(await ticketAsset(api, id)).toBeNull();
    await api.dispose();
  });

  test("AC2: an unknown code → ไม่พบอุปกรณ์นี้ and an empty form on สถานที่", async ({ page }) => {
    await page.goto("/repair/new?asset=XX-NOPE-99");
    await expect(banner(page)).toContainText("ไม่พบอุปกรณ์นี้");
    await expect(banner(page)).toContainText("กรอกข้อมูลเองได้เลย");
    await expect(step(page, "location").getByRole("heading", { name: "ปัญหาเกิดขึ้นที่ไหน" })).toBeVisible();
  });
});

test.describe("desktop", () => {
  test.use({ storageState: auth("employee") });
  test.skip(({ isMobile }) => isMobile, "desktop has no in-app camera");

  test("AC5: no สแกน QR on S06 / Home; /repair/scan is the manual card (empty / not found / found)", async ({ page }) => {
    await page.goto("/repair/my");
    await expect(page.getByRole("link", { name: "แจ้งเปิดเคสใหม่" })).toBeVisible();
    await expect(page.getByRole("link", { name: "สแกน QR" })).toHaveCount(0);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "แจ้งซ่อมใหม่" })).toBeVisible();
    await expect(page.getByRole("link", { name: "สแกน QR" })).toHaveCount(0);

    await page.goto("/repair/scan");
    const card = page.getByTestId("qr-manual-card");
    await expect(card).toContainText("สแกน QR บนอุปกรณ์ด้วยปุ่มสแกน QR ในแอป BAMBAM บนมือถือ");
    await card.getByRole("button", { name: "ค้นหา" }).click();
    await expect(card.getByText("กรุณากรอกรหัสอุปกรณ์")).toBeVisible();
    await card.getByRole("textbox", { name: "รหัสอุปกรณ์" }).fill("xx-nope-99");
    await card.getByRole("button", { name: "ค้นหา" }).click();
    await expect(card.getByText("ไม่พบอุปกรณ์รหัสนี้")).toBeVisible();
    await card.getByRole("textbox", { name: "รหัสอุปกรณ์" }).fill(` ${code.toLowerCase()} `);
    await card.getByRole("button", { name: "ค้นหา" }).click();
    await expect(page).toHaveURL(new RegExp(`/repair/new\\?asset=${code}$`));
    await expect(banner(page)).toContainText("เติมข้อมูลจาก QR แล้ว");
  });
});

// CR-097: read-only look at the switch (other workers may be flipping it, so no state is asserted here).
test.describe("settings switch", () => {
  test.use({ storageState: auth("admin") });
  test.skip(({ isMobile }) => isMobile, "one project is enough");

  test("CR-097: ตั้งค่างานซ่อม lists สแกน QR แจ้งซ่อม; bad values are refused", async ({ page, baseURL }) => {
    await page.goto("/settings/repair-options");
    await expect(page.getByRole("switch", { name: "สแกน QR แจ้งซ่อม" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("switch", { name: "ผู้แจ้งส่งกลับให้แก้ได้" })).toBeVisible();
    const admin = await as("admin", baseURL);
    expect((await admin.put(`${SETTINGS}/repair-options`, { data: { qrScanEnabled: "no", qrScanUpdatedAt: null } })).status()).toBe(400);
    expect((await admin.put(`${SETTINGS}/repair-options`, { data: { qrScanEnabled: true, qrScanUpdatedAt: "2020-01-01T00:00:00Z" } })).status()).toBe(409);
    expect((await (await as("employee", baseURL)).put(`${SETTINGS}/repair-options`, { data: { qrScanEnabled: true, qrScanUpdatedAt: null } })).status()).toBe(403);
    await admin.dispose();
  });
});

test.describe("phones (CR-097: the scan switch is system-wide → one serial group)", () => {
test.describe.configure({ mode: "serial" });
test.beforeAll(({}, info) => {
  if (info.project.name !== "mobile") return;
  psql(`INSERT INTO platform.app_settings (key, value) VALUES ('repair.qr_scan_enabled', 'true'::jsonb)
    ON CONFLICT (key) DO UPDATE SET value = 'true'::jsonb, updated_at = now()`);
});

// CR-094 #65 (moved here by CR-097: it needs the switch on)
test.describe("label check", () => {
  test("CR-094 #65: only a genuine signed label resolves; links, old labels and edited signatures are refused", async ({ baseURL, isMobile }) => {
    test.skip(!isMobile, "API only: once (in the serial phone group, the switch must be on)");
    const api = await as("employee", baseURL);
    const resolve = (p: string) => api.get(`${API}/qr?payload=${encodeURIComponent(p)}`);
    const ok = await resolve(payload);
    expect(ok.status(), await ok.text()).toBe(200);
    expect((await ok.json()).data).toEqual({ code });
    const sig = payload.split(".")[2];
    const flipped = `${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`;
    for (const bad of [`${baseURL}/q/${code}`, code, `BAM1.${code}.${flipped}`, `BAM1.OTHER-${code}.${sig}`, `BAM2.${code}.${sig}`, ""]) {
      const res = await resolve(bad);
      expect(res.status(), bad).toBe(404);
      expect((await res.json()).error.code, bad).toBe("QR_INVALID");
    }
    await api.dispose();
  });
});

test.describe("CR-097 switch", () => {
  test.use({ storageState: auth("employee") });
  test.skip(({ isMobile }) => !isMobile, "the scan button is for phones");

  test("off → the tab bar button is greyed and cannot be pressed, S16 shows a notice, #65 answers 409; on → a link again", async ({ page, baseURL }) => {
    const admin = await as("admin", baseURL), employee = await as("employee", baseURL);
    const set = async (on: boolean) => {
      const now = (await (await admin.get(`${SETTINGS}/repair-options`)).json()).data;
      const res = await admin.put(`${SETTINGS}/repair-options`, { data: { qrScanEnabled: on, qrScanUpdatedAt: now.qrScanUpdatedAt } });
      expect(res.status(), await res.text()).toBe(200);
      return (await res.json()).data;
    };
    try {
      expect(await set(false)).toMatchObject({ qrScanEnabled: false, sendBackEnabled: expect.any(Boolean) });
      expect((await (await employee.get("/api/v1/me")).json()).data.features).toEqual({ qrScan: false });
      const qr = await employee.get(`${API}/qr?payload=${encodeURIComponent(payload)}`);
      expect(qr.status()).toBe(409);
      expect((await qr.json()).error.code).toBe("QR_SCAN_DISABLED");

      await page.goto("/repair/my");
      const nav = page.getByTestId("bottom-nav");
      await expect(nav.getByRole("button", { name: "สแกน QR (ปิดใช้งานอยู่)" })).toBeDisabled({ timeout: 30_000 });
      await expect(nav.getByRole("link", { name: "สแกน QR" })).toHaveCount(0);
      await page.goto("/repair/scan");
      await expect(page.getByRole("heading", { name: "ปิดการสแกน QR ชั่วคราว" })).toBeVisible();
      await expect(page.locator("video")).toHaveCount(0);

      expect((await set(true)).qrScanEnabled).toBe(true);
      await page.goto("/repair/my");
      await expect(nav.getByRole("link", { name: "สแกน QR" })).toBeVisible({ timeout: 30_000 });
    } finally {
      psql(`UPDATE platform.app_settings SET value = 'true'::jsonb WHERE key = 'repair.qr_scan_enabled'`);
      await admin.dispose(); await employee.dispose();
    }
  });
});

test.describe("phone camera", () => {
  test.use({
    storageState: auth("employee"),
    permissions: ["camera"],
  });
  test.skip(({ isMobile }) => !isMobile, "the in-app scan is for phones");

  test.beforeEach(async ({ page }) => {
    // The fake camera shows a test pattern; the stub decoder returns whatever the test puts in window.__qr.
    await page.addInitScript(() => {
      (window as unknown as { __qr: string }).__qr = "";
      (window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class {
        static async getSupportedFormats() { return ["qr_code"]; }
        async detect() { const qr = (window as unknown as { __qr: string }).__qr; return qr ? [{ rawValue: qr }] : []; }
      };
    });
  });

  test("AC3 + AC5: tab bar สแกน QR (CR-040) → camera; a foreign QR, an old /q label or an edited signature toasts and keeps scanning; the signed label opens the form and stops the camera", async ({ page }) => {
    await page.goto("/repair/my");
    await page.getByTestId("bottom-nav").getByRole("link", { name: "สแกน QR" }).click();
    await expect(page).toHaveURL(/\/repair\/scan$/);
    await expect(page.getByTestId("qr-scan-line")).toBeAttached({ timeout: 15_000 });

    await page.evaluate((c) => { (window as unknown as { __qr: string }).__qr = `${location.origin}/repair/new?asset=${c}`; }, code);
    await expect(page.getByText("QR นี้ไม่ใช่ของ BAMBAM")).toHaveCount(1);
    await page.waitForTimeout(1000);
    await expect(page.getByText("QR นี้ไม่ใช่ของ BAMBAM")).toHaveCount(1); // not repeated for the same QR
    await expect(page).toHaveURL(/\/repair\/scan$/);

    // CR-094: the old label and a forged one are not BAMBAM's any more
    const setQr = (text: string) => page.evaluate((t) => { (window as unknown as { __qr: string }).__qr = t; }, text);
    await setQr(`${await page.evaluate(() => location.origin)}/q/${code}`);
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/repair\/scan$/);
    const sig = payload.split(".")[2];
    await setQr(`BAM1.${code}.${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`);
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/repair\/scan$/);

    await setQr(payload);
    await expect(page).toHaveURL(new RegExp(`/repair/new\\?asset=${code}$`));
    await expect(banner(page)).toContainText(`${NAME} · ${code}`);
    expect(await page.evaluate(() => [...document.querySelectorAll("video")].some((v) => v.srcObject))).toBe(false);
  });

  test("AC3: a denied camera → เปิดกล้องไม่ได้ with manual entry in the sheet", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
    });
    await page.goto("/repair/scan");
    await expect(page.getByRole("heading", { name: "เปิดกล้องไม่ได้" })).toBeVisible();
    await page.getByRole("button", { name: "กรอกรหัสอุปกรณ์เอง" }).click();
    const sheet = page.getByRole("dialog", { name: "กรอกรหัสอุปกรณ์" });
    await sheet.getByRole("textbox", { name: "รหัสอุปกรณ์" }).fill("XX-NOPE-99");
    await sheet.getByRole("button", { name: "ค้นหา" }).click();
    await expect(sheet.getByText("ไม่พบอุปกรณ์รหัสนี้")).toBeVisible();
    await sheet.getByRole("textbox", { name: "รหัสอุปกรณ์" }).fill(code);
    await sheet.getByRole("button", { name: "ค้นหา" }).click();
    await expect(page).toHaveURL(new RegExp(`/repair/new\\?asset=${code}$`));
    await expect(banner(page)).toContainText("เติมข้อมูลจาก QR แล้ว");
  });
});

// repair CR-090 (owner 2026-12-18): the tab bar is symmetric — every column the same width, สแกน QR in the middle column,
// the same number of tabs on each side. แดชบอร์ด is a top-bar icon on phones (admin), not a tab.
for (const role of ["employee", "admin"] as const) {
  test.describe(`bottom tab bar (${role})`, () => {
    test.use({ storageState: auth(role) });
    test.skip(({ isMobile }) => !isMobile, "the tab bar is for phones");

    test("CR-090: equal columns, the scan button centred with as many tabs on each side", async ({ page }) => {
      await page.goto("/repair/my");
      const nav = page.getByTestId("bottom-nav");
      const scan = nav.getByRole("link", { name: "สแกน QR" });
      await expect(scan).toBeVisible({ timeout: 30_000 });
      const width = page.viewportSize()!.width;
      const cells = nav.locator("ul > li");
      const boxes = await Promise.all((await cells.all()).map(async (c) => (await c.boundingBox())!));
      expect(boxes.length % 2).toBe(1); // tabs · scan · tabs
      for (const b of boxes) expect(Math.abs(b.width - boxes[0].width)).toBeLessThanOrEqual(1);
      const middle = boxes[(boxes.length - 1) / 2];
      expect(Math.abs(middle.x + middle.width / 2 - width / 2)).toBeLessThanOrEqual(2);
      const box = (await scan.boundingBox())!;
      expect(box.x >= middle.x - 1 && box.x + box.width <= middle.x + middle.width + 1).toBe(true);
      await expect(nav.getByRole("link", { name: "แดชบอร์ด" })).toHaveCount(0);
      if (role === "admin") {
        await page.getByTestId("header-dashboard").click();
        await expect(page).toHaveURL(/\/dashboard\/repair$/);
      }
    });
  });
}
});
