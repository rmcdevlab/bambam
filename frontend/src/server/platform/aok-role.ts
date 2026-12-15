import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { appPath } from "@/lib/app-path";
import { isLoopback, localRequestURL } from "@/lib/aok-mode";
import { forwardAok } from "./aok";
import { localAokSession, setLocalAokViewRole, type AokViewRole } from "./aok-session";

// CR-087: local role switcher in API mode (is_aok=true). The switcher only changes what the
// local UI shows: the role choice lives in the process-local session, never reaches production,
// and production keeps authorizing every forwarded read as the real signed-in person.
// Roles and their permissions are read from production (GET settings/permissions), so they
// always match the production permission matrix. Business writes stay blocked.

type Fetcher = typeof fetch;
const ME = "/api/v1/me", DEMO_USERS = "/api/v1/dev/demo-users", ROLE_SWITCH = "/api/v1/dev/role-switch";

export function aokRoleSwitcherEnabled(source: Record<string, string | undefined> = process.env): boolean {
  return source.NEXT_PUBLIC_ROLE_SWITCHER === "true";
}

/** Handles the role-switcher calls in API mode; null means "forward as usual". */
export async function aokRoleView(request: NextRequest, path: string, fetcher: Fetcher = fetch): Promise<NextResponse | null> {
  if (!aokRoleSwitcherEnabled()) return null;
  if (request.method === "GET" && path === ME) return me(request, fetcher);
  if (request.method === "GET" && path === DEMO_USERS) return demoUsers(request, fetcher);
  if (request.method === "POST" && path === ROLE_SWITCH) return roleSwitch(request, fetcher);
  return null;
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
function error(code: string, status: number, fields?: Record<string, string>) {
  return json({ error: { code, message: code, ...(fields ? { fields } : {}) } }, status);
}

// A local GET to another forwarded path, carrying only the browser's session cookie and host.
function localGet(request: NextRequest, path: string) {
  const url = localRequestURL(request);
  url.pathname = appPath(path);
  url.search = "";
  const headers = new Headers();
  for (const name of ["cookie", "host"]) { const value = request.headers.get(name); if (value) headers.set(name, value); }
  return new NextRequest(url, { headers });
}

async function data(response: NextResponse): Promise<unknown> {
  return ((await response.json().catch(() => null)) as { data?: unknown } | null)?.data;
}

async function roles(request: NextRequest, fetcher: Fetcher): Promise<AokViewRole[] | NextResponse> {
  const upstream = await forwardAok(localGet(request, "/api/v1/settings/permissions"), fetcher);
  if (!upstream.ok) return upstream;
  const rows = ((await data(upstream)) as { roles?: unknown } | undefined)?.roles;
  if (!Array.isArray(rows)) return error("AOK_UPSTREAM_INVALID", 502);
  return rows.filter((r): r is { key: string; name: string; permissions: string[] } =>
    !!r && typeof r.key === "string" && typeof r.name === "string" &&
    Array.isArray(r.permissions) && r.permissions.every((p: unknown) => typeof p === "string"))
    .map(r => ({ role: r.key, roleName: r.name, permissions: r.permissions }));
}

function viewed(me: Record<string, unknown>, viewRole: AokViewRole | undefined) {
  // isDemoUser stays false: the data shown is still the real person's.
  const result = { ...me, environment: "DEV" };
  return viewRole ? { ...result, role: viewRole.role, roleName: viewRole.roleName, permissions: viewRole.permissions } : result;
}

async function realMe(request: NextRequest, fetcher: Fetcher): Promise<Record<string, unknown> | NextResponse> {
  const upstream = await forwardAok(request.method === "GET" ? request : localGet(request, ME), fetcher);
  if (!upstream.ok) return upstream;
  const value = await data(upstream);
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : error("AOK_UPSTREAM_INVALID", 502);
}

async function me(request: NextRequest, fetcher: Fetcher) {
  const real = await realMe(request, fetcher);
  if (real instanceof NextResponse) return real;
  let viewRole: AokViewRole | undefined;
  try { viewRole = localAokSession(request.cookies.get("bam_session")?.value).viewRole; }
  catch { return error("UNAUTHENTICATED", 401); } // expired between the forward and here
  return json({ data: viewed(real, viewRole) });
}

// Same caller restrictions as forwarded reads: loopback host, same origin only.
function callerError(request: NextRequest) {
  const local = localRequestURL(request), origin = request.headers.get("origin");
  if (!isLoopback(local.hostname)) return error("AOK_LOCAL_ONLY", 403);
  if ((origin && origin !== local.origin) || request.headers.get("sec-fetch-site") === "cross-site") return error("FORBIDDEN", 403);
  return null;
}

async function demoUsers(request: NextRequest, fetcher: Fetcher) {
  const denied = callerError(request);
  if (denied) return denied;
  const list = await roles(request, fetcher);
  if (list instanceof NextResponse) return list;
  // Same shape and fallback name as the database-mode endpoint.
  return json({ data: list.map(r => ({ role: r.role, roleName: r.roleName, name: `ผู้ใช้ตัวอย่าง ${r.roleName}` })) });
}

async function roleSwitch(request: NextRequest, fetcher: Fetcher) {
  const denied = callerError(request);
  if (denied) return denied;
  const token = request.cookies.get("bam_session")?.value;
  try { localAokSession(token); } catch { return error("UNAUTHENTICATED", 401); }
  const invalid = () => error("VALIDATION_FAILED", 400, { role: "INVALID" });
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return invalid();
  const body = await request.json().catch(() => null) as { role?: unknown } | null;
  if (!body || typeof body.role !== "string") return invalid();
  const list = await roles(request, fetcher);
  if (list instanceof NextResponse) return list;
  const target = list.find(r => r.role === body.role);
  if (!target) return invalid();
  const real = await realMe(request, fetcher);
  if (real instanceof NextResponse) return real;
  const viewRole = real.role === target.role ? undefined : target;
  setLocalAokViewRole(token, viewRole ?? null);
  return json({ data: viewed(real, viewRole) });
}
