import { appPath, basePath } from "@/lib/app-path";
import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { authConfig } from "./config";
import { challenge, equal, randomToken, safeNext, signFlow, verifyFlow } from "./crypto";
import { createSession, deleteSession, upsertSSO } from "./service";
import { AOK_SESSION_PREFIX, isAok, localRequestURL } from "@/lib/aok-mode";
import { createLocalAokSession, deleteLocalAokSession } from "./aok-session";
import { exchangeSSO } from "./sso";
import { ApiError } from "./errors";
const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax" as const, path: basePath || "/" };
export function setSession(response: NextResponse, session: { token: string; expires: Date }) {
  response.cookies.set("bam_session", session.token, { ...cookieOptions, expires: session.expires, maxAge: Math.floor((session.expires.getTime() - Date.now()) / 1000) });
  response.cookies.set("bam_seen", "1", { ...cookieOptions, maxAge: 30 * 86400 });
}
function redirect(url: string) { return new NextResponse(null, { status: 302, headers: { Location: appPath(url) } }); }
function clearFlow(response: NextResponse) { response.cookies.set("bam_oidc", "", { ...cookieOptions, path: appPath("/api/auth"), maxAge: 0 }); return response; }
export async function login(request: NextRequest) {
  const c = authConfig(), state = randomToken(), verifier = randomToken(48);
  assertLocalAuthOrigin(request, c.SSO_REDIRECT_URI);
  const flow = { s: state, v: verifier, n: safeNext(request.nextUrl.searchParams.get("next")), e: Math.floor(Date.now() / 1000) + 600 };
  const url = new URL(c.SSO_AUTHORIZE_URL);
  for (const [key, value] of Object.entries({ response_type: "code", client_id: c.SSO_CLIENT_ID,
    redirect_uri: c.SSO_REDIRECT_URI, scope: c.SSO_SCOPE, state, code_challenge: challenge(verifier), code_challenge_method: "S256" })) url.searchParams.set(key, value);
  const response = redirect(url.toString());
  response.cookies.set("bam_oidc", signFlow(c.APP_SESSION_SECRET, flow), { ...cookieOptions, path: appPath("/api/auth"), maxAge: 600 });
  return response;
}
export async function callback(request: NextRequest) {
  const c = authConfig(), params = request.nextUrl.searchParams;
  assertLocalAuthOrigin(request, c.SSO_REDIRECT_URI);
  let reason = "state_invalid";
  const fail = () => {
    console.warn(JSON.stringify({ event: "sso_login_failed", reason }));
    return clearFlow(redirect(`/login?error=${reason}`));
  };
  if (params.get("error")) { reason = "sso_denied"; return fail(); }
  const raw = request.cookies.get("bam_oidc")?.value;
  if (!raw) { reason = "state_missing"; return fail(); }
  try {
    const flow = verifyFlow(c.APP_SESSION_SECRET, raw);
    reason = "state_mismatch";
    if (!equal(flow.s, params.get("state") ?? "")) return fail();
    reason = "code_missing";
    const code = params.get("code"); if (!code) return fail();
    reason = "token_exchange";
    const identity = await exchangeSSO(code, flow.v, c, step => { reason = step; });
    if (identity.missingIssuer) console.warn(JSON.stringify({ event: "rmc_id_token_missing_iss_compatibility" }));
    if (isAok()) {
      reason = "session_create";
      const session = createLocalAokSession(identity);
      const response = clearFlow(redirect(flow.n));
      setSession(response, session);
      return response;
    }
    const { payload, info } = identity;
    reason = "user_upsert";
    const user = await upsertSSO(payload.sub!, info, payload);
    reason = "session_create";
    const session = await createSession(user.id);
    const response = clearFlow(redirect(flow.n));
    setSession(response, session);
    return response;
  } catch { return fail(); }
}
export async function logout(request: NextRequest) {
  const c = authConfig(), token = request.cookies.get("bam_session")?.value;
  assertLocalAuthOrigin(request, c.SSO_REDIRECT_URI);
  if (isAok() && ((request.headers.get("origin") && request.headers.get("origin") !== localRequestURL(request).origin) ||
      request.headers.get("sec-fetch-site") === "cross-site")) throw new ApiError("forbidden", "FORBIDDEN", "invalid logout origin");
  if (token) {
    try {
      if (isAok()) {
        if (token.startsWith(AOK_SESSION_PREFIX)) deleteLocalAokSession(token);
      } else await deleteSession(token);
    }
    catch { console.error(JSON.stringify({ event: "session_delete_failed" })); }
  }
  const url = new URL(c.SSO_END_SESSION_URL);
  url.searchParams.set("client_id", c.SSO_CLIENT_ID);
  url.searchParams.set("post_logout_redirect_uri", c.SSO_POST_LOGOUT_REDIRECT_URI);
  url.searchParams.set("state", randomToken(16));
  const response = new NextResponse(null, { status: 303, headers: { Location: url.toString() } });
  for (const name of ["bam_session", "bam_seen"]) response.cookies.set(name, "", { ...cookieOptions, maxAge: 0 });
  return clearFlow(response);
}

function assertLocalAuthOrigin(request: NextRequest, redirectUri: string) {
  if (isAok() && localRequestURL(request).origin !== new URL(redirectUri).origin) {
    throw new ApiError("invalid", "AOK_SSO_ORIGIN", "Use the configured SSO callback origin");
  }
}
