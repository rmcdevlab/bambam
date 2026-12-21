import { test } from "@playwright/test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { SignJWT } from "jose";
import { NextRequest } from "next/server";
import { AOK_ACCESS_TOKEN_HEADER, AOK_ID_TOKEN_HEADER, AOK_VIEW_ROLE_HEADER } from "@/lib/aok-mode";
import { proxy } from "../../proxy";
import { AOK_HEADER, forwardAok } from "./aok";
import { createLocalAokSession, localAokSession } from "./aok-session";
import { callback, login, logout } from "./auth";
import { authConfig } from "./config";
import { challenge, verifyFlow } from "./crypto";
import { pool } from "./db";
import { findSession } from "./repository";
import { resolveRequest } from "./service";
import { exchangeSSO } from "./sso";
import { testConfig } from "./test-config";

const key = "k".repeat(64);
const production = { ...testConfig, NODE_ENV: "test" as const, is_aok: "false", SUPER_ADMIN_EMPLOYEE_CODES: "",
  AOK_SECRET_KEY_HASH: createHash("sha256").update(key).digest("hex"), AOK_EMPLOYEE_CODE: "LEGACY-ADMIN" };
const local = { ...testConfig, NODE_ENV: "test" as const, is_aok: "true", APP_ENV: "development", DATABASE_URL: "", secret_key: key,
  SSO_REDIRECT_URI: "http://localhost:3000/api/auth/callback/rmc-sso", SSO_POST_LOGOUT_REDIRECT_URI: "http://localhost:3000/signed-out" };
const original = { ...process.env }, originalFetch = globalThis.fetch;
test.afterEach(() => { process.env = { ...original }; globalThis.fetch = originalFetch; });

test("local auth uses private SSO config, signed PKCE, registered localhost and no database", async () => {
  process.env = { ...local };
  assert.doesNotThrow(() => authConfig());
  assert.doesNotThrow(() => authConfig({ ...local, SSO_REDIRECT_URI: "http://localhost:3147/api/auth/callback/rmc-sso", SSO_POST_LOGOUT_REDIRECT_URI: "http://localhost:3147/signed-out" }));
  assert.throws(() => authConfig({ ...local, SSO_CLIENT_SECRET: undefined }), /Invalid AOK SSO configuration/);
  assert.throws(() => pool(), /disabled in API mode/);
  const response = await login(new NextRequest("http://localhost:3000/api/auth/login?next=/repair/my"));
  const flow = verifyFlow(local.APP_SESSION_SECRET!, response.cookies.get("bam_oidc")!.value);
  assert.equal(new URL(response.headers.get("location")!).searchParams.get("code_challenge"), challenge(flow.v));
  assert.equal(flow.n, "/repair/my");
  assert.match(response.headers.get("set-cookie")!, /HttpOnly/);
  assert.match(response.headers.get("set-cookie")!, /Secure/);
  assert.match(proxy(new NextRequest("http://localhost:3000/repair/my")).headers.get("location")!, /\/login\?next=/);
  assert.equal(proxy(new NextRequest("http://localhost:3000/signed-out")).status, 200);
  assert.equal(proxy(new NextRequest("http://127.0.0.1:3000/login", { headers: { host: "127.0.0.1:3000" } })).headers.get("location"), "http://localhost:3000/login");
  assert.equal(proxy(new NextRequest("http://external.test/repair/my")).status, 403);
  globalThis.fetch = async () => { throw new Error("bad state must not fetch"); };
  const denied = await callback(new NextRequest("http://localhost:3000/api/auth/callback/rmc-sso?state=wrong&code=code", {
    headers: { cookie: `bam_oidc=${response.cookies.get("bam_oidc")!.value}` },
  }));
  assert.equal(denied.headers.get("location"), "/login?error=state_mismatch");
});

