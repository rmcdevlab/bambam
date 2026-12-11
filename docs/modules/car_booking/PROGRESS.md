# ระบบจองรถ — Progress

<!-- The module's memory. Agents update it at the end of every task. Keep under ~60 lines. -->

**Phase:** P3 UI spec   **Stage:** F01/F02 preview   **Updated:** 2026-12-11

## Now

- CR-029 accepted/deployed 2026-12-11 with CR-086: existing UI preview merged into release/rent-car at 5ad8878; Actions 48700619729 passed, running revision verified. Final accepted reference: car_booking-cr-029 (documentation follow-up; application unchanged). No live booking backend or DB persistence.
- Owner 2026-12-11 explicitly authorized merging/deploying the existing 9ea1120 frontend preview together with latest release and CR-086 SSO. CR-029 covers production asset-path compatibility only; browser-local booking data and pending API/plan questions remain unchanged. Legacy car decisions imported as D-205..D-232 (+21); references updated to avoid release-ID collisions.
- F01 UI specs and mockup were accepted on 2026-11-26; S01/S03 revisions through CR-014, S04 under CR-015/CR-018, and S03 under CR-016/CR-017/CR-019 were accepted on 2026-11-27. CR-020, CR-022–CR-023, CR-025–CR-028 are applied and awaiting owner acceptance; CR-024 was reverted; CR-021 is accepted. S02 under CR-007 also awaits owner acceptance. CR-027/028 describe mockup/spec work; the existing frontend preview was subsequently deployed under CR-029. No production booking backend has been implemented.

## Next

- Get owner acceptance of revised S01 under CR-022/CR-023/CR-026–CR-028, S03/S04 under CR-027, S04 under CR-025, and S02 under CR-007/CR-020/CR-027; when creating the stage plan, include CR-007–CR-023 and CR-025–CR-028 rework (CR-024 was rejected), define booking-number, requester/approver, pickup-event, and persisted-status details in the API contract, and approve the plan before module code.

## Done (current stage)

- CR-029 integration checks pass: production-prefix build and typecheck, lint (0 errors, existing/native-img warnings), server tests 30 passed / 2 dedicated DB suites skipped; browser list -> search/date/results -> detail navigation and all hero/vehicle/map images load under /bambam. Two effect lint issues fixed (timer callback, keyed detail state). Live vehicle/map URLs return 200; booking API/DB remains absent. No booking was submitted during smoke checks.

