# Car Booking — Booking defaults API contract (CR-030, CR-031)

Status: APPROVED (2026-12-15) — Stage 1B authorized by CR-032; Stage 1A storage/import already built
Updated: 2026-12-15

Only contact persistence and Cost Center defaults are specified here. Production booking endpoints, availability, approvals and booking status persistence remain outside this contract.

## Identity and storage

The server derives normalized email (trim/lowercase) from the authenticated BAMBAM user populated by verified SSO. Never accept email or employee code from the request. Missing authenticated email returns `422 CONTACT_EMAIL_REQUIRED`; no match by name, username or old ID. Do not expose a directory endpoint.

PostgreSQL `platform.user_booking_defaults` stores the phone and Cost Center by email. MySQL remains read-only. Reads return BAMBAM saved values, initially seeded from private source snapshots; no runtime MySQL connection is required. (CR-031)

Stage 1A storage is implemented with UUID `id`, unique normalized email, nullable text values (up to 100 source characters) and timestamps. 208 mappings were imported on 2026-12-15. CR-032 authorizes the GET/PATCH and login behaviors below. (CR-030, CR-031, CR-032)

During verified SSO login, fill only a missing/blank `cost_center` from a nonblank string `COSTCENTER_PAYMENT`. Existing Cost Center takes precedence; missing/invalid claim does not prevent login. Do not accept this claim from the browser or add business-write privileges to AOK. Import historical Cost Centers before enabling this fallback. (CR-031)

## GET /api/v1/car-booking/contact

- Requires a valid authenticated session and `car_booking.use` permission. (CR-032)
- Success: `{ "data": { "phoneNumber": "081-234-5678", "costCenter": "001234", "canSavePhone": true } }`; missing values are independently `null`. Cost Center is a string; preserve leading zeros. `canSavePhone=false` for verified AOK reads; writes remain forbidden. (CR-031, CR-032)
- No response caching across users; send `Cache-Control: no-store`. (CR-032)
- AOK reads must preserve the existing verified-user protocol and access checks.

## PATCH /api/v1/car-booking/contact

- Requires a normal database-backed session and same-origin write checks. AOK/API-key writes remain denied.
- Body: `{ "phoneNumber": "081-234-5678" }`. Reject identity fields and unknown fields.
- Validation: string, trim outer whitespace, required, at most 100 characters (compatible with imported source/storage); preserve punctuation and leading zeros. No invented country-specific normalization. (CR-032)
- Upsert only the authenticated email's contact. Success: `{ "data": { "phoneNumber": "081-234-5678" } }`.
- This updates contact data only, not a server booking. Last confirmed save wins.
- PATCH changes only `phoneNumber`; it preserves `cost_center`. Persisting Cost Center edits from the form is outside this request pending clarification. (CR-031)

## Errors

Use the existing error envelope. `401 UNAUTHENTICATED`, `403 FORBIDDEN`, `403 AOK_READ_ONLY`, `422 CONTACT_EMAIL_REQUIRED`, `400 VALIDATION_FAILED` (field `phoneNumber` / `body`), `500 INTERNAL` (generic response; no contact contents in logs). PATCH requires application/json, a bounded body and the configured application's same-origin Origin; reject unknown/identity fields. (CR-032)

## Verification

Cover own-email lookup/upsert, no saved contact, missing email, rejecting supplied identity, cross-user isolation, unauthenticated/AOK write denial, leading-zero preservation and validation. Import dry-run/conflict reports remain private, with only aggregate counts in tracked progress.
