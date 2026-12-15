# Repair — Progress

**Phase:** P5 Build · **Product stage:** 6 of 8 next · **Updated:** 2026-12-11

## Now

- CR-087 (owner 2026-12-15, size S, shared platform): `is_aok=true` local runs can use the role switcher (UI preview only; production still authorizes as the real person, writes blocked). Launcher reads `.env.aok.local` or `.env.aok`, switcher off unless the file sets `NEXT_PUBLIC_ROLE_SWITCHER=true`, works on Node 20.11. New `server/platform/aok-role.ts` + `aok-role.test.ts`; `aok-session.ts`, `http.ts`, `scripts/dev-aok.mjs` touched; production API unchanged. Typecheck/lint pass; aok-role 5/5 + aok 7/7 (tsx). Owner browser check on localhost:3000 pending. Details: `changes/CR-087.md`.
- Owner 2026-12-14 (FE only): (1) S03 step 2 — the `isOther` category reads `อาการอื่น ๆ` in the form only (cards, picker, summary, confirm; tickets and settings keep the DB name `อื่น ๆ`); the `ระบุหมวดงาน` field is removed (form no longer sends `categoryOther`; the API still accepts it); the symptom check box reads `อาการอื่นๆ/สิ่งที่ต้องการให้แก้ไข`. (2) S07 โยกงาน on the blue reporter band (e.g. Superadmin's team job after ส่งต่อให้ช่าง) was a white card: as a Radix `asChild` trigger it carries `data-slot="dropdown-menu-trigger"`, so the `.mascot-panel` button rules (globals.css) now also match `[data-slot$="-trigger"]`. Typecheck/lint pass; e2e F02-report-form + F32-cr065-transfer + F04-cr079-team-open + F05-handover: 48 passed; F02 mobile AC2 / desktop AC7 failed only in the parallel run (F32's temporary category) and passed serially.
- Owner 2026-12-11 (3 small items): (1) `/settings/email#sla-reminder` conditions are one timeline (vertical on phones, horizontal ≥ lg with zone labels นับจากวันรับเรื่อง / อยู่ใน SLA / เกิน SLA) instead of cards. (2) Mail sender name is always `BAMBAM` (`config.ts` `MAIL_FROM_NAME`; env gives only the address). (3) SSO `picture` claim stored in new `platform.users.picture_url` (migration 20261211000001, `sso-claims.ts` filter), returned as `Me.pictureUrl` / `UserSummary.pictureUrl`; new shared `components/shared/user-avatar.tsx` (picture, initials fallback) in navbar, profile, S03 summary, S25 users. Production needs the next release (migration) before pictures appear; each user's picture fills on their next login. Tests: typecheck/lint pass; server sso-picture 2 passed; e2e F01 + F15-change-role + F21-cr076-sla + F21-cr067: 38 passed, 10 skipped, 2 failed = F01 "car booking not-yet-open" (pre-existing: car UI CR-029 replaced that page). Server suites needing `jose` cannot run on local Node 20.11.

- Owner 2026-12-11 (S11 / S09 lists, FE only): (1) the age warning (`N วันผ่านมาแล้ว` / `ค้างนาน`) is gone once the result is sent — awaiting_rating and closed rows show only `แจ้งเมื่อ …` (`ticket-table.tsx` `settledStep`, cards and the desktop column). (2) S11 สถานะ on phones: ทั้งหมด as a full row + a 3-column tile board (count over label, check when picked) instead of a sideways strip (`list-ui.tsx` ListChips; ≥ sm unchanged). Typecheck/lint pass; 390 px screenshots checked; e2e F22-admin-tickets + F32-cr065-transfer: 24 passed.

- Owner 2026-12-11 (S07 ผลการซ่อม, FE only): a job closed by the team (`team_handled`, CR-079 team-close or reported already done) now shows the team_handled event's note as "สิ่งที่ทีมดำเนินการ" and its photos under หลังซ่อม ("จากทีม"); before, the tab said no repair record. Jobs handed over to a technician are unchanged. Typecheck pass; e2e F04-cr079-team-open (UI test now checks the tab): 6 passed. The PDF report (`ticket-report.tsx`) still omits team photos — not asked.
- Latest release dashboard work a2e3df4 preserved: scope filter bar, satisfaction panel layout and team_working donut slice; prior checks typecheck/lint plus F21-cr076-sla 4 passed / 2 intentionally skipped. Full notes in progress/2026-12-10.md.
- Owner-authorized combined release activated 2026-12-11: latest dashboard a2e3df4, local SSO CR-086 and existing car UI 9ea1120 / CR-029. Both branches were pushed atomically at 5ad8878; workflow 48700619729 passed and the container revision was verified. Final accepted references: repair-cr-086 and car_booking-cr-029 (documentation-only follow-up; application files unchanged).
- CR-086 (owner authorized 2026-12-11, size M): owner corrected the flow: SSO code exchange/UserInfo/logout run locally from private env; data/permissions come from production with verified SSO proof. Old production auth endpoints removed. Production API rollout and real-account local data/role verification passed. Details/report: `changes/CR-086.md`.
- AGENTS.md now permits Codex backend/contracts/docs work and treats an explicit user request as authorization without a second CR approval. D-203.
- Pending owner reviews from 2026-12-10: CR-085 S11 status chips/actions; CR-084 SLA category CC, S06 hero, immediate transfer take and outdoor other zone; CR-083 responsible-Admin actions; CR-082 room plans/names and dashboard order. Full evidence and older pending items: `progress/2026-12-10.md` and their CR files.

