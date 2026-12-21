import { expect, test, type APIRequestContext } from "@playwright/test";
import { psql } from "../settings/people";
import { API, as, auth, placeIds, tag, uploadPhoto } from "./helpers";

// TEMP (delete after use): owner case — an Admin reports a team job, another Admin looks after it, ส่งต่อให้ช่าง →
// the blue reporter band shows โยกงาน; its label must be readable.
const SHOTS = "C:/Users/pithawat/AppData/Local/Temp/claude/s/387567719952/scratchpad";
const myId = async (api: APIRequestContext) => (await (await api.get("/api/v1/me")).json()).data.id as string;

test.use({ storageState: auth("cr065-second") });
test("look", async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== "desktop");
  test.slow();
  const me = await as("super_admin", baseURL);
  const ids = await placeIds(me);
  const res = await me.post(`${API}/tickets`, { data: { categoryId: ids.categoryId, symptomIds: [ids.symptomId], buildingId: ids.buildingId, floorId: ids.floorId,
    roomId: ids.roomId, locationDetail: tag(info), photoIds: [await uploadPhoto(me)], teamHandled: { mode: "open" } } });
  expect(res.status()).toBe(201);
  const t = (await res.json()).data;
  psql(`UPDATE repair.tickets SET owner_admin_id = '${await myId(await as("admin", baseURL))}', reporter_id = '${await myId(await as("cr065-second", baseURL))}' WHERE id = '${t.id}'`);
  await page.goto(`/repair/tickets/${t.id}`);
  await page.getByRole("button", { name: /ส่งต่อให้ช่าง/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "ส่งต่องานนี้ให้ช่าง?" });
  await dialog.getByLabel(/เหตุผลที่ส่งต่อ/).fill("ทีมแก้เองไม่ได้");
  await dialog.getByRole("button", { name: "ส่งต่อให้ช่าง" }).click();
  await expect(page.getByText("ส่งต่อให้ช่างแล้ว").first()).toBeVisible();
  const move = page.getByRole("button", { name: /^โยกงาน/ });
  await expect(move).toBeVisible();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1000);
  console.log("band:", await move.evaluate((el) => el.closest("section")?.className ?? "no section"));
  await page.screenshot({ path: `${SHOTS}/owner-case.png` });
  await move.evaluate((el) => el.setAttribute("data-slot", "dropdown-menu-trigger")); // the old markup
  await page.waitForTimeout(500);
  console.log("old markup:", await move.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color].join(" | ")));
  await move.evaluate((el) => el.setAttribute("data-slot", "button"));
  await page.waitForTimeout(500);
  console.log("move:", await move.evaluate((el) => [el.getAttribute("data-slot"), getComputedStyle(el).backgroundColor, getComputedStyle(el).color].join(" | ")));
});
