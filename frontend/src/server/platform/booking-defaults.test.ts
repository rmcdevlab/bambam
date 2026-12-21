import { test } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { bookingEmail, costCenterPaymentClaim } from "./booking-defaults";
import { getContactController, saveContactController } from "../car_booking/controller";
import { getContact } from "../car_booking/contact";
import { upsertSSO, createSession } from "./service";
import { pool } from "./db";
import { migrate } from "../../../scripts/migrations";
import { testConfig } from "./test-config";
import { aokReadPath, forwardAok } from "./aok";
import { createLocalAokSession } from "./aok-session";
import { AOK_ID_TOKEN_HEADER, AOK_ACCESS_TOKEN_HEADER } from "@/lib/aok-mode";

const original = { ...process.env };
test.afterEach(() => { process.env = { ...original }; });

test("booking defaults normalize only email; Cost Center fallback accepts verified string claims and preserves leading zeros", () => {
  assert.equal(bookingEmail(" Person@Example.com "), "person@example.com");
  for (const bad of [null, "", " ", "invalid", "a b@example.com"]) assert.equal(bookingEmail(bad), null);
  assert.equal(costCenterPaymentClaim({ COSTCENTER_PAYMENT: " 001234 " }, { COSTCENTER_PAYMENT: "999" }), "001234");
  assert.equal(costCenterPaymentClaim({ COSTCENTER_PAYMENT: " " }, { COSTCENTER_PAYMENT: "000042" }), "000042");
  for (const bad of [undefined, null, 1234, {}, [], " ", "x".repeat(101)]) {
    assert.equal(costCenterPaymentClaim({ COSTCENTER_PAYMENT: bad }, {}), null);
  }
});

