# ระบบจองรถ — Progress

<!-- The module's memory. Agents update it at the end of every task. Keep under ~60 lines. -->

**Phase:** P5 Stage 1B runtime correction deployed   **Stage:** 1A accepted; 1B built/deployed   **Updated:** 2026-12-15

## Now

- Stage 1A accepted/deployed 2026-12-15: `rent-car` fast-forwarded into `release`, commit `5e8c998`, tag `car_booking-stage-1A` pushed. Actions 49455088856 passed; production revision matches, container healthy, login HTTP 200. `bam_workspace.platform.user_booking_defaults` verified after deployment: 208 email mappings / 129 phones / 86 latest Cost Centers, migration applied once. Full report: `changes/CR-030-031-stage-1A-report.md`.
- Source ordering: latest nonblank `booking.costcenter` per `created_by` by `created_at DESC, id DESC`; source users matched to BAMBAM by normalized email. Private snapshots/reports retained, 0 conflicting emails; no guessed alternate matching.
- CR-032 / Stage 1B deployed: owner explicitly authorized fixing blank fields without further approval. Release `88ec8fe`, Actions 49458283137 passed; running container revision matches and is healthy. The reported email's own-contact service returns both values matching PostgreSQL. S02 now prefills both, saves phone on confirmation, uses actual requester identity, handles loading/retry/error/read-only states, and supports verified SSO missing-Cost-Center fallback. No schema change/reimport.
- CR-029 accepted/deployed 2026-12-11 with CR-086: existing UI preview merged into release/rent-car at 5ad8878; Actions 48700619729 passed, running revision verified. Final accepted reference: car_booking-cr-029 (documentation follow-up; application unchanged). No live booking backend or DB persistence.
- Owner 2026-12-11 explicitly authorized merging/deploying the existing 9ea1120 frontend preview together with latest release and CR-086 SSO. CR-029 covers production asset-path compatibility only; browser-local booking data and pending API/plan questions remain unchanged. Legacy car decisions imported as D-205..D-232 (+21); references updated to avoid release-ID collisions.
- F01 UI specs and mockup were accepted on 2026-11-26; S01/S03 revisions through CR-014, S04 under CR-015/CR-018, and S03 under CR-016/CR-017/CR-019 were accepted on 2026-11-27. CR-020, CR-022–CR-023, CR-025–CR-028 are applied and awaiting owner acceptance; CR-024 was reverted; CR-021 is accepted. S02 under CR-007 also awaits owner acceptance. CR-027/028 describe mockup/spec work; the existing frontend preview was subsequently deployed under CR-029. No production booking backend has been implemented.

## Next

- Owner can refresh the production search page to check the completed Stage 1B correction. Stop here; live booking persistence remains a separate plan. Release evidence is recorded in a docs-only follow-up with CI skipped; deployed application revision stays `88ec8fe`.
- Get owner acceptance of revised S01 under CR-022/CR-023/CR-026–CR-028, S03/S04 under CR-027, S04 under CR-025, and S02 under CR-007/CR-020/CR-027; when creating the stage plan, include CR-007–CR-023 and CR-025–CR-028 rework (CR-024 was rejected), define booking-number, requester/approver, pickup-event, and persisted-status details in the API contract, and approve the plan before module code.

## Done (current stage)

- Stage 1B: ✅ session-email isolation + car_booking.use; ✅ phone/Cost Center prefill; ✅ confirmed phone save + failure/retry; ✅ late-load edit preservation; ✅ verified SSO missing-Cost-Center fallback; ✅ AOK GET only. Server tests 35 passed / 2 unrelated DB suites skipped; 10 desktop/mobile browser scenarios verified (8 initial + 2 targeted fixture-correction reruns); lint/typecheck/build pass. TEMP test DB/tunnel/credentials removed. Shared platform SSO/default queries and AOK/route catalogs touched; shared UI/lib unchanged. Details/demo/limitations: `changes/CR-032.md`.
- Stage 1A: ✅ verified production target and private backup; ✅ schema/import; ✅ source values/NULLs and exclusion report; ✅ field-level DB verification; ✅ rerun changes 0; ✅ read from running production container. Five importer tests (including TEMP-table PostgreSQL integration), lint/typecheck/build passed; existing lint/build warnings only. Demo SQL/commands, backup/report paths, tests and limitations: `changes/CR-030-031-stage-1A-report.md`. Shared app code touched: none; new shared DB table + Goose history only.
- CR-029 integration checks pass: production-prefix build and typecheck, lint (0 errors, existing/native-img warnings), server tests 30 passed / 2 dedicated DB suites skipped; browser list -> search/date/results -> detail navigation and all hero/vehicle/map images load under /bambam. Two effect lint issues fixed (timer callback, keyed detail state). Live vehicle/map URLs return 200; booking API/DB remains absent. No booking was submitted during smoke checks.

