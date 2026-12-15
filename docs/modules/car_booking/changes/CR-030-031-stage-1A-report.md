# CR-030 / CR-031 — Stage 1A PostgreSQL import report

Status: ACCEPTED (2026-12-15) — owner authorized merge/commit/push to release; tag car_booking-stage-1A

## What was built

- Added migration `20261215000001_platform_booking_defaults.sql`: `platform.user_booking_defaults`, UUID ID, unique normalized email, nullable phone/Cost Center, timestamps and value constraints.
- Applied it to the actual BAMBAM database, `bam_workspace` on `192.168.1.196:5432`, verified against the running production container's private configuration.
- Imported 208 email-matched source users, with 129 phone values and 86 latest Cost Centers. Empty defaults remain NULL; future first login is not required before a source contact can be stored.
- Added a dry-run-first importer with checksum validation, private reports, identity-conflict quarantine, one-transaction schema/history/import, shared migration lock, refusal of unrelated pending migrations, fill-empty-only updates and idempotence verification.

## Acceptance criteria

- [x] Production target independently verified from the running BAMBAM container.
- [x] Backup before mutation, valid PostgreSQL custom-format archive, permissions 0600.
- [x] All 208 prepared email mappings imported; 129 phone values / 86 Cost Centers verified field by field.
- [x] Existing values preserved by merge rules; TEMP-table integration tests cover preserving edits while filling another missing field.
- [x] Same-batch rerun changes zero rows; a separate post-commit dry-run proposes zero inserts/fills and shows no pending migrations.
- [x] Source accounts remain read-only; existing BAMBAM `platform.users` still has 25 rows. No user accounts, roles or bookings were created/updated.
- [x] Private data/reports/env files are ignored by Git; no contact values or passwords in tracked files or aggregate tool output.
- [x] Stage stopped after schema/import; no runtime API, form or SSO changes/deployment.

## Demo and operation

From a database client connected with the existing private BAMBAM PostgreSQL configuration:

```sql
SELECT count(*) AS users,
       count(phone_number) AS phones,
       count(cost_center) AS cost_centers
FROM platform.user_booking_defaults;
-- 208 / 129 / 86
```

Repeat the read-only import preview from the repository root:

```sh
node frontend/scripts/import-booking-defaults.mjs \
  --env-file frontend/.env.before-aok.local \
  --phone-snapshot frontend/data/imports/ploishared/20261215T025702.622543Z \
  --costcenter-snapshot frontend/data/imports/ploishared-costcenters/20261215T031240.004479Z
```

`--apply` explicitly applies the validated migration/import; omitting it always rolls back. This is a database maintenance CLI using private admin configuration, independent of the read-only AOK application mode. No test account or browser demo is needed for the data-only stage; the existing app remains at https://rmc.cipcloud.net/bambam.

## Verification

- Five Node tests passed, including the PostgreSQL merge/constraints integration test. Synthetic records existed only in a session-local TEMP table and were rolled back.
- `npm run lint`, `npm run typecheck`, `npm run build` passed. Existing lint warnings (9) and filesystem-tracing build warnings (2) remain; no new errors.
- Normal Goose history contains exactly one applied record for version `20261215000001`.
- Independent verification from the running production container returned 208 users / 129 phones / 86 Cost Centers.
- No browser/e2e test was needed: application behavior was not changed. No full backup restore was performed; the archive passed `pg_restore -l` validation.

## Backup and private reports

- Backup: `/opt/rmc-deploy/bambam/backups/before-booking-defaults-20261215T031802Z.dump` (309281 bytes, 0600).
- Applied import: `frontend/data/imports/booking-defaults/2026-12-15T03-19-55.459Z/` contains `before.json`, `after.json`, `exclusions.json`, `result.json` (0600).
- Post-commit dry-run: `frontend/data/imports/booking-defaults/2026-12-15T03-20-13.060Z/`.
- The 39 source users without email are excluded. Both snapshots record these same people, giving 78 source-row exclusions, not 78 distinct users. Their original values remain in the private source snapshots/reports.

## Known gaps and next stage

- Runtime reads/phone saves in S02 and verified-login `COSTCENTER_PAYMENT` fallback are Stage 1B, not implemented or deployed. 122 email-matched users have no imported Cost Center and will need that fallback when enabled.
- Missing-email users require corrected source identity data or an explicitly authorized alternate matching rule; no fallback matching was guessed.
- Live booking persistence/approval remains outside this stage. Cost Center edit persistence on booking submit still needs a rule before extending the PATCH contract.
- Shared runtime code touched: none (`internal/platform`, `components/shared`, `lib`, server platform auth unchanged). Shared database: new `platform.user_booking_defaults` only, plus standard Goose history. Shared docs: project glossary and previously authorized SSO requirement documentation.
