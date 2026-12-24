import { test } from "@playwright/test";
import assert from "node:assert/strict";
import { boxContent,boxDelete,BoxError,boxList,boxUpload } from "./cpacbox";

// repair CR-098: the CPAC BOX client against a fake server (no network).
const env = { CPACBOX_API_URL: "https://box.test/api/v1/", CPACBOX_API_TOKEN: "test-token", CPACBOX_FOLDER_ID: "0193a1b2-c3d4-4e5f-8a9b-0c1d2e3f4a5b" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("upload sends raw bytes with the token, name, folder and allow_duplicate; returns the file", async () => {
  const data = new Uint8Array([1, 2, 3]);
  const file = await boxUpload(data, "a b.jpg", "image/jpeg", async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin + url.pathname, "https://box.test/api/v1/files");
    assert.equal(url.searchParams.get("name"), "a b.jpg");
    assert.equal(url.searchParams.get("allow_duplicate"), "true");
    assert.equal(url.searchParams.get("folder_id"), env.CPACBOX_FOLDER_ID);
    assert.equal(init?.method, "POST");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("authorization"), "Bearer test-token");
    assert.equal(headers.get("content-type"), "image/jpeg");
    assert.deepEqual(new Uint8Array(init?.body as Uint8Array), data);
    return json({ id: "f1", name: "a b.jpg", size_bytes: 3, sha256: "abc", mime_type: "image/jpeg" }, 201);
  }, env);
  assert.equal(file.id, "f1");
});

test("no folder → no folder_id; no token → not_configured without any request", async () => {
  await boxUpload(new Uint8Array([1]), "x.png", "image/png", async input => {
    assert.equal(new URL(String(input)).searchParams.has("folder_id"), false);
    return json({ id: "f2" }, 201);
  }, { CPACBOX_API_TOKEN: "t" });
  await assert.rejects(boxUpload(new Uint8Array([1]), "x.png", "image/png", async () => { throw new Error("must not be called"); }, {}),
    (e: unknown) => e instanceof BoxError && e.code === "not_configured");
});

test("errors carry status and CPAC BOX code; network failure is status 0; message never has the token", async () => {
  await assert.rejects(boxUpload(new Uint8Array([1]), "x.png", "image/png", async () => json({ error: { code: "quota_exceeded", message: "full" } }, 429), env),
    (e: unknown) => e instanceof BoxError && e.status === 429 && e.code === "quota_exceeded" && !e.message.includes("test-token"));
  await assert.rejects(boxContent("f1", async () => { throw new TypeError("fetch failed"); }, env),
    (e: unknown) => e instanceof BoxError && e.status === 0 && e.code === "network");
});

test("content keeps the CPAC BOX content type and passes Range; delete treats 404 as done", async () => {
  const response = await boxContent("id/with slash", async (input, init) => {
    assert.equal(String(input), "https://box.test/api/v1/files/id%2Fwith%20slash/content");
    assert.equal(new Headers(init?.headers).get("range"), "bytes=0-3");
    return new Response(new Uint8Array([9, 9]), { status: 206, headers: { "content-type": "image/jpeg" } });
  }, env, { Range: "bytes=0-3" });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("content-type"), "image/jpeg");
  await boxDelete("gone", async () => json({ error: { code: "not_found" } }, 404), env);
  await assert.rejects(boxDelete("x", async () => json({ error: { code: "storage_unavailable" } }, 503), env), (e: unknown) => e instanceof BoxError && e.status === 503);
});

test("list follows next_cursor across pages", async () => {
  const seen: string[] = [];
  const pages: Record<string, unknown> = { "": { items: [{ id: "a" }, { id: "b" }], next_cursor: "c2" }, c2: { items: [{ id: "c" }], next_cursor: null } };
  for await (const f of boxList(async input => {
    const url = new URL(String(input));
    assert.equal(url.searchParams.get("all"), "true");
    return json(pages[url.searchParams.get("cursor") ?? ""]);
  }, env)) seen.push(f.id);
  assert.deepEqual(seen, ["a", "b", "c"]);
});
