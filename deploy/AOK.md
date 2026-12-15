# Local SSO with production data (CR-086)

`is_aok=true` means local RMC SSO and read-only production data. The owner
explicitly corrected the SSO location: the local server must use its private env
configuration directly, without BAMBAM production code-exchange/logout endpoints.
Data and BAMBAM permissions come from production. (CR-086, 2026-12-11)

## Start locally

1. Keep `is_aok=true`, `APP_ENV=development`, `secret_key` and `aok_api_url`
   in ignored `.env.local` / `.env.aok.local` as before. Keep mocks off.
2. The local private env must contain APP_SESSION_SECRET (at least 32 characters),
   SSO_ISSUER, SSO_AUTHORIZE_URL, SSO_TOKEN_URL, SSO_USERINFO_URL,
   SSO_END_SESSION_URL, SSO_CLIENT_ID=bam, SSO_CLIENT_SECRET, SSO_SCOPE,
   SSO_REDIRECT_URI=http://localhost:3000/api/auth/callback/rmc-sso and
   SSO_POST_LOGOUT_REDIRECT_URI=http://localhost:3000/signed-out.
   APP_SESSION_TTL defaults to 12h, SSO_CLOCK_SKEW to 60s.
3. Run `cd frontend && npm run dev:aok`, then open `http://localhost:3000`.
   The launcher reads `.env.aok.local` (or `.env.aok`), binds localhost, clears
   DATABASE_URL, disables mocks and the demo-user switcher strip, and leaves the
   private local env file unchanged. At start it prints `[dev:aok]` lines: the env
   file used (and any ignored one) and the Node version/env parser; no secret
   values. (CR-087, CR-088) Role switching: see "Local role switch".
4. Sign in using a real RMC SSO account. The local callback exchanges the code
   directly with the configured SSO Token URL, validates the ID token, calls
   UserInfo and checks matching subjects. It never calls BAMBAM production auth.
5. Logout deletes the local session, clears cookies and redirects directly to
   the configured SSO End Session URL, then to the public signed-out page.
   Logout never depends on a production API response. (CR-086)

The private SSO config in this checkout was validated without printing values or
connecting to a database on 2026-12-11. A normal `.env` is also supported by Next.js;
`.env.local` takes precedence. Do not copy secret values into tracked files.
The existing local registration is localhost:3000. Callback and logout origins
are read from env and must match each other and the running server; other ports
require corresponding provider registration. Loopback aliases redirect to localhost
before the UI starts login. (CR-086)

## Local sessions

- Signed state/PKCE expires after 10 minutes. Never exchange a code before
  checking the signed flow and state.
- The browser receives only an opaque, Secure, httpOnly, SameSite=Lax bam_session
  cookie. ID/access tokens remain in server process memory behind a hashed
  session handle. They are not written to disk, browser storage or a database.
- Sessions expire at the earliest of APP_SESSION_TTL, ID-token expiry and access
  expiry when the provider supplies expires_in. No token refresh is implemented.
- Local logout removes the session immediately. Restarting the local server also
  invalidates sessions and requires login again. Normal production browser
  sessions retain their existing database-backed behavior. (CR-086)

## Production data and permissions

Local login/logout no longer require a production rollout. Reading data as the
signed-in person still requires the production API to support SSO proof, because
the old key-only API always selected its configured principal. Never use that
old principal as a fallback. (CR-086)

- Only approved data GET routes are forwarded. Local uploads, ticket actions,
  settings writes, dev routes and maintenance are still denied.
- The server sends its private X-Bambam-Api-Key and the local session's
  X-Bambam-Sso-Id-Token / X-Bambam-Sso-Access-Token over HTTPS.
  Arbitrary browser credential/employee/role headers are ignored.
- Production validates the API key and signed ID token, verifies the access
  token's UserInfo subject, performs the existing SSO profile synchronization,
  and loads current BAMBAM roles/permissions and record visibility from its DB.
  Token exchange and logout are never delegated to production. Profile
  synchronization is an authentication operation; business writes stay blocked.
- AOK_EMPLOYEE_CODE remains compatible with old env files but no longer selects
  a user. Possession of the key alone grants no person's data.
- Successful reads declare X-Bambam-Aok-Protocol: 3. Local forwarding rejects
  older responses with 502 AOK_UPGRADE_REQUIRED instead of exposing another
  user's data. Deploy this read-authorization change through the existing release
  pipeline. No database migration or new BAMBAM auth endpoint is needed.
- The previously proposed /api/auth/aok/session and /api/auth/aok/logout routes
  have been removed. Do not provision AOK_SSO_REDIRECT_URI. (CR-086)

## Local role switch (CR-088)

The profile menu (avatar, top right) offers `สลับเป็นพนักงานทั่วไป` and, while
viewing, `กลับเป็น <real role>`. No env setting is needed. The choice is kept in the
process-local session (logout, a new login or a restart returns to the real role)
and the local server sends it on every forwarded read as `X-Bambam-Aok-View-Role`.

Production applies it to the same person as a downgrade only: every permission of
the viewed role must already be held; super_admin, unknown or higher roles return
403 AOK_VIEW_ROLE_DENIED. Data, permissions and menus then follow the viewed role;
writes stay blocked. Successful reads echo the header; a response without it is
rejected locally (502 AOK_VIEW_ROLE_UNSUPPORTED), so a production without this
change never shows real-role data under the viewed role. The header is honoured only
together with a valid API key and SSO proof; browser sessions never read it.

## Errors and verification

- Missing/expired/revoked local sessions or invalid SSO proof return
  401 UNAUTHENTICATED and require login.
- Invalid production keys return 401 AOK_CREDENTIAL_REJECTED, mapped locally to
  502 AOK_CREDENTIAL_REJECTED to avoid an expired-user login loop.
- Business writes return 403 AOK_READ_ONLY. Cross-origin callers and non-loopback
  hosts are denied; local logout rejects cross-site submissions.
- Read redirects/network errors fail closed; timeout is 15 seconds. No failure
  falls back to a fixed principal or to local PostgreSQL.
- Provider errors return to the local login error screen. The safe server reason
  identifies token_exchange / id_token_invalid / userinfo / sub_mismatch without
  logging credentials or provider response bodies. (CR-086)

Automated checks: npm run test:server, npm run typecheck, npm run lint,
npm run build. Auth tests mock only the SSO provider and SQL adapter; the real
callback, token validation, local session store and production role resolution
run. The combined release was activated on 2026-12-11 (initial verified source 5ad8878,
Actions 48700619729). Retrying the existing local browser session loaded the real
signed-in Superadmin and production data successfully. A cookie-free live local
logout probe returned 303 directly to configured SSO; the complete provider
End Session browser round trip remains a manual UAT check. Final accepted tags
repair-cr-086 / car_booking-cr-029 keep the documentation snapshot and both
release branches aligned; application files are unchanged from the verified source.

## Rotate / return to database mode

Existing private API keys remain usable after the data-authorization upgrade.
Production stores only AOK_SECRET_KEY_HASH; remove it to disable key access.
The legacy `npm run aok:issue -- <employee_code>` still creates private mode-0600
files; its employee-code label has no effect on identity authorization. Rotate
by issuing new files, updating the production digest/recreating the app and
restarting local development. Never expose the key as NEXT_PUBLIC.

To return to the normal DB runtime, stop the dev server and restore private
.env.before-aok.local (or DATABASE_URL plus is_aok=false). No private environment
values were modified for CR-086. (CR-086)
