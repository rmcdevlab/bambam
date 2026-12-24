import { expect, test } from "@playwright/test";
import { API, as, assess, attachPhoto, auth, confirmPopup, fillPlace, mp4, PNG, placeIds, submitReady, tag, uploadPhoto, uploadVideo } from "./helpers";

// CR-099 (owner 2026-12-24): one video clip (≤ 20 s, ≤ 50 MB, MP4 / MOV) with the report and with every step that takes
// photos; S07 plays it (#67 answers HTTP Range — iOS Safari needs 206). e2e stores files on disk (FILE_STORAGE local).

test.describe("API", () => {
  test("upload checks type and length; the clip plays with Range; one submission only", async ({ baseURL }, info) => {
    const employee = await as("employee", baseURL);
    const admin = await as("admin", baseURL);

    const tooLong = await employee.post(`${API}/videos`, { multipart: { file: { name: "long.mp4", mimeType: "video/mp4", buffer: mp4(25) } } });
    expect([tooLong.status(), (await tooLong.json()).error.code]).toEqual([400, "VIDEO_TOO_LONG"]);
    const photo = await employee.post(`${API}/videos`, { multipart: { file: { name: "a.png", mimeType: "image/png", buffer: PNG } } });
    expect([photo.status(), (await photo.json()).error.code]).toEqual([400, "VIDEO_TYPE_NOT_ALLOWED"]);
    // 20.4 s is labelled 0:20 by phones: accepted
    const edge = await employee.post(`${API}/videos`, { multipart: { file: { name: "edge.mp4", mimeType: "video/mp4", buffer: mp4(20.4) } } });
    expect(edge.status()).toBe(201);
    expect((await edge.json()).data.durationSec).toBe(20.4);

    const videoId = await uploadVideo(employee, 5);
    const ids = await placeIds(employee);
    const created = await employee.post(`${API}/tickets`, { data: { categoryId: ids.categoryId, symptomIds: [ids.symptomId], buildingId: ids.buildingId,
      floorId: ids.floorId, roomId: ids.roomId, locationDetail: tag(info), photoIds: [await uploadPhoto(employee)], videoId } });
    expect(created.status(), await created.text()).toBe(201);
    const ticket = (await created.json()).data;
    expect(ticket.video).toMatchObject({ id: videoId, durationSec: 5 });

    // Whole file (200, Accept-Ranges) and a range (206) — for the reporter and for an Admin.
    for (const who of [employee, admin]) {
      const whole = await who.get(ticket.video.url.replace(/^.*\/api\/v1/, "/api/v1"));
      expect(whole.status()).toBe(200);
      expect(whole.headers()["accept-ranges"]).toBe("bytes");
      expect(whole.headers()["content-type"]).toBe("video/mp4");
      const size = (await whole.body()).length;
      const part = await who.get(`${API}/videos/${videoId}`, { headers: { Range: "bytes=0-9" } });
      expect(part.status()).toBe(206);
      expect(part.headers()["content-range"]).toBe(`bytes 0-9/${size}`);
      expect((await part.body()).length).toBe(10);
      const tail = await who.get(`${API}/videos/${videoId}`, { headers: { Range: "bytes=-4" } });
      expect([tail.status(), tail.headers()["content-range"]]).toEqual([206, `bytes ${size - 4}-${size - 1}/${size}`]);
      const past = await who.get(`${API}/videos/${videoId}`, { headers: { Range: `bytes=${size}-` } });
      expect(past.status()).toBe(416);
    }

    // A progress update carries its own clip; the timeline event shows it.
    await assess(admin, ticket.id);
    // An attached clip (and somebody else's) cannot go with another submission.
    const again = await admin.post(`${API}/tickets/${ticket.id}/progress`, { data: { note: "ซ้ำ", photoIds: [], videoId } });
    expect([again.status(), (await again.json()).error.code]).toEqual([422, "VIDEO_NOT_FOUND"]);
    const progressClip = await uploadVideo(admin, 3);
    const updated = await admin.post(`${API}/tickets/${ticket.id}/progress`, { data: { note: "สั่งอะไหล่แล้ว", photoIds: [], videoId: progressClip } });
    expect(updated.status(), await updated.text()).toBe(200);
    const event = (await updated.json()).data.timeline.find((e: { type: string }) => e.type === "progress_updated");
    expect(event.video).toMatchObject({ id: progressClip, durationSec: 3 });

    // Somebody else's unattached clip cannot be attached.
    const foreign = await uploadVideo(admin, 2);
    const stolen = await employee.post(`${API}/tickets`, { data: { categoryId: ids.categoryId, symptomIds: [ids.symptomId], buildingId: ids.buildingId,
      floorId: ids.floorId, roomId: ids.roomId, locationDetail: tag(info, "other"), photoIds: [await uploadPhoto(employee)], videoId: foreign } });
    expect([stolen.status(), (await stolen.json()).error.code]).toEqual([422, "VIDEO_NOT_FOUND"]);
  });
});