## Done

- CR-086: local signed state/PKCE and direct env-configured SSO token/UserInfo calls. Provider tokens stay in process memory behind opaque cookies; no local DB. Production validates read proofs and reloads per-user roles; no key-only/fixed-user fallback. No schema migration.
- CR-086: logout deletes the local session, clears cookies and redirects directly to SSO without a production call. Page gate requires login and canonicalizes loopback aliases. Protocol 3 rejects legacy fixed-user data responses. Removed rejected production auth routes.
- Owner real-account log 2026-12-11 confirms direct local SSO callback succeeds (302 to Home, no token_exchange failure); missing-issuer compatibility is the documented provider behavior. Subsequent me 502 is the legacy production API guard. Hydration diff names browser-injected cz-shortcut-listen; separate loading-image LCP warning is nonblocking.
- Checks: full server suite 30 passed / 2 dedicated PostgreSQL suites skipped; typecheck/lint/build pass (4 existing lint warnings, 2 existing photo-storage build warnings). Real Next.js runtime round trip passed (direct mocked SSO callback -> shared local session -> API proof forwarding -> denied write -> logout -> stale cookie 401), with no provider/production/DB calls. Unit auth tests use mocked SSO/in-memory SQL. Actual private SSO config validates. Post-deploy owner browser retry loads the real signed-in Superadmin and production repair overview successfully; no 502.
- Shared touched: lib/aok-mode, proxy, server/platform auth/config/crypto/HTTP/repository/service/forwarder, new sso/local-session helpers, removed two rejected auth routes and local launcher; no shared UI or schema changes.

## Next

- Deployment accepted and verified; production/local source references are kept aligned on release/rent-car. Normal demo: `cd frontend && npm run dev:aok`, http://localhost:3000, existing real SSO account. Production: https://rmc.cipcloud.net/bambam; car preview: /bambam/car-booking.
- No new account, manual role grant, private env change or business-record mutation was performed. Live local cookie-free logout returned 303 directly to configured SSO; the user browser session was retained.
- Owner review of CR-085/084/083/082 and older pending work; production receives existing pending migrations with the next release. `/atlas sync repair` and settings remain pending where noted in the archived progress.
- Product Stage 6 remains pending; no next stage started.

## Open issues

- Live checks: protocol 3, key-only/malformed-key/invalid-proof reads 401, business POST 403, login 200, normal SSO start 302, vehicle/map assets 200. The local real-account home/profile/production overview loads successfully. Full provider End Session browser round trip was not exercised; its local handler/redirect and mocked runtime flow pass.
- Local sessions are process-local and expire with provider/configured limits; a server restart requires login again. No refresh is implemented.
- Dedicated PostgreSQL integration suites skipped because CR056_TEST_DATABASE_URL / module test DB were not configured. No production test records were created.
- Production SMTP settings still need the company MAIL_* values or queued e-mail expires after 24 h; see archived progress for verified dev-mail details.
- Existing photo files are unavailable; owner replacement uploads remain deferred (41 DB records retained).
- Existing test issues include F13A mobile S30 checkbox, F31 drag-to-move and parallel shared-fixture flakes; Windows cache cleanup/CRLF notes and Safari unload limits remain in the archive. Local Node is now v26.13.0; the old Node 20.11 limitation does not apply to these checks.

## Stage log

- 2026-12-11 combined activation: 5ad8878, Actions 48700619729 successful; running image sha256:14f73aad1b30087a7312a9a865324500b2fe1c60086d5173ab9230423a253e0f, OCI revision checked against release; backup/migration/readiness pipeline passed. Added image/revision mismatch rollback checks (3 fixture scenarios pass). First SSO-only run 48699125829 was cancelled after owner included car UI. Tags repair-cr-086 / car_booking-cr-029 identify the final report snapshot; no application changes after the verified rollout.

- 2026-12-11: CR-086 owner correction (D-204): direct local SSO plus production data/permissions; rejected delegated auth design removed. No deployment, tag or stage advancement. Detailed acceptance checklist and tests: `changes/CR-086.md`.
- Prior detailed progress archived without deleting its evidence: `progress/2026-12-10.md`. Includes pending UI/CR reports, migration destinations, SMTP notes, deployment evidence and accepted stage history.
- CR-061 accepted/deployed 2026-11-26 (repair-cr-061); its fixed-principal local identity is superseded by CR-086. Existing private key files remain usable after production upgrade.
- CR-056 Next.js migration and 2026-11-20 release pipeline retained; accepted product stages through 5C and subsequent accepted changes remain in DECISIONS.md and Git history.