test("local callback exchanges directly with SSO; API resolves each user's current production permissions; logout stays local", async () => {
  process.env = { ...production };
  const db = pool(), originalQuery = db.query, originalConnect = db.connect;
  let person = "PERSON-A", mismatch = false, tamper = false, allowAll = true;
  const calls: string[] = [], verifiers = new Map<string, string>();
  const query = async (sql: string, args: unknown[] = []) => {
    if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [] };
    assert.ok(!sql.includes("platform.sessions"), "AOK sessions must never reach a database");
    if (sql.includes("INSERT INTO platform.users")) return { rows: [{ id: args[0] }] };
    // CR-088 view-role lookup.
    if (sql.includes("FROM platform.roles r WHERE r.key=$1")) {
      return { rows: args[0] === "employee" ? [{ key: "employee", name: "พนักงานทั่วไป", permissions: [] }]
        : args[0] === "admin" ? [{ key: "admin", name: "Admin", permissions: ["repair.ticket.view_all"] }] : [] };
    }
    assert.ok(sql.includes("WHERE u.id=$1"));
    return { rows: [{ id: args[0], employee_code: args[0], role: args[0] === "PERSON-A" ? "admin" : "employee",
      permissions: args[0] === "PERSON-A" && allowAll ? ["repair.ticket.view_all"] : [] }] };
  };
  db.query = query as typeof db.query;
  db.connect = (async () => ({ query, release() {} })) as unknown as typeof db.connect;
  globalThis.fetch = async (input, init) => {
    const url = String(input); calls.push(url);
    assert.ok(!url.includes("/api/auth/aok/"), "never delegate SSO exchange to production BAMBAM");
    if (url === local.SSO_TOKEN_URL) {
      assert.equal(process.env.is_aok, "true");
      const body = new URLSearchParams(String(init?.body));
      assert.equal(body.get("code_verifier"), verifiers.get(body.get("code")!));
      assert.equal(body.get("client_secret"), local.SSO_CLIENT_SECRET);
      assert.equal(body.get("redirect_uri"), local.SSO_REDIRECT_URI);
      const token = await new SignJWT({ sub: person, aud: "bam", exp: Math.floor(Date.now() / 1000) + 600 })
        .setProtectedHeader({ alg: "HS256" }).sign(new TextEncoder().encode(tamper ? "wrong-key" : local.SSO_CLIENT_SECRET));
      return Response.json({ access_token: `access-for-${person}`, id_token: token, expires_in: 600 });
    }
    assert.equal(url, local.SSO_USERINFO_URL);
    const subject = new Headers(init?.headers).get("Authorization")!.replace("Bearer access-for-", "");
    return Response.json({ sub: mismatch ? "another-person" : subject, USER: subject });
  };
  try {
    const issued: string[] = [];
    for (person of ["PERSON-A", "PERSON-B"]) {
      process.env = { ...local };
      const start = await login(new NextRequest("http://localhost:3000/api/auth/login"));
      const cookie = start.cookies.get("bam_oidc")!.value, flow = verifyFlow(local.APP_SESSION_SECRET!, cookie);
      verifiers.set(person, flow.v);
      const response = await callback(new NextRequest(`http://localhost:3000/api/auth/callback/rmc-sso?state=${flow.s}&code=${person}`, { headers: { cookie: `bam_oidc=${cookie}` } }));
      assert.equal(response.headers.get("location"), "/");
      const token = response.cookies.get("bam_session")!.value; issued.push(token);
      assert.ok(!response.headers.get("set-cookie")!.includes("access-for-"));
      assert.throws(() => pool(), /disabled in API mode/);
      const proof = localAokSession(token);
      process.env = { ...production };
      const request = new NextRequest("https://prod.test/api/v1/me", { headers: { [AOK_HEADER]: key,
        [AOK_ID_TOKEN_HEADER]: proof.idToken, [AOK_ACCESS_TOKEN_HEADER]: proof.accessToken, "x-employee-code": "LEGACY-ADMIN" } });
      const principal = await resolveRequest(request);
      assert.equal(principal.user.employee_code, person);
      assert.equal(principal.user.role, person === "PERSON-A" ? "admin" : "employee");
      // CR-088: the view-role header downgrades the same person; it never raises a role.
      const withRole = (role: string) => new NextRequest(request.url, { headers: { ...Object.fromEntries(request.headers), [AOK_VIEW_ROLE_HEADER]: role } });
      if (person === "PERSON-A") {
        const viewed = (await resolveRequest(withRole("employee"))).user;
        assert.deepEqual([viewed.employee_code, viewed.role, viewed.role_name, viewed.permissions], [person, "employee", "พนักงานทั่วไป", []]);
      } else await assert.rejects(resolveRequest(withRole("admin")), /view role not allowed/);
      if (person === "PERSON-A") {
        assert.deepEqual(principal.user.permissions, ["repair.ticket.view_all"]);
        allowAll = false; assert.deepEqual((await resolveRequest(request)).user.permissions, []);
      }
      await assert.rejects(findSession(token), /no or expired session/);
      await assert.rejects(resolveRequest(new NextRequest("https://prod.test/api/v1/repair/tickets", { method: "POST", headers: request.headers })), /read-only/);
    }
    localAokSession(issued[0]).expires.setTime(0);
    assert.throws(() => localAokSession(issued[0]), /no or expired session/);
    process.env = { ...local };
    await assert.rejects(logout(new NextRequest("http://localhost:3000/api/auth/logout", { method: "POST", headers: { origin: "https://hostile.test", cookie: `bam_session=${issued[1]}` } })), /invalid logout origin/);
    const before = calls.length;
    const signedOut = await logout(new NextRequest("http://localhost:3000/api/auth/logout", { method: "POST", headers: { cookie: `bam_session=${issued[1]}`, origin: "http://localhost:3000" } }));
    assert.equal(signedOut.status, 303);
    assert.equal(new URL(signedOut.headers.get("location")!).searchParams.get("post_logout_redirect_uri"), local.SSO_POST_LOGOUT_REDIRECT_URI);
    assert.equal(signedOut.cookies.get("bam_session")!.value, "");
    assert.equal(calls.length, before, "logout must never request production");
    assert.throws(() => localAokSession(issued[1]), /no or expired session/);
    for (const invalid of ["mismatch", "signature"]) {
      mismatch = invalid === "mismatch"; tamper = invalid === "signature";
      verifiers.set(invalid, "v".repeat(64));
      await assert.rejects(exchangeSSO(invalid, "v".repeat(64)));
    }
  } finally { db.query = originalQuery; db.connect = originalConnect; }
});

test("expired local sessions and legacy production responses never fall back to the shared principal", async () => {
  process.env = { ...local };
  const session = createLocalAokSession({ idToken: "id", accessToken: "access", expires: new Date(Date.now() + 600_000) });
  const request = new NextRequest("http://localhost:3000/api/v1/me", { headers: { cookie: `bam_session=${session.token}` } });
  const noFetch: typeof fetch = async () => { throw new Error("must not fetch"); };
  assert.equal((await forwardAok(new NextRequest("http://localhost:3000/api/v1/me"), noFetch)).status, 401);
  const legacy = await forwardAok(request, async () => Response.json({ data: { employeeCode: "LEGACY-ADMIN" } }));
  assert.equal((await legacy.json()).error.code, "AOK_UPGRADE_REQUIRED");
  const expired = await forwardAok(request, async () => Response.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 }));
  assert.equal(expired.status, 401); assert.equal(expired.cookies.get("bam_session")!.value, "");
  localAokSession(session.token).expires.setTime(0);
  assert.equal((await forwardAok(request, noFetch)).status, 401);
});
