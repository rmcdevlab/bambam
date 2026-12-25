# Settings — Progress

**Phase:** P5 Build · **Product stage:** R1 accepted, R2 pending · **Updated:** 2026-12-15

## Now

- Repair CR-100 (owner 2026-12-25, D-255): S25 ผู้ใช้งาน `แสดงหน้าละ` 20 / 50 / 100 คน (default 20, `?size=`), `…` between skipped page buttons. Built, waiting for owner review, not committed.
- Owner's MySQL contact import completed: `192.168.1.52:3306`, read-only `bambam`, private env and workspace snapshots. Subsequent car_booking Stage 1A imported defaults into `bam_workspace.platform.user_booking_defaults` by email: 208 mappings / 129 phones / 86 Cost Centers; existing users unchanged. Report: `docs/modules/car_booking/changes/CR-030-031-stage-1A-report.md`. Stage 1B / CR-032 form/phone-save/SSO fallback subsequently deployed (release 88ec8fe, Actions 49458283137).
- Repair CR-067 (built 2026-12-07, D-189): ตั้งค่างานซ่อม gets section อีเมลแจ้งเตือน — who gets which ticket e-mail (#62 / #63 / #64, `settings.repair_options.manage`, audited `repair_option` / `repair.email_rules`), fallback "no Admin ผู้ดูแล → every Admin / nobody", sample mail per row. Waiting for owner acceptance.
- Repair CR-066 (built 2026-12-07): no technician role (S24 column, S25 / switcher option gone), new page ตั้งค่างานซ่อม (`settings.repair_options.manage`, #60 / #61, audited `repair_option`), add Role without "คัดลอกจาก Superadmin" (API refuses for everyone). Waiting for owner acceptance.
- Repair CR-061 (approved 2026-11-26): shared read-only API-key auth also covers existing settings GET routes with existing permission checks. Local API mode has no DB; all key writes are denied. Contract updated; no settings UI/DB change or product-stage advancement. Accepted and deployed 2026-11-26 (`repair-cr-061`); production/private local key active, read/write guard verification passes.
- Owner authorized committing/pushing branch `release` to verify GHCR deployment. Runner `bambam-rmc-prod` is online and enabled at boot; workflow builds on GitHub-hosted Ubuntu and deploys an immutable digest on the server. First Actions run 44654161312 completed successfully (commit 27ab6b9); the running image is pinned to the published GHCR digest.

- Owner-authorized deployment at https://rmc.cipcloud.net/bambam on 192.168.1.143; Docker app `bambam`, persistent photos and interval maintenance. Existing external DATABASE_URL and Superadmin roles retained; backup saved before deployment.
- SYNQ containers stopped and its deployment runner disabled; existing volumes retained.
- Subpath support covers links, browser history, images, APIs, QR links and SSO redirects/cookies. Root-path local development remains supported.
- CR-056 migration/cleanup retained. Product stages have not advanced through deployment.

## Done

- Existing schema/data and API contracts retained; SQL/migrations now live in `frontend/db/`.
- Local private config migrated to ignored `.env.local`, original private config backed up as `.env.legacy.local`.
- Superseded mockups/change reports and generated test/build artifacts removed; current screen specs/contracts/plans and original references retained.

## Next

- Car_booking Stage 1A accepted and Stage 1B / CR-032 deployed; no settings UI or role-permission defaults changed. Booking backend work remains separate.
- repair CR-065 (approved 2026-12-01): S22 `Admin ผู้ดูแล` per category (#58 / #59) + e-mail to added / removed Admins (BR-F27-3 / BR-F27-4), audit `category_admins_change` (BR-F30-4), S24 row `repair.ticket.transfer`. Built 2026-12-01 in repair stage CR-065 (e2e `e2e/repair/F32-cr065-transfer.spec.ts` AC5); waiting for owner acceptance.
- Owner to verify a complete SSO login with a real account; provider registration and browser handoff are verified, credential entry/token exchange were not exercised.
- Owner will upload replacement photos later; the 41 existing database photo records were retained without their missing files.
- Product R2 remains pending.

## Open issues

- Complete authenticated browser workflows were not run against production. Two database integration suites were skipped because CR056_TEST_DATABASE_URL was not configured; no production test data was created.
- Existing photo files are unavailable; replacement uploads are deferred by the owner.

## Deployment report — 2026-11-20

- Built: Docker/Traefik deployment and configurable `/bambam` hosting; recipe in `deploy/README.md`. Private runtime env lives only on the server, outside the image/build context.
- Acceptance: ✅ SYNQ stopped; ✅ production container healthy; ✅ existing database retained/backed up; ✅ public login/assets/API guards; ✅ SSO callback accepted and browser reaches Sign In; ✅ persistent photo writes; ⏳ real-account sign-in.
- Demo: open https://rmc.cipcloud.net/bambam and use an existing RMC SSO account (no test account created). Ops: `ssh root@192.168.1.143`, `cd /opt/rmc-deploy/bambam`, `docker compose ps` / `docker compose logs --tail 50 app`.
- Checks: lint/typecheck/production build passed; 18 server tests passed, 2 database suites skipped. Subpath proxy, SSO cookie/callback and QR checks passed; public browser smoke passed without runtime/asset errors. No full production e2e claimed.
- Shared code touched: `frontend/src/components/shared`, `frontend/src/lib`, server platform auth/HTTP, proxy and Next configuration. No backend schema or API contract change.
- Backup: `/opt/rmc-deploy/bambam/backups/before-deploy-20261120.dump` (private permissions). No commit, tag or push.

## Stage log

- 2026-12-15 contact-import operation: ✅ account/read grant, private env, 247-row snapshot (168 phones), checksum/permissions/Git exclusions, source read access and write denial verified. Demo: `python3 frontend/scripts/import-ploishared.py` (PyMySQL required). No application/shared code, schema, API or deployment change; no product-stage advancement. PostgreSQL matching remains outside this snapshot operation.
- Settings Stages 1–6, 4P, R1 and CR-008 history is recorded in `docs/DECISIONS.md`; old Git history was deleted at the owner's request.
- 2026-11-19: CR-056 migration/cleanup delivered. Included in the new initial baseline; no tag/push.
- 2026-11-20: Owner deployment request completed; SYNQ disabled, existing PostgreSQL reused, production SSO registration accepted. Full login remains an owner check; photos deferred.
- 2026-11-20: BAMBAM runner configured; release workflow/actionlint and deployment success/rollback/migration-failure checks passed locally. Owner authorized the first release push.

## Runner / release report — 2026-11-20

- Built: dedicated auto-starting runner at `/opt/actions-runner/bambam`; release push → GHCR build/publish → server deployment. No application/shared source changed beyond the earlier subpath deployment.
- Acceptance: ✅ runner online/idle; ✅ systemd enabled; ✅ release push triggered Actions; ✅ image published and deployed by digest; ✅ private database backup; ✅ healthy container/public login; ✅ registry credentials cleaned.
- Checks: actionlint and Bash syntax passed; isolated success, rollout failure, migration failure and public-check failure cases passed. Real Actions build/deploy succeeded: https://github.com/rmcdevlab/bambam/actions/runs/44654161312. Full SSO credential entry remains untested.
- Demo/ops: push trusted changes to `release`; inspect Actions and https://rmc.cipcloud.net/bambam. Recipe and recovery: `deploy/README.md`. SYNQ remains disabled.
