#!/usr/bin/env node
/** Import verified private Ploishared snapshots. Default: dry run, aggregate output only. */
import { createHash } from "node:crypto";
import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import pg from "pg";

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migrationFile = "20261215000001_platform_booking_defaults.sql";
const migrationVersion = "20261215000001";

function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function nonblank(value) {
  return typeof value === "string" && value.trim() ? value : null;
}

/** Do not guess identities or pick a phone from conflicting source users. */
export function buildDefaults(phones, costs) {
  const grouped = new Map();
  const unmatched = [];
  for (const [source, rows] of [["phones", phones], ["costCenters", costs]]) {
    for (const row of rows) {
      const email = normalizeEmail(row.email);
      if (!email) {
        unmatched.push({ source, reason: "MISSING_EMAIL", row });
        continue;
      }
      if (email.length > 320 || !/^[^\s@]+@[^\s@]+$/.test(email)) {
        unmatched.push({ source, reason: "INVALID_EMAIL", row });
        continue;
      }
      if (!grouped.has(email)) grouped.set(email, { phones: [], costCenters: [] });
      grouped.get(email)[source].push(row);
    }
  }
  const contacts = [], conflicts = [];
  for (const [email, group] of grouped) {
    // A normalized email must identify a single source user across both snapshots.
    const identities = new Set([...group.phones, ...group.costCenters].map(row => row.username));
    const phoneValues = new Set(group.phones.map(row => nonblank(row.phone_number)).filter(Boolean));
    const costValues = new Set(group.costCenters.map(row => nonblank(row.cost_center)).filter(Boolean));
    if (identities.size !== 1 || identities.has(undefined) || phoneValues.size > 1 || costValues.size > 1) {
      conflicts.push({ email, reason: "AMBIGUOUS_SOURCE", ...group });
      continue;
    }
    const phone_number = [...phoneValues][0] ?? null;
    const cost_center = [...costValues][0] ?? null;
    if ((phone_number?.length ?? 0) > 100 || (cost_center?.length ?? 0) > 100) {
      conflicts.push({ email, reason: "VALUE_TOO_LONG", ...group });
      continue;
    }
    // Keep empty defaults too: all email-matched users are represented for later SSO fallback.
    contacts.push({ email, phone_number, cost_center });
  }
  contacts.sort((a, b) => a.email.localeCompare(b.email));
  return { contacts, unmatched, conflicts };
}

export async function loadSnapshot(directory, kind) {
  const root = resolve(directory);
  const manifest = JSON.parse(await readFile(resolve(root, "manifest.json"), "utf8"));
  const raw = await readFile(resolve(root, "users.json"));
  const expected = kind === "phones" ? manifest : manifest.files?.["users.json"];
  if (!expected || createHash("sha256").update(raw).digest("hex") !== expected.sha256) {
    throw new Error(`Snapshot checksum mismatch (${kind})`);
  }
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.length !== expected.rows) throw new Error(`Snapshot count mismatch (${kind})`);
  return { rows, manifest };
}

function planImport(contacts, existingRows) {
  const existing = new Map(existingRows.map(row => [row.email, row]));
  const result = { insertRows: 0, fillPhoneRows: 0, fillCostCenterRows: 0, preservePhoneRows: 0, preserveCostCenterRows: 0 };
  for (const contact of contacts) {
    const before = existing.get(contact.email);
    if (!before) result.insertRows++;
    if (contact.phone_number !== null) {
      if (nonblank(before?.phone_number)) result.preservePhoneRows++;
      else result.fillPhoneRows++;
    }
    if (contact.cost_center !== null) {
      if (nonblank(before?.cost_center)) result.preserveCostCenterRows++;
      else result.fillCostCenterRows++;
    }
  }
  return result;
}

export const upsertSQL = `
INSERT INTO platform.user_booking_defaults AS saved (email, phone_number, cost_center)
SELECT email, phone_number, cost_center
FROM jsonb_to_recordset($1::jsonb) AS source(email text, phone_number text, cost_center text)
ON CONFLICT (email) DO UPDATE SET
  phone_number = CASE WHEN NULLIF(btrim(saved.phone_number), '') IS NULL THEN EXCLUDED.phone_number ELSE saved.phone_number END,
  cost_center = CASE WHEN NULLIF(btrim(saved.cost_center), '') IS NULL THEN EXCLUDED.cost_center ELSE saved.cost_center END,
  updated_at = now()
WHERE (NULLIF(btrim(saved.phone_number), '') IS NULL AND EXCLUDED.phone_number IS NOT NULL)
   OR (NULLIF(btrim(saved.cost_center), '') IS NULL AND EXCLUDED.cost_center IS NOT NULL)
RETURNING email`;

