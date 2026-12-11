# Repair — Progress

**Phase:** P5 Build · **Product stage:** 6 of 8 next · **Updated:** 2026-12-11

## Now

- Latest release dashboard work a2e3df4 preserved: scope filter bar, satisfaction panel layout and team_working donut slice; prior checks typecheck/lint plus F21-cr076-sla 4 passed / 2 intentionally skipped. Full notes in progress/2026-12-10.md.
- Owner authorized deployment/release alignment 2026-12-11, then explicitly included existing car UI 9ea1120 (CR-029) in release. Latest dashboard a2e3df4 preserved; first SSO-only workflow 48699125829 cancelled after scope changed. Combined candidate will update release/rent-car together without force push.
- CR-086 (owner authorized 2026-12-11, size M): owner corrected the flow: SSO code exchange/UserInfo/logout run locally from private env; data/permissions come from production with verified SSO proof. Old production auth endpoints removed. API authorization rollout and real-account data UAT remain pending. Details/report: `changes/CR-086.md`.
- AGENTS.md now permits Codex backend/contracts/docs work and treats an explicit user request as authorization without a second CR approval. D-203.
- Pending owner reviews from 2026-12-10: CR-085 S11 status chips/actions; CR-084 SLA category CC, S06 hero, immediate transfer take and outdoor other zone; CR-083 responsible-Admin actions; CR-082 room plans/names and dashboard order. Full evidence and older pending items: `progress/2026-12-10.md` and their CR files.

## Done

- CR-086: local signed state/PKCE and direct env-configured SSO token/UserInfo calls. Provider tokens stay in process memory behind opaque cookies; no local DB. Production validates read proofs and reloads per-user roles; no key-only/fixed-user fallback. No schema migration.
- CR-086: logout deletes the local session, clears cookies and redirects directly to SSO without a production call. Page gate requires login and canonicalizes loopback aliases. Protocol 3 rejects legacy fixed-user data responses. Removed rejected production auth routes.
- Owner real-account log 2026-12-11 confirms direct local SSO callback succeeds (302 to Home, no token_exchange failure); missing-issuer compatibility is the documented provider behavior. Subsequent me 502 is the legacy production API guard. Hydration diff names browser-injected cz-shortcut-listen; separate loading-image LCP warning is nonblocking.
- Checks: full server suite 30 passed / 2 dedicated PostgreSQL suites skipped; typecheck/lint/build pass (4 existing lint warnings, 2 existing photo-storage build warnings). Real Next.js runtime round trip passed (direct mocked SSO callback -> shared local session -> API proof forwarding -> denied write -> logout -> stale cookie 401), with no provider/production/DB calls. Unit auth tests use mocked SSO/in-memory SQL. Actual private SSO config validates; real-account UAT remains pending.
- Shared touched: lib/aok-mode, proxy, server/platform auth/config/crypto/HTTP/repository/service/forwarder, new sso/local-session helpers, removed two rejected auth routes and local launcher; no shared UI or schema changes.

## Next

- Local SSO can now be tested independently: restart local dev and log in again. Deploy only the production data-authorization changes to load per-user profile/visibility; then complete real-account data/logout UAT. No production deployment or private env edits were performed.
- Demo after rollout: `cd frontend && npm run dev:aok`, open `http://localhost:3000`; use an existing real RMC SSO account. No new account or role assignment.
- Owner review of CR-085/084/083/082 and older pending work; production receives existing pending migrations with the next release. `/atlas sync repair` and settings remain pending where noted in the archived progress.
- Product Stage 6 remains pending; no next stage started.

## Open issues

- Production data API still accepts key-only me reads (probe 2026-12-11: 200, no protocol header); it needs protocol-3 SSO proof validation for per-user data/permissions. Local code exchange/logout no longer depend on missing production auth endpoints. No old authorization code was replayed. Full real-account browser/data UAT remains unverified.
- Local sessions are process-local and expire with provider/configured limits; a server restart requires login again. No refresh is implemented.
- Dedicated PostgreSQL integration suites skipped because CR056_TEST_DATABASE_URL / module test DB were not configured. No production test records were created.
- Production SMTP settings still need the company MAIL_* values or queued e-mail expires after 24 h; see archived progress for verified dev-mail details.
- Existing photo files are unavailable; owner replacement uploads remain deferred (41 DB records retained).
- Existing test issues include F13A mobile S30 checkbox, F31 drag-to-move and parallel shared-fixture flakes; Windows cache cleanup/CRLF notes and Safari unload limits remain in the archive. Local Node is now v26.13.0; the old Node 20.11 limitation does not apply to these checks.

## Stage log

- 2026-12-11: CR-086 owner correction (D-204): direct local SSO plus production data/permissions; rejected delegated auth design removed. No deployment, tag or stage advancement. Detailed acceptance checklist and tests: `changes/CR-086.md`.
- Prior detailed progress archived without deleting its evidence: `progress/2026-12-10.md`. Includes pending UI/CR reports, migration destinations, SMTP notes, deployment evidence and accepted stage history.
- CR-061 accepted/deployed 2026-11-26 (repair-cr-061); its fixed-principal local identity is superseded by CR-086. Existing private key files remain usable after production upgrade.
- CR-056 Next.js migration and 2026-11-20 release pipeline retained; accepted product stages through 5C and subsequent accepted changes remain in DECISIONS.md and Git history.
