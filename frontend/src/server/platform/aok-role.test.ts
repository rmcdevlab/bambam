import { test } from "@playwright/test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { AOK_VIEW_ROLE_ECHO, AOK_VIEW_ROLE_HEADER } from "@/lib/aok-mode";
import { forwardAok } from "./aok";
import { aokRoleView } from "./aok-role";
import { createLocalAokSession, localAokSession } from "./aok-session";
import type { User } from "./repository";
import { viewAsRole } from "./service";

// CR-088: API-mode own-role switch (Admin ⇄ พนักงานทั่วไป). Production is faked here; nothing leaves the process.
const key = "a".repeat(64);
const original = { ...process.env };
test.afterEach(() => { process.env = { ...original }; });
const mode = () => { process.env = { NODE_ENV: "test", is_aok: "true", APP_ENV: "development", secret_key: key }; };
const session = () => createLocalAokSession({ idToken: "id", accessToken: "access", expires: new Date(Date.now() + 600_000) }).token;

const admin = { id: "u1", name: "Real Admin", role: "admin", roleName: "Admin", permissions: ["repair.ticket.report", "repair.ticket.view_all"] };
const employee = { ...admin, role: "employee", roleName: "พนักงานทั่วไป", permissions: ["repair.ticket.report"] };
type Seen = { path: string; viewRole: string | null };
// A production that applies the view role and echoes it (protocol 3 + CR-088), or an old one that ignores it.
function production(seen: Seen[], options: { echo?: boolean; deny?: boolean } = {}): typeof fetch {
  return async (input, init) => {
    const path = new URL(String(input)).pathname.replace("/bambam/api/v1", "");
    const viewRole = new Headers(init?.headers).get(AOK_VIEW_ROLE_HEADER);
    seen.push({ path, viewRole });
    const headers = new Headers({ "X-Bambam-Aok-Protocol": "3" });
    if (viewRole && options.deny) return Response.json({ error: { code: "AOK_VIEW_ROLE_DENIED" } }, { status: 403, headers });
    if (viewRole && options.echo !== false) headers.set(AOK_VIEW_ROLE_ECHO, viewRole);
    const body = path === "/me" ? (viewRole === "employee" && options.echo !== false ? employee : admin) : [];
    return Response.json({ data: body }, { headers });
  };
}
const get = (path: string, token: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost:3000${path}`, { headers: { host: "localhost:3000", cookie: `bam_session=${token}`, ...headers } });
const post = (role: unknown, token: string, headers: Record<string, string> = {}) =>
  new NextRequest("http://localhost:3000/api/v1/aok/view-role", { method: "POST", body: JSON.stringify({ role }),
    headers: { host: "localhost:3000", cookie: `bam_session=${token}`, "content-type": "application/json", ...headers } });
async function read(response: Response | null) { assert.ok(response); return { status: response.status, body: await response.json() }; }
const meOf = async (token: string, fetcher: typeof fetch) => (await read(await aokRoleView(get("/api/v1/me", token), "/api/v1/me", fetcher))).body.data;

test("only /me and the view-role endpoint are handled locally; /me carries the switch marker", async () => {
  mode();
  const token = session(), seen: Seen[] = [];
  for (const [method, path] of [["GET", "/api/v1/repair/tickets"], ["GET", "/api/v1/dev/demo-users"], ["POST", "/api/v1/dev/role-switch"]]) {
    assert.equal(await aokRoleView(new NextRequest(`http://localhost:3000${path}`, { method }), path, production(seen)), null);
  }
  const me = await meOf(token, production(seen));
  assert.deepEqual([me.role, me.aokRoleSwitch], ["admin", { viewing: false, realRoleName: "Admin" }]);
  assert.equal(me.environment, undefined, "no DEV marker: the demo-user switcher strip stays hidden");
  assert.deepEqual(seen, [{ path: "/me", viewRole: null }]);
});

test("Admin switches to employee: every forwarded read carries the role, and back again", async () => {
  mode();
  const token = session(), seen: Seen[] = [], fetcher = production(seen);
  const switched = await read(await aokRoleView(post("employee", token), "/api/v1/aok/view-role", fetcher));
  assert.equal(switched.status, 200);
  assert.deepEqual([switched.body.data.role, switched.body.data.aokRoleSwitch], ["employee", { viewing: true, realRoleName: "Admin" }]);
  assert.deepEqual(localAokSession(token).viewRole, { role: "employee", realRoleName: "Admin" });

  seen.length = 0;
  assert.equal((await forwardAok(get("/api/v1/repair/tickets", token), fetcher)).status, 200);
  const me = await meOf(token, fetcher);
  assert.deepEqual([me.role, me.permissions, me.name], ["employee", ["repair.ticket.report"], "Real Admin"]);
  assert.deepEqual(seen.map(s => s.viewRole), ["employee", "employee"]);

  const back = await read(await aokRoleView(post(null, token), "/api/v1/aok/view-role", fetcher));
  assert.deepEqual([back.body.data.role, back.body.data.aokRoleSwitch.viewing], ["admin", false]);
  assert.equal(localAokSession(token).viewRole, undefined);
  seen.length = 0;
  await forwardAok(get("/api/v1/repair/tickets", token), fetcher);
  assert.deepEqual(seen.map(s => s.viewRole), [null]);
  // Choosing the own role is the same as going back.
  await read(await aokRoleView(post("admin", token), "/api/v1/aok/view-role", fetcher));
  assert.equal(localAokSession(token).viewRole, undefined);
});

