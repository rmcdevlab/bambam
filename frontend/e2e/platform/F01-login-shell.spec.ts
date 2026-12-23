import path from "node:path";
import { expect, test } from "@playwright/test";
import { psql } from "../settings/people";

// Stage 0 smoke: F01 login gate → app shell, profile, role switcher (F01-B).
const auth = (role: string) => path.join(__dirname, "..", ".auth", `${role}.json`);

test.describe("signed out", () => {
  test("protected page redirects to S01 login, which does not start SSO by itself", async ({ page }) => {
    await page.goto("/profile");
    await expect(page).toHaveURL(/\/login\?next=%2Fprofile/);
    await expect(page.getByRole("button", { name: "เข้าสู่ระบบ" }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /ทุกเรื่องในที่ทำงาน/ })).toBeVisible(); // D-095: S01 copy from bam-workplace-login-v7.html
  });

  test("login button starts the PKCE flow at RMC SSO", async ({ request }) => {
    const res = await request.get("/api/auth/login?next=%2Fprofile", { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    const location = new URL(res.headers()["location"]);
    expect(location.origin + location.pathname).toBe("https://rmc-sso.cipcloud.net/api/auth/oauth2/authorize");
    expect(location.searchParams.get("client_id")).toBe("bam");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/auth/callback/rmc-sso");
  });

  test("/signed-out never starts login automatically", async ({ page }) => {
    await page.goto("/signed-out");
    await expect(page.getByRole("button", { name: "เข้าสู่ระบบ" })).toBeEnabled();
    await expect(page).toHaveURL(/\/signed-out$/);
  });

  test("CR-089: the login screen never says why the user is there", async ({ page }) => {
    for (const path of ["/signed-out", "/login?reason=expired", "/login?reason=maintenance", "/login?error=1"]) {
      await page.goto(path);
      await expect(page.getByRole("button", { name: "เข้าสู่ระบบ" })).toBeEnabled();
      for (const text of ["ออกจากระบบแล้ว", "เซสชันหมดอายุ", "ปิดปรับปรุงชั่วคราว", "เข้าสู่ระบบไม่สำเร็จ"]) await expect(page.getByText(text)).toHaveCount(0);
    }
  });

  test("API rejects requests without a session", async ({ request }) => {
    const res = await request.get("/api/v1/me");
    expect(res.status()).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHENTICATED");
  });
});

test.describe("employee session", () => {
  test.use({ storageState: auth("employee") });

  test("sees the top navbar with three equal services and their account (CR-010)", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "บริการหลัก" }).filter({ visible: true });
    for (const service of ["แจ้งซ่อม", "จองรถ", "จองห้องประชุม"]) await expect(nav.getByRole("link", { name: service })).toBeVisible();
    await expect(page.getByRole("main").getByText(/สวัสดี คุณวรรณา/)).toBeVisible(); // CR-035 greeting line
    const account = page.getByRole("button", { name: /เมนูบัญชี วรรณา สุขประเสริฐ/ });
    await account.click();
    await expect(page.getByRole("menuitem", { name: "โปรไฟล์" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(account).toBeFocused();
  });

  test("car booking opens the not-yet-open page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "บริการหลัก" }).filter({ visible: true }).getByRole("link", { name: "จองรถ" }).click();
    await expect(page).toHaveURL(/\/car-booking$/);
    await expect(page.getByText("บริการนี้กำลังเตรียมเปิดให้ใช้งาน")).toBeVisible();
  });

  test("logout from the account menu asks to confirm", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /เมนูบัญชี/ }).click();
    await page.getByRole("menuitem", { name: "ออกจากระบบ" }).click();
    await expect(page.getByRole("alertdialog", { name: "ออกจากระบบ?" })).toBeVisible();
    await page.getByRole("button", { name: "ยกเลิก" }).click();
  });

  test("profile shows SSO data, role and the demo-user note", async ({ page }) => {
    await page.goto("/profile");
    await expect(page.getByText("ข้อมูลจาก RMC SSO").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("พนักงานทั่วไป").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("คุณกำลังใช้ผู้ใช้ตัวอย่างในโหมดทดสอบ")).toBeVisible();
    await expect(page.getByText("หมวดงานที่รับผิดชอบ")).toHaveCount(0);
  });

  test("owner 2026-12-11: the SSO picture replaces the initials in the account button and on the profile", async ({ page }) => {
    const dot = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    psql(`UPDATE platform.users SET picture_url = '${dot}' WHERE employee_code = 'DEMO-EMPLOYEE'`);
    try {
      await page.goto("/profile");
      await expect(page.getByRole("button", { name: /เมนูบัญชี วรรณา สุขประเสริฐ/ }).locator(`img[src="${dot}"]`)).toBeVisible();
      await expect(page.getByRole("main").locator(`img[src="${dot}"]`).filter({ visible: true }).first()).toBeVisible();
    } finally {
      psql(`UPDATE platform.users SET picture_url = NULL WHERE employee_code = 'DEMO-EMPLOYEE'`);
    }
  });
});

test.describe("role switcher", () => {
  test.use({ storageState: async ({}, provide, testInfo) => provide(auth(`switch-${testInfo.project.name}`)) });

  // repair CR-066: no technician role — the switcher has no ช่างเทคนิค; switch to หัวหน้าแม่บ้าน instead.
  test("switching to housekeeper lead reloads Home as that demo user; no ช่างเทคนิค in the switcher", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /กำลังดูในบทบาท: พนักงานทั่วไป/ }).click();
    await expect(page.getByRole("radio", { name: /ช่างเทคนิค/ })).toHaveCount(0);
    await page.getByRole("radio", { name: /หัวหน้าแม่บ้าน/ }).click();
    await page.getByRole("button", { name: "สลับบทบาท" }).click();
    await expect(page.getByText("กำลังดูในบทบาท หัวหน้าแม่บ้าน")).toBeVisible();
    await page.goto("/profile");
    await expect(page.getByText("มาลี ทองดี").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("หมวดงานที่รับผิดชอบ")).toHaveCount(0);
  });
});

test.describe("admin session", () => {
  test.use({ storageState: auth("admin") });

  test("repair section nav shows the admin repair menu (CR-010, CR-053 no ภาพรวมอาคาร)", async ({ page }) => {
    await page.goto("/repair/my");
    const nav = page.getByRole("navigation", { name: "เมนูงานซ่อม" });
    await expect(nav.getByRole("link", { name: "งานทั้งหมด" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "ภาพรวมอาคาร" })).toHaveCount(0);
  });
});