test("own-contact GET/PATCH and SSO fallback use isolated PostgreSQL and preserve other users' defaults", async () => {
  const url = new URL(testConfig.DATABASE_URL);
  if (!/(?:_e2e|_test)(?:_|$)/.test(url.pathname)) throw new Error("Use a dedicated test database");
  Object.assign(process.env, testConfig, { is_aok: "false", SUPER_ADMIN_EMPLOYEE_CODES: "" });
  const db = pool(), suffix = randomUUID();
  await migrate(db);
  const emailA = `defaults-a-${suffix}@example.com`, emailB = `defaults-b-${suffix}@example.com`;
  const codeA = `DEFAULTS-A-${suffix}`, codeB = `DEFAULTS-B-${suffix}`, codeMissing = `DEFAULTS-NOEMAIL-${suffix}`;
  const ids: string[] = [];
  try {
    await db.query("INSERT INTO platform.user_booking_defaults(email,phone_number,cost_center) VALUES($1,'0822222222','000999')", [emailB]);
    const a = await upsertSSO(codeA, { USER: codeA, EMAIL: ` ${emailA.toUpperCase()} `, COSTCENTER_PAYMENT: "001234" }, {}); ids.push(a.id);
    const b = await upsertSSO(codeB, { USER: codeB, EMAIL: emailB, COSTCENTER_PAYMENT: "must-not-overwrite" }, {}); ids.push(b.id);
    assert.equal((await getContact(a)).costCenter, "001234");
    assert.deepEqual(await getContact(b), { phoneNumber: "0822222222", costCenter: "000999" });
    const session = await createSession(a.id);
    const headers = { cookie: `bam_session=${session.token}`, origin: "http://localhost:3000", "content-type": "application/json" };
    const read = () => getContactController(new NextRequest(`http://localhost:3000/api/v1/car-booking/contact?email=${emailB}`, { headers }));
    const patch = (body: unknown, extra: Record<string, string> = {}) => saveContactController(new NextRequest("http://localhost:3000/api/v1/car-booking/contact", {
      method: "PATCH", headers: { ...headers, ...extra }, body: JSON.stringify(body),
    }));
    assert.equal((await getContactController(new NextRequest("http://localhost:3000/api/v1/car-booking/contact"))).status, 401);
    const initial = await read();
    assert.equal(initial.status, 200);
    assert.equal(initial.headers.get("cache-control"), "no-store");
    assert.deepEqual((await initial.json()).data, { phoneNumber: null, costCenter: "001234", canSavePhone: true });
    assert.equal((await patch({ phoneNumber: " 081-000-0000 " })).status, 200);
    assert.deepEqual((await (await read()).json()).data, { phoneNumber: "081-000-0000", costCenter: "001234", canSavePhone: true });
    assert.deepEqual(await getContact(b), { phoneNumber: "0822222222", costCenter: "000999" });
    for (const body of [null, [], {}, { phoneNumber: 1234 }, { phoneNumber: " " }, { phoneNumber: "x".repeat(101) },
      { phoneNumber: "0811111111", email: emailB }, { phoneNumber: "0811111111", costCenter: "OTHER" }, { phoneNumber: "x".repeat(5000) }]) {
      assert.equal((await patch(body)).status, 400);
    }
    const invalidOrigins: Record<string, string>[] = [{ origin: "https://hostile.example" }, { origin: "" }, { "sec-fetch-site": "cross-site" }];
    for (const extra of invalidOrigins) {
      assert.equal((await patch({ phoneNumber: "0811111111" }, extra)).status, 403);
    }
    await upsertSSO(codeA, { USER: codeA, EMAIL: emailA, COSTCENTER_PAYMENT: "999999" }, {});
    assert.deepEqual(await getContact(a), { phoneNumber: "081-000-0000", costCenter: "001234" });
    await assert.rejects(getContact({ ...a, permissions: [] }), { code: "FORBIDDEN" });
    const missing = await upsertSSO(codeMissing, { USER: codeMissing, COSTCENTER_PAYMENT: "001234" }, {}); ids.push(missing.id);
    const noEmailSession = await createSession(missing.id);
    assert.equal((await getContactController(new NextRequest("http://localhost:3000/api/v1/car-booking/contact", {
      headers: { cookie: `bam_session=${noEmailSession.token}` },
    }))).status, 422);
    // A missing/invalid claim neither creates a default nor fails login.
    await db.query("DELETE FROM platform.user_booking_defaults WHERE email=$1", [emailA]);
    await upsertSSO(codeA, { USER: codeA, EMAIL: emailA, COSTCENTER_PAYMENT: 1234 }, {});
    assert.deepEqual(await getContact(a), { phoneNumber: null, costCenter: null });
  } finally {
    await db.query("DELETE FROM platform.user_booking_defaults WHERE email=ANY($1::text[])", [[emailA, emailB]]);
    await db.query("DELETE FROM platform.sessions WHERE user_id=ANY($1::uuid[])", [ids]);
    await db.query("DELETE FROM platform.user_roles WHERE employee_code=ANY($1::text[])", [[codeA, codeB, codeMissing]]);
    await db.query("DELETE FROM platform.users WHERE id=ANY($1::uuid[])", [ids]);
  }
});

test("AOK allows only own-contact GET and keeps contact writes forbidden before fetching", async () => {
  process.env = { ...original, is_aok: "true", APP_ENV: "development", secret_key: "a".repeat(64) };
  assert.ok(aokReadPath("/api/v1/car-booking/contact"));
  assert.ok(!aokReadPath("/api/v1/car-booking/contacts"));
  const session = createLocalAokSession({ idToken: "signed-person-proof", accessToken: "verified-person-access", expires: new Date(Date.now() + 60_000) });
  const request = new NextRequest("http://localhost:3000/api/v1/car-booking/contact", { headers: { cookie: `bam_session=${session.token}` } });
  const response = await forwardAok(request, async (_url, init) => {
    const headers = new Headers(init?.headers);
    assert.equal(headers.get(AOK_ID_TOKEN_HEADER), "signed-person-proof");
    assert.equal(headers.get(AOK_ACCESS_TOKEN_HEADER), "verified-person-access");
    return Response.json({ data: { phoneNumber: null, costCenter: "001234", canSavePhone: false } }, { headers: { "X-Bambam-Aok-Protocol": "3" } });
  });
  assert.equal((await response.json()).data.canSavePhone, false);
  assert.equal((await forwardAok(new NextRequest(request.url, { method: "PATCH", headers: request.headers }), async () => {
    throw new Error("Contact writes must never reach production in AOK mode");
  })).status, 403);
});
