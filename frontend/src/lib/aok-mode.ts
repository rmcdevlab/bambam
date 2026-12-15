// Server environment only. This flag must never be a NEXT_PUBLIC variable.
// Local AOK cookies identify process-local sessions, never production DB sessions.
export const AOK_SESSION_PREFIX = "aok.";
export const AOK_ID_TOKEN_HEADER = "x-bambam-sso-id-token";
export const AOK_ACCESS_TOKEN_HEADER = "x-bambam-sso-access-token";
// CR-088: role the local AOK user views as (downgrade only). Set by the local server, never by the
// browser; production echoes it in AOK_VIEW_ROLE_ECHO when it was applied.
export const AOK_VIEW_ROLE_HEADER = "x-bambam-aok-view-role";
export const AOK_VIEW_ROLE_ECHO = "X-Bambam-Aok-View-Role";

// NextURL normalizes 127.0.0.1 to localhost. The Host header retains the browser
// origin, which must match the registered OIDC cookie/redirect host exactly.
export function localRequestURL(request: { url: string; headers: Headers }): URL {
  const url = new URL(request.url);
  const host = request.headers.get("host");
  if (host) url.host = host;
  return url;
}

export function isAok(source: Record<string, string | undefined> = process.env): boolean {
  const value = source.is_aok;
  if (value !== undefined && value !== "true" && value !== "false") throw new Error("Invalid is_aok");
  if (value !== "true") return false;
  if (source.APP_ENV !== "development") throw new Error("is_aok requires APP_ENV=development");
  if (source.NEXT_PUBLIC_USE_MOCKS === "true") throw new Error("is_aok cannot use mocks");
  return true;
}

export function isLoopback(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(hostname);
}
