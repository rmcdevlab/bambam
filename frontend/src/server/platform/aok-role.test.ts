import { test } from "@playwright/test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { aokRoleView } from "./aok-role";
import { createLocalAokSession, localAokSession } from "./aok-session";

// CR-087: local role switcher in API mode. Production is faked; nothing leaves the process.
const key = "a".repeat(64);
const original = { ...process.env };
test.afterEach(() => { process.env = { ...original }; });
const mode = (switcher = "true") => {
  process.env = { NODE_ENV: "test", is_aok: "true", APP_ENV: "development", secret_key: key, NEXT_PUBLIC_ROLE_SWITCHER: switcher };
};
const session = () => createLocalAokSession({ idToken: "id", accessToken: "access", expires: new Date(Date.now() + 600_000) }).token;
const realMe = { id: "u1", name: "Real Admin", role: "admin", roleName: "Admin", permissions: ["settings.roles.manage", "repair.overview.view"],
  isDemoUser: false, environment: null, technicianCategories: [] };
const matrix = { version: 1, roles: [
  { key: "super_admin", name: "Superadmin", permissions: ["settings.roles.manage", "repair.ticket.work"] },
  { key: "employee", name: "พนักงาน", permissions: ["repair.ticket.report"] },
  { key: "admin", name: "Admin", permissions: realMe.permissions },
] };
const production = (calls: string[], overrides: Record<string, () => Response> = {}): typeof fetch => async input => {
  const path = new URL(String(input)).pathname.replace("/bambam/api/v1", "");
  calls.push(path);
  if (overrides[path]) return overrides[path]();
  const body = path === "/me" ? realMe : path === "/settings/permissions" ? matrix : null;
  return body ? Response.json({ data: body }, { headers: { "X-Bambam-Aok-Protocol": "3" } }) : Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
};
const get = (path: string, token: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost:3000${path}`, { headers: { host: "localhost:3000", cookie: `bam_session=${token}`, ...headers } });
const post = (role: unknown, token: string, headers: Record<string, string> = {}) =>
  new NextRequest("http://localhost:3000/api/v1/dev/role-switch", { method: "POST", body: JSON.stringify({ role }),
    headers: { host: "localhost:3000", cookie: `bam_session=${token}`, "content-type": "application/json", ...headers } });
const read = async (response: NextResponse | null) => { assert.ok(response); return { status: response.status, body: await response.json() }; };
type NextResponse = import("next/server").NextResponse;

test("disabled switcher leaves every request to the normal forwarder", async () => {
  mode("false");
  const token = session(), calls: string[] = [];
  assert.equal(await aokRoleView(get("/api/v1/me", token), "/api/v1/me", production(calls)), null);
  assert.equal(await aokRoleView(get("/api/v1/dev/demo-users", token), "/api/v1/dev/demo-users", production(calls)), null);
  assert.equal(await aokRoleView(post("employee", token), "/api/v1/dev/role-switch", production(calls)), null);
  mode();
  assert.equal(await aokRoleView(get("/api/v1/repair/tickets", token), "/api/v1/repair/tickets", production(calls)), null);
  assert.deepEqual(calls, []);
});

test("an admin lists production roles, previews another role and returns to their own", async () => {
  mode();
  const token = session(), calls: string[] = [];
  const fetcher = production(calls);
  let me = await read(await aokRoleView(get("/api/v1/me", token), "/api/v1/me", fetcher));
  assert.equal(me.body.data.environment, "DEV");
  assert.equal(me.body.data.role, "admin");

  const demo = await read(await aokRoleView(get("/api/v1/dev/demo-users", token), "/api/v1/dev/demo-users", fetcher));
  assert.deepEqual(demo.body.data.map((d: { role: string }) => d.role), ["super_admin", "employee", "admin"]);
  assert.equal(demo.body.data[1].roleName, "พนักงาน");

  const switched = await read(await aokRoleView(post("employee", token), "/api/v1/dev/role-switch", fetcher));
  assert.equal(switched.status, 200);
  assert.equal(switched.body.data.role, "employee");
  me = await read(await aokRoleView(get("/api/v1/me", token), "/api/v1/me", fetcher));
  assert.deepEqual([me.body.data.role, me.body.data.roleName, me.body.data.permissions, me.body.data.isDemoUser, me.body.data.name],
    ["employee", "พนักงาน", ["repair.ticket.report"], false, "Real Admin"]);

  // Choosing the real role clears the preview.
  await read(await aokRoleView(post("admin", token), "/api/v1/dev/role-switch", fetcher));
  assert.equal(localAokSession(token).viewRole, undefined);
  me = await read(await aokRoleView(get("/api/v1/me", token), "/api/v1/me", fetcher));
  assert.deepEqual([me.body.data.role, me.body.data.permissions], ["admin", realMe.permissions]);
  // Only reads went to production; the role choice never did.
  assert.ok(calls.every(path => path === "/me" || path === "/settings/permissions"));
});

test("the preview is per session and a new login starts in the real role", async () => {
  mode();
  const a = session(), b = session(), fetcher = production([]);
  await aokRoleView(post("employee", a), "/api/v1/dev/role-switch", fetcher);
  assert.equal((await read(await aokRoleView(get("/api/v1/me", b), "/api/v1/me", fetcher))).body.data.role, "admin");
  assert.equal((await read(await aokRoleView(get("/api/v1/me", a), "/api/v1/me", fetcher))).body.data.role, "employee");
});

test("role switch rejects unknown roles, bad bodies, missing sessions and foreign callers", async () => {
  mode();
  const token = session(), fetcher = production([]);
  for (const role of ["ghost", 1, null]) assert.equal((await aokRoleView(post(role, token), "/api/v1/dev/role-switch", fetcher))?.status, 400);
  const text = new NextRequest("http://localhost:3000/api/v1/dev/role-switch", { method: "POST", body: "role=employee",
    headers: { host: "localhost:3000", cookie: `bam_session=${token}`, "content-type": "text/plain" } });
  assert.equal((await aokRoleView(text, "/api/v1/dev/role-switch", fetcher))?.status, 400);
  assert.equal((await aokRoleView(post("employee", "aok.unknown"), "/api/v1/dev/role-switch", fetcher))?.status, 401);
  assert.equal((await aokRoleView(post("employee", token, { origin: "https://evil.test" }), "/api/v1/dev/role-switch", fetcher))?.status, 403);
  assert.equal((await aokRoleView(post("employee", token, { "sec-fetch-site": "cross-site" }), "/api/v1/dev/role-switch", fetcher))?.status, 403);
  assert.equal((await aokRoleView(post("employee", token, { host: "external.test" }), "/api/v1/dev/role-switch", fetcher))?.status, 403);
  assert.equal((await aokRoleView(get("/api/v1/dev/demo-users", token, { origin: "https://evil.test" }), "/api/v1/dev/demo-users", fetcher))?.status, 403);
  assert.equal(localAokSession(token).viewRole, undefined);
});

test("production errors pass through: no permission to read roles, expired session", async () => {
  mode();
  const token = session();
  const forbidden = production([], { "/settings/permissions": () => Response.json({ error: { code: "FORBIDDEN" } }, { status: 403 }) });
  assert.equal((await aokRoleView(get("/api/v1/dev/demo-users", token), "/api/v1/dev/demo-users", forbidden))?.status, 403);
  assert.equal((await aokRoleView(post("employee", token), "/api/v1/dev/role-switch", forbidden))?.status, 403);
  const expired = production([], { "/me": () => Response.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 }) });
  assert.equal((await aokRoleView(get("/api/v1/me", token), "/api/v1/me", expired))?.status, 401);
  assert.equal(localAokSession(token).viewRole, undefined);
});
