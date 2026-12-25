import { expect, test } from "@playwright/test";
import { API, as, auth, confirmPopup, fillPlace, mp4, placeIds, submitReady, tag, uploadPhoto, uploadVideo } from "./helpers";

// CR-100 (owner 2026-12-25): S03 needs photos or the clip (or both) — at least one, not a photo every time.
// The same for a team result closed on S03 (`ปิดงานเลย`).

test("API #5: photos, a clip or both — nothing attached is refused", async ({ baseURL }, info) => {
  const employee = await as("employee", baseURL);
  const ids = await placeIds(employee);
  const base = { categoryId: ids.categoryId, symptomIds: [ids.symptomId], buildingId: ids.buildingId, floorId: ids.floorId, roomId: ids.roomId };

  const nothing = await employee.post(`${API}/tickets`, { data: { ...base, locationDetail: tag(info, "none"), photoIds: [] } });
  expect(nothing.status()).toBe(400);
  expect((await nothing.json()).error.fields).toMatchObject({ photoIds: "MIN_ITEMS" });

  const clipOnly = await employee.post(`${API}/tickets`, { data: { ...base, locationDetail: tag(info, "clip"), photoIds: [], videoId: await uploadVideo(employee, 4) } });
  expect(clipOnly.status(), await clipOnly.text()).toBe(201);
  const ticket = (await clipOnly.json()).data;
  expect(ticket.photos).toEqual([]);
  expect(ticket.video).toMatchObject({ durationSec: 4 });

  const photoOnly = await employee.post(`${API}/tickets`, { data: { ...base, locationDetail: tag(info, "photo"), photoIds: [await uploadPhoto(employee)] } });
  expect(photoOnly.status(), await photoOnly.text()).toBe(201);
});

test("API #5 team: the result closed now takes after photos or a clip", async ({ baseURL }, info) => {
  const lead = await as("housekeeper_lead", baseURL);
  const ids = await placeIds(lead);
  const base = { categoryId: ids.categoryId, symptomIds: [ids.symptomId], buildingId: ids.buildingId, floorId: ids.floorId, roomId: ids.roomId };

  const bare = await lead.post(`${API}/tickets`, { data: { ...base, locationDetail: tag(info, "bare"), videoId: await uploadVideo(lead, 2),
    teamHandled: { mode: "close", note: "เช็ดพื้นแล้ว", photoIds: [] } } });
  expect(bare.status()).toBe(400);
  expect((await bare.json()).error.fields).toMatchObject({ "teamHandled.photoIds": "MIN_ITEMS" });

  const clips = await lead.post(`${API}/tickets`, { data: { ...base, locationDetail: tag(info, "clips"), videoId: await uploadVideo(lead, 2),
    teamHandled: { mode: "close", note: "เช็ดพื้นแล้ว", photoIds: [], videoId: await uploadVideo(lead, 3) } } });
  expect(clips.status(), await clips.text()).toBe(201);
  const ticket = (await clips.json()).data;
  expect([ticket.status, ticket.photos.length]).toEqual(["closed", 0]);
});

test.describe("S03 → S07", () => {
  test.use({ storageState: auth("employee") });

  test("a report with a clip and no photo is sent; S07 says the clip stands in for photos", async ({ page }, info) => {
    test.slow(); // first visits compile on `next dev`
    await fillPlace(page, tag(info));
    await page.getByRole("button", { name: "ถัดไป" }).click();
    const send = page.locator('[data-step="send"]');
    await expect(page.locator("#step-missing")).toHaveText("แนบรูปปัญหาหรือคลิปอย่างน้อย 1 อย่าง");
    await expect(send.locator("#photo-hint")).toHaveText("แนบรูปหรือคลิปอย่างน้อย 1 อย่างก่อนส่ง");
    await send.locator('input[type=file][accept^="video"]').first().setInputFiles({ name: "IMG_0002.MP4", mimeType: "video/mp4", buffer: mp4(5) });
    await expect(send.locator('[data-clip-status="ready"]')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("#step-missing")).toHaveCount(0);
    await submitReady(page, "ยืนยันส่งแจ้งซ่อม");
    await confirmPopup(page, "ส่งแจ้งซ่อม");
    await expect(page).toHaveURL(/\/repair\/new\/done\?id=/, { timeout: 30_000 });
    const id = new URL(page.url()).searchParams.get("id")!;
    await page.goto(`/repair/tickets/${id}`);
    await expect(page.getByText("คลิปที่แนบ · 0:05").first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("แนบคลิปแทนรูป").first()).toBeVisible();
  });
});
