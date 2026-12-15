import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { appPath } from "@/lib/app-path";
import { isLoopback, localRequestURL } from "@/lib/aok-mode";
import { forwardAok } from "./aok";
import { localAokSession, setLocalAokViewRole } from "./aok-session";

// CR-088: in API mode (is_aok=true) the signed-in person can view the app as a lower role of their
// own account (profile menu: Admin ⇄ พนักงานทั่วไป). The role lives in the process-local session;
// forwardAok sends it to production, which applies it as a downgrade and confirms it, so data,
// permissions and menus all follow the viewed role. Writes stay blocked. Only called in API mode.

type Fetcher = typeof fetch;
const ME = "/api/v1/me", VIEW_ROLE = "/api/v1/aok/view-role";

/** Handles the API-mode view-role calls; null means "forward as usual". */
export async function aokRoleView(request: NextRequest, path: string, fetcher: Fetcher = fetch): Promise<NextResponse | null> {
  if (request.method === "GET" && path === ME) return me(request, fetcher);
  if (request.method === "POST" && path === VIEW_ROLE) return switchViewRole(request, fetcher);
  return null;
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
function error(code: string, status: number, fields?: Record<string, string>) {
  return json({ error: { code, message: code, ...(fields ? { fields } : {}) } }, status);
}

function token(request: NextRequest) { return request.cookies.get("bam_session")?.value; }

// GET /me through the normal forwarder, carrying only the browser's session cookie and host.
async function forwardMe(request: NextRequest, fetcher: Fetcher): Promise<Record<string, unknown> | NextResponse> {
  let target = request;
  if (request.method !== "GET") {
    const url = localRequestURL(request);
    url.pathname = appPath(ME); url.search = "";
    const headers = new Headers();
    for (const name of ["cookie", "host"]) { const value = request.headers.get(name); if (value) headers.set(name, value); }
    target = new NextRequest(url, { headers });
  }
  const upstream = await forwardAok(target, fetcher);
  if (!upstream.ok) return upstream;
  const data = ((await upstream.json().catch(() => null)) as { data?: unknown } | null)?.data;
  return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : error("AOK_UPSTREAM_INVALID", 502);
}

// Marks /me so the profile menu can offer the switch; the real role name labels "back to my role".
function withSwitch(me: Record<string, unknown>, sessionToken: string | undefined) {
  let viewRole;
  try { viewRole = localAokSession(sessionToken).viewRole; } catch { viewRole = undefined; }
  return { ...me, aokRoleSwitch: { viewing: Boolean(viewRole), realRoleName: viewRole?.realRoleName ?? me.roleName } };
}

async function me(request: NextRequest, fetcher: Fetcher) {
  const result = await forwardMe(request, fetcher);
  return result instanceof NextResponse ? result : json({ data: withSwitch(result, token(request)) });
}

async function switchViewRole(request: NextRequest, fetcher: Fetcher) {
  // Same caller restrictions as forwarded reads: loopback host, same origin only.
  const local = localRequestURL(request), origin = request.headers.get("origin");
  if (!isLoopback(local.hostname)) return error("AOK_LOCAL_ONLY", 403);
  if ((origin && origin !== local.origin) || request.headers.get("sec-fetch-site") === "cross-site") return error("FORBIDDEN", 403);
  const sessionToken = token(request);
  let previous;
  try { previous = localAokSession(sessionToken).viewRole; } catch { return error("UNAUTHENTICATED", 401); }
  const invalid = () => error("VALIDATION_FAILED", 400, { role: "INVALID" });
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return invalid();
  const body = await request.json().catch(() => null) as { role?: unknown } | null;
  if (!body || !(body.role === null || (typeof body.role === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(body.role)))) return invalid();

  // Read the real role first, then ask production for the viewed one; restore on any failure.
  setLocalAokViewRole(sessionToken, null);
  const real = await forwardMe(request, fetcher);
  if (real instanceof NextResponse) { restore(sessionToken, previous); return real; }
  if (body.role === null || body.role === real.role) return json({ data: withSwitch(real, sessionToken) });
  setLocalAokViewRole(sessionToken, { role: body.role, realRoleName: String(real.roleName ?? real.role ?? "") });
  const viewed = await forwardMe(request, fetcher);
  if (viewed instanceof NextResponse) { restore(sessionToken, previous); return viewed; }
  return json({ data: withSwitch(viewed, sessionToken) });
}

function restore(sessionToken: string | undefined, previous: Parameters<typeof setLocalAokViewRole>[1] | undefined) {
  try { setLocalAokViewRole(sessionToken, previous ?? null); } catch { /* session ended meanwhile */ }
}