test.describe("S03 → S07", () => {
  test.use({ storageState: auth("employee") });

  test("a clip picked on S03 is sent with the report and shown on S07", async ({ page }, info) => {
    test.slow(); // first visits compile on `next dev`
    await fillPlace(page, tag(info));
    await attachPhoto(page);
    const send = page.locator('[data-step="send"]');
    const uploads: string[] = [];
    page.on("request", (r) => { if (r.method() === "POST" && r.url().endsWith(`${API}/videos`)) uploads.push(r.url()); });
    await send.locator('input[type=file][accept^="video"]').first().setInputFiles({ name: "IMG_0001.MP4", mimeType: "video/mp4", buffer: mp4(6) });
    await expect(send.locator('[data-clip-status="ready"]')).toBeVisible({ timeout: 15_000 });
    expect(uploads).toHaveLength(0); // CR-026 A1: nothing goes up before the form is sent
    await submitReady(page, "ยืนยันส่งแจ้งซ่อม");
    await confirmPopup(page, "ส่งแจ้งซ่อม");
    await expect(page).toHaveURL(/\/repair\/new\/done\?id=/, { timeout: 30_000 });
    expect(uploads).toHaveLength(1);
    const id = new URL(page.url()).searchParams.get("id")!;
    await page.goto(`/repair/tickets/${id}`);
    // The test file has no tracks, so the browser cannot play it: S07 offers the download instead.
    await expect(page.getByText("คลิปที่แนบ · 0:06").first()).toBeVisible({ timeout: 15_000 });
  });

  test("a clip longer than 20 seconds is refused when the form is sent", async ({ page }, info) => {
    test.slow(); // first visits compile on `next dev`
    await fillPlace(page, tag(info));
    await attachPhoto(page);
    const send = page.locator('[data-step="send"]');
    // A test file the browser cannot read: the server answers VIDEO_TOO_LONG when the form is sent.
    await send.locator('input[type=file][accept^="video"]').first().setInputFiles({ name: "long.mp4", mimeType: "video/mp4", buffer: mp4(30) });
    await expect(send.locator('[data-clip-status="ready"]')).toBeVisible({ timeout: 15_000 });
    await submitReady(page, "ยืนยันส่งแจ้งซ่อม");
    await confirmPopup(page, "ส่งแจ้งซ่อม");
    await expect(send.getByText("คลิปยาวเกิน 20 วินาที ตัดให้สั้นลงก่อนแนบ").first()).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/repair\/new$/);
  });
});

test("an unattached clip opens only for its uploader", async ({ baseURL }) => {
  const employee = await as("employee", baseURL);
  const videoId = await uploadVideo(employee, 2);
  // Not attached yet: only its uploader may open it.
  const admin = await as("admin", baseURL);
  const res = await admin.get(`${API}/videos/${videoId}`);
  expect(res.status()).toBe(403);
});