- `output/home-user-redesign/car-booking.html`: offline HTML using existing app tokens, disabled booking action and reserved personal-record area. Home service buttons also disabled. Checked at 7 widths in both app themes.
- Owner confirmed internal BAMBAM booking, an approver email entered anew per request, cancellation before pickup while pending or approved, and pickup/return capture in the first frontend slice.
- Owner selected employee flows only for the initial frontend. Vehicle administration and user-account administration are deferred.
- P1 Discovery was accepted on 2026-11-26; `01-users.md` and `02-flows.md` are approved. F01 S01/S02 specs and mockup were drafted and revised mobile-first; the owner replaced direct search with a monthly calendar and explicit range search (CR-001).
- CR-001–019: calendar/range defaults, booking/maintenance UI, navigation, detail/pickup evidence, Toyota examples and responsive refinements implemented in mockups; accepted items remain recorded in their CRs and D-205–D-232. CR-007/S02 and CR-010 copy still await review.
- CR-020/022/023: form switching and search/date scrolling applied, awaiting acceptance; CR-021 default booking selection accepted. CR-024 rejected/reverted.
- CR-025–028: read-only approved details, personal bookings above calendar, shared session records and matching card layout applied; awaiting acceptance. Mockup checks passed at mobile/desktop widths; Atlas CLI needs E2E_DATABASE_URL. No live booking persistence.

## Open issues / questions

- CR-031 source Cost Center import/default and missing-value SSO fallback are authorized. Persisting an edited booking Cost Center as the next default was not explicitly requested; clarify before expanding the PATCH write contract.
- Approval action, approver authorization, post-request lifecycle, required booking fields, availability suggestions, persisted status mapping, mileage validation, and return-photo requirements need confirmation.
- Production cancellation API/authorization/response behavior and retention of cancelled records need the stage plan and API contract.
- Maintenance form required-field rules and request persistence/management after mock submission remain undefined (CR-007).
- Booking-number source and sequence remain to be defined in the API contract.
- CR-027/028 are mockup/spec-only; the new plan/contract draft covers CR-030/031 booking defaults only. Production booking persistence still requires its own approved plan/contract.
- Own-contact endpoints enforce the existing `car_booking.use` permission (CR-032); no role defaults changed.
- Availability and registration values in the F01 mockup are illustrative only; actual availability rules and vehicle data await the API contract.

## Stage log

- 2026-12-15 Stage 1A accepted/deployed: PostgreSQL import (208 mappings / 129 phones / 86 Cost Centers), release `5e8c998`, tag `car_booking-stage-1A`, Actions 49455088856 verified. Backup `/opt/rmc-deploy/bambam/backups/before-booking-defaults-20261215T031802Z.dump`. Stage 1B not started.
- 2026-12-15 Stage 1B / CR-032 deployed: release `88ec8fe`, Actions 49458283137; healthy exact revision, public contact endpoint requires auth, reported user's service defaults match DB. Tests: 35 server + 10 browser scenarios; lint/typecheck/build pass. No production booking/phone edit in verification.
- 2026-12-11: owner explicitly accepted deployment of existing UI preview via CR-029; combined release activation verified (5ad8878, Actions 48700619729). Tags car_booking-cr-029 / repair-cr-086 keep the final report and both branches aligned; no P5 persistence stage started.

<!-- one line per finished stage: Stage n — goal — accepted YYYY-MM-DD — tag <module>-stage-n -->