- `output/home-user-redesign/car-booking.html`: offline HTML using existing app tokens, disabled booking action and reserved personal-record area. Home service buttons also disabled. Checked at 7 widths in both app themes.
- Owner confirmed internal BAMBAM booking, an approver email entered anew per request, cancellation before pickup while pending or approved, and pickup/return capture in the first frontend slice.
- Owner selected employee flows only for the initial frontend. Vehicle administration and user-account administration are deferred.
- P1 Discovery was accepted on 2026-11-26; `01-users.md` and `02-flows.md` are approved. F01 S01/S02 specs and mockup were drafted and revised mobile-first; the owner replaced direct search with a monthly calendar and explicit range search (CR-001).
- CR-001–006 applied on 2026-11-26/27: calendar availability, pickup/return defaults, accessible day labels, separate legend, and BAMBAM styling. Browser checks at 320–1280px covered date selection, search gating, empty-range suggestions, defaults, and responsive layout.
- CR-007–010 applied: added the maintenance request branch, booking status navigation and S03 list/cancel behavior, and status-specific titles. The owner accepted CR-008/009; CR-010 copy awaits review. Browser checks covered both request forms, S03 filters/cancellation, and responsive layout; booking persistence remains undefined.
- CR-011–CR-014 approved, applied, and accepted on 2026-11-27: added booking-nav icons, aligned S03's cancel button on mobile, fixed its account font to Anuphan, and made S01/S03 vehicle examples Toyota-only; verified record counts, labels, interactions, and no overflow at 320–1280px. Atlas check is blocked by missing `E2E_DATABASE_URL`.
- CR-015–018 approved/applied/accepted: added S03 details and responsive S04, balanced booking cards, and showed read-only pickup evidence after pickup. Browser checks passed at 320–1280px for card actions, status behavior, detail fields, and responsive layout; Atlas CLI remains blocked by missing `E2E_DATABASE_URL`.
- CR-019 accepted: compacted S03 status badges and date ranges on narrow phones without clipping; script/IDs and Atlas JSON validate, with browser checks passing at 320–1280px.
- CR-020 approved and applied on 2026-11-27: moved the left/right request-type choices into the S02 confirmation panel, kept them visible while switching forms, and made the title follow the selected type; awaiting owner acceptance. Browser checks passed at 320–1280px for choice layout, dialog fit, and overflow; both form branches, switching, value retention, and submission feedback passed. Atlas CLI check is blocked by missing `E2E_DATABASE_URL`.
- CR-021 approved, applied, and accepted on 2026-11-27: S02 now opens with `จองรถ` selected and its form visible; selecting `ซ่อมบำรุงรถ` switches the form, with both choices visible and entered values retained. Browser checks passed for the default state, switching, booking/maintenance validation and submission, and responsive layout at 320–1280px. Atlas CLI check is blocked by missing `E2E_DATABASE_URL`; include CR-021 rework when creating the stage plan.
- CR-022 approved and applied on 2026-11-27: clicking `ดูรถว่าง` with a valid range on S01 now auto-scrolls to `#availability-results` for both available and empty states, clearing the sticky topbar; awaiting owner acceptance.
- CR-023 approved and applied on 2026-11-27: selecting an available date (or suggested range) on S01 now scrolls `#range-panel` into view (`block: "nearest"`), clearing `.topbar` and `.mobile-nav`; awaiting owner acceptance.
- CR-024 rejected/reverted on 2026-11-27: S01 vehicle cards keep plain bold registration + province text.
- CR-025 approved and applied on 2026-11-27: S04 `ยืนยันแล้ว` now hides mileage input and shows read-only pickup/return odometer summary alongside requester, request, and approver details; awaiting owner acceptance.
- CR-026 approved and applied on 2026-11-30: S01 shows the current employee's bookings or `ยังไม่มีรายการจองรถ` before the calendar, reusing S03's records; mockup defaults empty and previews populated/loading/error states. Browser checks passed at 375/1280px without overflow; Atlas JSON parses, CLI check needs `E2E_DATABASE_URL`. No production code/API/DB changes; revised S01 awaits owner acceptance.
- CR-027 approved and applied on 2026-11-30: a successful S02 mock submission creates one browser-session record shared by S01/S03/S04; lists show status/details and eligible cancellation updates the record. Browser-tested submit → S01/S03 → S04 fields → confirmed cancellation; no production/API/DB changes. Atlas JSON validates; CLI check needs `E2E_DATABASE_URL`. Awaiting owner acceptance.
- CR-028 approved and applied on 2026-11-30: S01 booking cards now share S03's card structure, content order, and detail/cancel button styling and placement. Browser-tested populated cards and submit/cancel behavior at 375px and 1280px with no horizontal overflow; no production/API/DB changes. Atlas JSON validates; CLI check needs `E2E_DATABASE_URL`. Awaiting owner acceptance.

## Open issues / questions

- Approval action, approver authorization, post-request lifecycle, required booking fields, availability suggestions, persisted status mapping, mileage validation, and return-photo requirements need confirmation.
- Production cancellation API/authorization/response behavior and retention of cancelled records need the stage plan and API contract.
- Maintenance form required-field rules and request persistence/management after mock submission remain undefined (CR-007).
- Booking-number source and sequence remain to be defined in the API contract.
- CR-027/028 are mockup/spec-only while `03-plan.md` and the API contract are absent; do not implement production persistence until the required plan/contract approvals.
- Default `car_booking.use` role access needs confirmation.
- Availability and registration values in the F01 mockup are illustrative only; actual availability rules and vehicle data await the API contract.

## Stage log

- 2026-12-11: owner explicitly accepted deployment of existing UI preview via CR-029; combined release activation verified (5ad8878, Actions 48700619729). Tags car_booking-cr-029 / repair-cr-086 keep the final report and both branches aligned; no P5 persistence stage started.

<!-- one line per finished stage: Stage n — goal — accepted YYYY-MM-DD — tag <module>-stage-n -->