async function main() {
  process.umask(0o077);
  const { values } = parseArgs({ options: {
    "env-file": { type: "string" }, "phone-snapshot": { type: "string" },
    "costcenter-snapshot": { type: "string" }, "report-dir": { type: "string" },
    apply: { type: "boolean", default: false },
  } });
  if (!values["phone-snapshot"] || !values["costcenter-snapshot"]) {
    throw new Error("Both --phone-snapshot and --costcenter-snapshot are required");
  }
  const privateEnv = values["env-file"] ? parseEnv(await readFile(resolve(values["env-file"]), "utf8")) : {};
  const connectionString = privateEnv.DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required (use --env-file for private configuration)");
  const phone = await loadSnapshot(values["phone-snapshot"], "phones");
  const cost = await loadSnapshot(values["costcenter-snapshot"], "costCenters");
  const prepared = buildDefaults(phone.rows, cost.rows);
  if (!prepared.contacts.length) throw new Error("No unambiguous email-matched source users");

  const reportDir = resolve(values["report-dir"] || resolve(frontend, "data/imports/booking-defaults", new Date().toISOString().replaceAll(":", "-")));
  await mkdir(reportDir, { recursive: true, mode: 0o700 });
  const saveReport = (name, data) => writeFile(resolve(reportDir, name), JSON.stringify(data, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  await saveReport("exclusions.json", { unmatched: prepared.unmatched, conflicts: prepared.conflicts });
  const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 5000, max: 1 });
  let client;
  try {
    client = await pool.connect();
    // Share the normal Goose runner's lock; schema, history and import commit together.
    await client.query("SELECT pg_advisory_lock(56002)");
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '10s'");
    await client.query("SET LOCAL statement_timeout = '60s'");
    const identity = (await client.query("SELECT current_database() AS database, inet_server_addr()::text AS host")).rows[0];
    const files = (await readdir(resolve(frontend, "db/migrations"))).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
    const history = (await client.query("SELECT DISTINCT ON(version_id) version_id::text,is_applied FROM public.goose_db_version ORDER BY version_id,id DESC")).rows;
    const applied = new Set(history.filter(row => row.is_applied).map(row => row.version_id));
    const known = new Set(files.map(name => BigInt(name.split("_")[0]).toString()));
    if ([...applied].some(version => version !== "0" && !known.has(version))) throw new Error("Database migration history is newer than the source checkout");
    const pending = files.filter(name => !applied.has(BigInt(name.split("_")[0]).toString()));
    if (pending.some(name => name !== migrationFile)) throw new Error("Unrelated pending migrations; refusing to apply them");
    const tableExists = (await client.query("SELECT to_regclass('platform.user_booking_defaults') IS NOT NULL AS present")).rows[0].present;
    if (tableExists !== applied.has(migrationVersion)) throw new Error("Defaults schema and migration history disagree");
    const before = tableExists ? (await client.query("SELECT email,phone_number,cost_center FROM platform.user_booking_defaults ORDER BY email")).rows : [];
    await saveReport("before.json", before);
    const summary = { mode: values.apply ? "apply" : "dry-run", target: identity,
      sourcePhoneRows: phone.rows.length, sourceCostCenterRows: cost.rows.length,
      matchedEmails: prepared.contacts.length,
      phoneValues: prepared.contacts.filter(row => row.phone_number !== null).length,
      costCenterValues: prepared.contacts.filter(row => row.cost_center !== null).length,
      unmatchedSourceRows: prepared.unmatched.length, conflictingEmails: prepared.conflicts.length,
      ...planImport(prepared.contacts, before), pendingMigrations: pending };
    if (values.apply) {
      if (!applied.has(migrationVersion)) {
        const source = await readFile(resolve(frontend, "db/migrations", migrationFile), "utf8");
        const up = source.split(/^--\s*\+goose\s+Up\s*$/m);
        if (up.length !== 2 || !up[1].includes("-- +goose Down")) throw new Error("Invalid migration markers");
        await client.query(up[1].split(/^--\s*\+goose\s+Down\s*$/m)[0]);
        await client.query("INSERT INTO public.goose_db_version(version_id,is_applied) VALUES($1,true)", [migrationVersion]);
      }
      const result = await client.query(upsertSQL, [JSON.stringify(prepared.contacts)]);
      summary.changedRows = result.rowCount;
      const after = (await client.query("SELECT email,phone_number,cost_center FROM platform.user_booking_defaults ORDER BY email")).rows;
      const byEmail = new Map(after.map(row => [row.email, row]));
      const beforeByEmail = new Map(before.map(row => [row.email, row]));
      for (const row of prepared.contacts) {
        const actual = byEmail.get(row.email), original = beforeByEmail.get(row.email);
        for (const field of ["phone_number", "cost_center"]) {
          const expected = nonblank(original?.[field]) ?? row[field];
          if (!actual || actual[field] !== expected) throw new Error("Post-import verification failed");
        }
      }
      // The exact same batch must be a no-op, including updated_at, on a second run.
      const repeated = await client.query(upsertSQL, [JSON.stringify(prepared.contacts)]);
      if (repeated.rowCount !== 0) throw new Error("Import is not idempotent");
      summary.rerunChangedRows = repeated.rowCount;
      await saveReport("after.json", after);
    }
    await saveReport("result.json", summary);
    await client.query(values.apply ? "COMMIT" : "ROLLBACK");
    console.log(JSON.stringify({ ...summary, reportDirectory: reportDir }));
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    // Never print driver messages that may contain contact values or credentials.
    console.error(JSON.stringify({ status: "failed", code: error.code || "IMPORT_ERROR",
      message: error instanceof pg.DatabaseError ? "Database import failed; transaction rolled back" : error.message }));
    process.exitCode = 1;
  } finally {
    if (client) {
      await client.query("SELECT pg_advisory_unlock(56002)").catch(() => {});
      client.release();
    }
    await pool.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error("Import configuration/snapshot validation failed"); process.exitCode = 1; });
}
