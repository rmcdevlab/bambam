import "server-only";
import { basePath, stripBasePath } from "@/lib/app-path";
import { randomUUID } from "node:crypto";
import { NextResponse, connection } from "next/server";
import { ApiError } from "./errors";
import { AOK_VIEW_ROLE_ECHO, AOK_VIEW_ROLE_HEADER, isAok } from "@/lib/aok-mode";
import { AOK_HEADER, aokReadPath, forwardAok } from "./aok";
import { aokRoleView } from "./aok-role";
const statuses = { invalid: 400, unauthenticated: 401, forbidden: 403, not_found: 404, conflict: 409, business_rule: 422, internal: 500 };
export function ok(data: unknown) { return NextResponse.json({ data }); }
export function endpoint(handler: (request: import("next/server").NextRequest) => Promise<NextResponse>) {
  return async (request: import("next/server").NextRequest) => {
    const id = randomUUID();
    let response: NextResponse;
    try { response = await handler(request); }
    catch (error) {
      const e = error instanceof ApiError ? error : new ApiError("internal", "INTERNAL", "internal error");
      if (!(error instanceof ApiError)) console.error(JSON.stringify({ event: "api_failed", request_id: id }));
      response = NextResponse.json({ error: { code: e.code, message: e.message, ...(e.fields ? { fields: e.fields } : {}), ...(e.details !== undefined ? { details: e.details } : {}) } }, { status: statuses[e.kind] });
      if (e.kind === "unauthenticated") response.cookies.set("bam_session", "", { path: basePath || "/", maxAge: 0, httpOnly: true, secure: true, sameSite: "lax" });
    }
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Request-ID", id);
    return response;
  };
}
// Keep framework prerender control flow outside the domain error boundary.
export function live(handler: (request: import("next/server").NextRequest) => Promise<NextResponse>) {
  return async (request: import("next/server").NextRequest) => {
    await connection();
    const path = stripBasePath(request.nextUrl.pathname);
    const localAuth = (request.method === "GET" && ["/api/auth/login", "/api/auth/callback/rmc-sso"].includes(path)) ||
      (request.method === "POST" && path === "/api/auth/logout");
    if (isAok()) return localAuth ? handler(request) : (await aokRoleView(request, path)) ?? forwardAok(request);
    if (request.headers.has(AOK_HEADER) && (request.method !== "GET" || !aokReadPath(path))) {
      return NextResponse.json({ error: { code: "AOK_READ_ONLY", message: "API key is restricted to approved reads" } }, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const response = await handler(request);
    if (request.headers.has(AOK_HEADER) && aokReadPath(path)) {
      response.headers.set("X-Bambam-Aok-Protocol", "3");
      // CR-088: every approved read resolves its user through resolveRequest, which applies the view
      // role or rejects it; a successful response therefore confirms it was applied.
      const viewRole = request.headers.get(AOK_VIEW_ROLE_HEADER);
      if (viewRole !== null && response.ok) response.headers.set(AOK_VIEW_ROLE_ECHO, viewRole);
    }
    return response;
  };
}

export function list(data:unknown,p:{page:number;pageSize:number},total:number) {
 return NextResponse.json({data,meta:{page:p.page,pageSize:p.pageSize,total:Number(total)}});
}
