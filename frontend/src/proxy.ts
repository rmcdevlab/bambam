import { appPath, stripBasePath } from "@/lib/app-path";
import { NextResponse, type NextRequest } from "next/server";
import { AOK_SESSION_PREFIX, isAok, isLoopback, localRequestURL } from "@/lib/aok-mode";

// Frontend auth gate (docs/shared/integrations/sso.md). It only checks that a
// session cookie exists; the API validates the session on every request.
// CR-056: all API routes validate this cookie against the PostgreSQL session store.
// Never rely on this gate alone.

const SESSION_COOKIE = "bam_session";
const SEEN_COOKIE = "bam_seen";
const PUBLIC_PATHS = ["/login", "/signed-out"];

export function proxy(request: NextRequest) {
  if (isAok()) {
    const url = localRequestURL(request);
    if (!isLoopback(url.hostname)) return new NextResponse("Local API mode requires loopback", { status: 403 });
    // OIDC redirects are registered on localhost; keep the flow cookie on that host.
    if (url.hostname !== "localhost") {
      url.hostname = "localhost";
      return NextResponse.redirect(url);
    }
  }
  // Mock mode (UI built without the backend): no session exists, let everything through.
  if (process.env.NEXT_PUBLIC_USE_MOCKS === "true") return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const hasSession = isAok() ? Boolean(token?.startsWith(AOK_SESSION_PREFIX)) : Boolean(token);
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (isPublic) {
    // A logged-in user opening a plain /login goes on to ?next= or Home (S01).
    // With ?reason / ?error the page must show its message, so stay.
    const params = request.nextUrl.searchParams;
    if (pathname === "/login" && hasSession && !params.has("reason") && !params.has("error")) {
      return NextResponse.redirect(new URL(appPath(safeNext(params.get("next"))), request.url));
    }
    return NextResponse.next();
  }

  if (!hasSession) {
    const url = new URL(appPath("/login"), request.url);
    url.searchParams.set("next", pathname + search);
    // The browser had a session before → it expired (S01 ?reason=expired).
    if (request.cookies.get(SEEN_COOKIE)?.value) url.searchParams.set("reason", "expired");
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

function safeNext(next: string | null): string {
  next = next ? stripBasePath(next) : next;
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\r\n\\]/.test(next)) {
    return "/";
  }
  if (next.startsWith("/api/") || next.startsWith("/login") || next.startsWith("/signed-out")) return "/";
  return next;
}

export const config = {
  // Everything except the API, Next internals and static files.
  matcher: ["/((?!api/|health/|_next/static|_next/image|brand/|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico)$).*)"],
};
