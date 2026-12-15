# Ploishared contact snapshot

Requested by the owner on 2026-12-15; source address corrected to `192.168.1.52:3306`.

- Source: MySQL database `ploishared`, table `users` (not a table named `ploishared`).
- Account: `bambam`@`%`, with `SELECT` on `ploishared`.* only. No write privileges. The owner requested access to all source data; this grant covers all tables in this database, not unrelated databases on the server.
- Private configuration: `frontend/.env.mysql.local`, mode `0600`, ignored by Git. Contains `MYSQL_SOURCE_HOST`, `MYSQL_SOURCE_PORT`, `MYSQL_SOURCE_DATABASE`, `MYSQL_SOURCE_USER`, `MYSQL_SOURCE_PASSWORD`. Password is randomly generated; the administrative credentials are not saved.
- This file is explicitly loaded by the import script; Next.js does not automatically load `.env.mysql.local`. Existing PostgreSQL `DATABASE_URL` and application runtime configuration are unchanged.
- Run `python3 frontend/scripts/import-ploishared.py` from the repository root with PyMySQL installed. Each run reads with the `bambam` account and creates a new private snapshot under `frontend/data/imports/ploishared/<UTC timestamp>/`.
- `users.json` contains only `username`, `email`, `old_id`, `phone_number`. Source strings and NULLs are preserved; no phone normalization or user matching is performed. `manifest.json` records source, time, counts and SHA-256. Files use `0600`, snapshot directories `0700`; the entire data directory is ignored by Git.
- Initial snapshot: `20261215T025702.622543Z`, 247 rows, 168 with nonblank phone numbers, 79 without. Verified all 9 source tables/views readable, writes denied, file counts/checksum/permissions and Git exclusions.
- Subsequent owner-authorized PostgreSQL import completed 2026-12-15 under car_booking CR-030/031 Stage 1A: `bam_workspace.platform.user_booking_defaults`, 208 email mappings, 129 phones, 86 latest Cost Centers. Existing users/roles unchanged. See `docs/modules/car_booking/changes/CR-030-031-stage-1A-report.md` for backup, verification and dry-run instructions. Recurring source synchronization remains pending. Stage 1B / CR-032 now implements S02 own-default reads/phone saves and verified SSO missing-Cost-Center fallback (release 88ec8fe, Actions 49458283137).
