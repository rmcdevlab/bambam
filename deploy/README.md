# BAMBAM production deployment

Public URL: https://rmc.cipcloud.net/bambam
Server: `192.168.1.143`, installation root: `/opt/rmc-deploy/bambam`.

## Release pipeline

Push to branch `release` to run `.github/workflows/release.yml`:

1. A GitHub-hosted runner builds `deploy/Dockerfile` using `frontend/` as context.
2. The workflow publishes `ghcr.io/rmcdevlab/bambam:sha-<commit>` and `:release`.
3. Runner `bambam-rmc-prod` pulls the exact published image digest.
4. `deploy/release.sh` backs up the existing database, runs pending migrations,
   starts the image, waits for authenticated readiness and checks public login.
5. On rollout failure the previous application image is restored. Database
   migrations are never reversed automatically; the backup is retained.

The release script verifies the running container's immutable image and, in
GitHub Actions, its OCI revision label against GITHUB_SHA before accepting the
rollout. A mismatch enters the same rollback path. This keeps production aligned
with the deployed release commit. (CR-086)

Build and deploy jobs use the temporary `GITHUB_TOKEN` for GHCR. No PAT, SSH key
or application/database secret is needed in GitHub Actions. The self-hosted job
only runs for `release`; pull-request workflows are not enabled here. Deploys
are serialized by both workflow concurrency and a server-side lock.

## Server configuration

- Runner directory: `/opt/actions-runner/bambam`, user: `github-runner`.
- Service: `actions.runner.rmcdevlab-bambam.bambam-rmc-prod.service`, enabled
  at boot, with runner automatic updates enabled.
- Runner labels: `self-hosted`, `Linux`, `X64`, `bambam`, `production`.
- `env/production.env`: existing private server settings, group-readable by the
  deployment user, outside the Docker build context and image. DATABASE_URL
  continues to use the existing external PostgreSQL database.
- `data/photos/`: persistent bind mount, writable by container UID 1000.
- `backups/`: private pre-deployment PostgreSQL dumps; monitor storage usage.
- `.env`: current BAMBAM_IMAGE digest, saved only after successful deployment.
- `previous-image.txt`: prior application image, for manual recovery.
- `compose.yaml`: installed release recipe. Next.js performs interval maintenance.

Use `docker compose ps` or `docker compose logs --tail 50 app` from the
installation root. To roll back application code manually, export BAMBAM_IMAGE
from `previous-image.txt`, then run:

```sh
docker compose up -d --no-build --no-deps --wait --wait-timeout 150 app
```

Check database compatibility before rolling back code after schema changes.
The pipeline does not update Traefik rules. `traefik.yaml` is installed at
`/opt/rmc-portal/traefik/config/dynamic/bambam.yaml`; the external Docker network
is `rmc-portal-network`. Server-local access is `127.0.0.1:3300`. The dedicated
security middleware allows same-origin QR camera scanning.

## Photos on CPAC BOX (repair CR-098)

Moves the repair photos from `data/photos/` to CPAC BOX. Nothing here deletes a
disk file. Every command runs inside the running container from the
installation root; detail lines go to the report file, the summary to the
screen. Send each summary to the developer before the next step.

```sh
cd /opt/rmc-deploy/bambam
R=backups/cr098; mkdir -p "$R"
box() { docker exec bambam node --conditions=react-server --import tsx scripts/cpacbox-photos.mts "$@"; }
```

1. Deploy the release with CR-098 (the pipeline applies the migration and the
   `box.cipcloud.net` host entry). Nothing changes yet: `FILE_STORAGE` unset = disk.
2. Add `CPACBOX_API_TOKEN=<token from the handoff>` to `env/production.env`,
   then recreate the container so it reads the file:
   `docker compose up -d --no-build --no-deps --force-recreate --wait app`.
3. `box check > "$R/check.jsonl"` must print upload ok / download ok / test file
   deleted. A failure here = token or network (`192.168.1.75:443`); stop.
4. Back up: `docker run --rm --env-file env/production.env postgres:17-alpine sh -c 'pg_dump "$DATABASE_URL" -Fc' > "$R/before.dump"`
   and `tar -czf "$R/photos-before.tgz" data/photos`. Both files must be non-empty.
5. In CPAC BOX, switch image compression / resizing **off** (sha256 must match).
6. `box manifest > "$R/manifest.jsonl"` (read-only). Expected: `missing_file`
   rows that lost their files before (D-174, about 41).
7. `box migrate --dry-run > "$R/dry-run.jsonl"`, then
   `box migrate --limit 10 > "$R/migrate-10.jsonl"`, then
   `box verify > "$R/verify-10.jsonl"` → `RESULT: OK`. Open a few of those tickets in the app.
8. `box migrate --all > "$R/migrate-all.jsonl"` (safe to re-run: moved rows are
   skipped, failed rows stay on disk and are retried), then
   `box verify > "$R/verify-all.jsonl"` → `RESULT: OK`, and the photo-row sum adds up.
9. New uploads to CPAC BOX: add `FILE_STORAGE=cpacbox` to `env/production.env`,
   recreate the container (step 2), upload one photo in the app, `box verify` again
   (`uploaded straight to CPAC BOX` = 1 or more).
10. Switch CPAC BOX compression back on.
11. Keep `data/photos/` and the step-4 backups until the owner confirms (at least
    30 days). Deleting the disk copies is a separate, later change.

Roll back: `box revert --all` points every moved photo back to its disk copy
(CPAC BOX files are kept); remove `FILE_STORAGE` (or set `local`) and recreate the
container. Photos uploaded straight to CPAC BOX have no disk copy and stay there.

## SSO and paths

Client `bam` production callback/logout registration was accepted on 2026-11-20:

- Callback: https://rmc.cipcloud.net/bambam/api/auth/callback/rmc-sso
- Post logout: https://rmc.cipcloud.net/bambam/signed-out
- Readiness: https://rmc.cipcloud.net/bambam/health/ready (bearer authentication)

Build-time public values are set in the Dockerfile. Local root-path development
uses an empty NEXT_PUBLIC_BASE_PATH. A different deployment path requires a
rebuild with matching public API URLs and SSO configuration.

SYNQ remains stopped with its deployment runner disabled and its volumes intact.
Do not restore SYNQ as part of BAMBAM deployment.

Read-only local development through production API: [AOK.md](AOK.md). (CR-061)
