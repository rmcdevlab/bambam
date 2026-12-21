# Car Booking — Stage plan

Status: APPROVED (2026-12-15) — Stages 1A and 1B; Stage 1B authorized by production correction CR-032
Updated: 2026-12-15

## Stage 1A — PostgreSQL schema and source import (CR-030, CR-031)

Explicitly authorized by the owner's instruction to put both phone and Cost Center into PostgreSQL on 2026-12-15. Apply only the schema/import slice of the plan, then stop and report. Do not deploy runtime changes as part of this operation.

1. Verify the target is the running BAMBAM production database (`bam_workspace` on `192.168.1.196:5432`), inspect migration history and back up before mutation.
2. Add `platform.user_booking_defaults`: UUID `id` primary key, unique normalized email, nullable phone/Cost Center, creation/update timestamps. Stage all 208 unambiguous email-matched users, including empty defaults for future login fallback. Missing-email source rows stay in a private exclusions report.
3. Validate snapshot hashes/counts. Dry-run and record aggregate counts; apply only this migration and import in one locked transaction, including Goose history. Refuse unrelated pending migrations. Fill only empty fields; preserve existing defaults.
4. Verify imported values, unchanged existing data and zero changes on rerun. Keep all before/after/exclusion reports private. Report backup, counts, exclusions, and remaining runtime integration; stop for acceptance.

Acceptance: target verified; recoverable backup; correct 208 email mappings; 129 source phones / 86 Cost Centers prepared; empty values retained as NULL; no updates to existing users/roles/bookings; idempotent rerun; no PII/secrets committed.

## Stage 1B — Runtime defaults, form integration and SSO fallback (APPROVED 2026-12-15, CR-032)

Scope: default and remember the current user's contact phone, import their latest Cost Center and fill missing Cost Center from verified SSO `COSTCENTER_PAYMENT` at login. Booking availability, approval, numbering and booking records remain the existing preview; the full booking backend requires its own later plan.

1. Use Stage 1A's `platform.user_booking_defaults`: UUID `id`, unique normalized `email`, nullable `phone_number` text, nullable `cost_center` text, `created_at`, `updated_at`. Normalize email with trim and lowercase; use the authenticated SSO email exclusively for lookups and writes. (CR-031)
2. Import the private Ploishared snapshot using email. Preserve phone strings and leading zeros. Skip missing email or phone. Collapse identical duplicates; quarantine conflicting phones for one normalized email in a private report. Insert missing contacts only, so reruns cannot overwrite BAMBAM edits. Dry-run with aggregate counts before applying; use a PostgreSQL transaction. Users who have not logged into BAMBAM yet can still have an imported contact.
3. Add the authenticated GET/PATCH own-contact endpoints in `04-api-contract.md`. No client-provided email/user ID; no access to the source directory or list of contacts. Existing SSO synchronization never overwrites saved phones.
4. Add typed contact API access and integrate S02: read on opening the booking form, prefill without overwriting input edited while loading, remain blank if no saved phone, retain required/editable field. Cancel/input changes do not write.
5. On final booking confirmation, persist the entered phone before recording the existing browser-local booking. Failure preserves fields, shows retryable feedback and creates no local booking. Disable double submit. If browser-local booking storage subsequently fails, report the booking failure explicitly; the contact save may already have succeeded. This limited stage has no atomic server booking transaction.
6. Preserve AOK read-only restrictions: authenticated contact GET may use the existing verified-user protocol; PATCH is unavailable in AOK, with an explicit form message. Do not silently report successful persistence there.
7. Verify real DB read/write and repeat-import safety, cross-user isolation, unauthenticated rejection, no-phone behavior, failed saves and form confirmation. Run required lint/typecheck/build and appropriate server tests. The owner explicitly authorizes the production correction without another approval (CR-032); publish via the existing release process and report the result. No next product stage is included.
8. Import Cost Center from the private CR-031 snapshot: `booking.created_by = users.username`, latest nonblank `costcenter` ordered by `created_at DESC, id DESC`, all statuses. Match destination by normalized email. Skip missing emails and quarantine ambiguous email identities; fill only an empty destination Cost Center. Preserve source values and provenance in the private report. Import before activating the login fallback so historical defaults take precedence. (CR-031)
9. Parse only a nonblank string `COSTCENTER_PAYMENT` from the existing verified SSO profile at login. Fill the authenticated email's Cost Center only if missing/blank, including new contacts. Preserve saved/imported values and phones. Missing/invalid claim leaves Cost Center empty. Cover normal database-backed login and existing verified production AOK user synchronization without introducing business-write access through API keys. Local AOK may read the session's verified claim as a form fallback but must not write the local database. (CR-031)
10. S02 prefills editable Cost Center from BAMBAM; if absent after login fallback, leave blank with existing required validation. A late load must not overwrite an edit. Persisting edited Cost Center as the next default is not included without owner clarification; this request authorizes historical migration and login fallback. (CR-031)

## Acceptance criteria

- [x] Imported email matches provide the user's own default phone, including users created after import.
- [x] Missing/ambiguous source data does not fill a different person's phone.
- [x] Edited/new phone persists on confirmed save and is the next default across browsers/sessions.
- [x] Cancel, typing, failed validation and failed phone save create no booking record.
- [x] Initial loading cannot overwrite an in-progress edit; failures preserve input and allow retry.
- [x] Import reruns preserve saved corrections; SSO login preserves saved phone.
- [x] Own-contact authorization and AOK write prohibition hold.
- [x] Existing booking preview and repair/SSO checks remain passing; no claim of live booking persistence.
- [x] Cost Center matches the user's latest source booking through confirmed email matching, with counts/exclusions reported. (CR-031)
- [x] Login fills missing Cost Center from verified `COSTCENTER_PAYMENT`, preserves existing values, and handles missing claims without failing authentication. (CR-031)
- [x] S02 shows the saved Cost Center; import reruns/SSO cannot overwrite a saved value or in-progress form edit. (CR-031)

## Gate

Stage 1A is accepted/deployed. The owner's production report that the fields remain empty authorizes completing Stage 1B's previously specified integration (CR-032). Implement this stage only, verify and report; no live booking backend is included.