test("an old or refusing production never shows Admin data under the employee label", async () => {
  mode();
  const token = session();
  const old = await read(await aokRoleView(post("employee", token), "/api/v1/aok/view-role", production([], { echo: false })));
  assert.deepEqual([old.status, old.body.error.code], [502, "AOK_VIEW_ROLE_UNSUPPORTED"]);
  assert.equal(localAokSession(token).viewRole, undefined);

  const denied = await read(await aokRoleView(post("employee", token), "/api/v1/aok/view-role", production([], { deny: true })));
  assert.deepEqual([denied.status, denied.body.error.code], [403, "AOK_VIEW_ROLE_DENIED"]);
  assert.equal(localAokSession(token).viewRole, undefined);

  // A failed switch keeps the previous view.
  await aokRoleView(post("employee", token), "/api/v1/aok/view-role", production([]));
  await aokRoleView(post("employee", token), "/api/v1/aok/view-role", production([], { deny: true }));
  assert.equal(localAokSession(token).viewRole?.role, "employee");
  // Reads stop if production loses the view role.
  const stale = await read(await forwardAok(get("/api/v1/repair/tickets", token), production([], { echo: false })));
  assert.deepEqual([stale.status, stale.body.error.code], [502, "AOK_VIEW_ROLE_UNSUPPORTED"]);
});

test("the browser cannot choose the role header; bad requests and foreign callers are rejected", async () => {
  mode();
  const token = session(), seen: Seen[] = [], fetcher = production(seen);
  await forwardAok(get("/api/v1/repair/tickets", token, { [AOK_VIEW_ROLE_HEADER]: "super_admin" }), fetcher);
  assert.deepEqual(seen.map(s => s.viewRole), [null]);
  for (const role of ["", "bad role", 1, undefined]) assert.equal((await aokRoleView(post(role, token), "/api/v1/aok/view-role", fetcher))?.status, 400);
  const text = new NextRequest("http://localhost:3000/api/v1/aok/view-role", { method: "POST", body: "role=employee",
    headers: { host: "localhost:3000", cookie: `bam_session=${token}`, "content-type": "text/plain" } });
  assert.equal((await aokRoleView(text, "/api/v1/aok/view-role", fetcher))?.status, 400);
  assert.equal((await aokRoleView(post("employee", "aok.unknown"), "/api/v1/aok/view-role", fetcher))?.status, 401);
  for (const headers of [{ origin: "https://evil.test" }, { "sec-fetch-site": "cross-site" }, { host: "external.test" }] as Record<string, string>[]) {
    assert.equal((await aokRoleView(post("employee", token, headers), "/api/v1/aok/view-role", fetcher))?.status, 403);
  }
  assert.equal(localAokSession(token).viewRole, undefined);
});

test("production applies a view role only as a downgrade of the same person", async () => {
  const user = { id: "u1", employee_code: "E1", role: "admin", role_name: "Admin",
    permissions: ["repair.ticket.report", "repair.ticket.view_all", "settings.users.view"] } as User;
  const roles: Record<string, { key: string; name: string; permissions: string[] }> = {
    employee: { key: "employee", name: "พนักงานทั่วไป", permissions: ["repair.ticket.report"] },
    housekeeper_lead: { key: "housekeeper_lead", name: "หัวหน้าแม่บ้าน", permissions: ["repair.ticket.report", "repair.ticket.team_handle"] },
    super_admin: { key: "super_admin", name: "Superadmin", permissions: [] },
  };
  const lookups: string[] = [];
  const findRole = async (k: string) => { lookups.push(k); return roles[k] ?? null; };
  const viewed = await viewAsRole(user, "employee", findRole);
  assert.deepEqual([viewed.id, viewed.employee_code, viewed.role, viewed.role_name, viewed.permissions],
    ["u1", "E1", "employee", "พนักงานทั่วไป", ["repair.ticket.report"]]);
  assert.equal(await viewAsRole(user, "admin", findRole), user);
  for (const k of ["housekeeper_lead", "super_admin", "missing", "bad key", ""]) {
    await assert.rejects(viewAsRole(user, k, findRole), /view role not allowed/);
  }
  assert.ok(!lookups.includes("super_admin") && !lookups.includes("bad key"));
});
