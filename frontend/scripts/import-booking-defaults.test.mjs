import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { test } from "node:test";
import { parseEnv } from "node:util";
import pg from "pg";
import { buildDefaults, loadSnapshot, upsertSQL } from "./import-booking-defaults.mjs";

test("matches by normalized email and preserves leading zeros and users without defaults", () => {
  const prepared = buildDefaults([
    { username: "one", email: " User@Example.com ", phone_number: "081-000-0000" },
    { username: "two", email: "empty@example.com", phone_number: " " },
  ], [{ username: "one", email: "user@example.com", cost_center: "001234" }]);
  assert.deepEqual(prepared.contacts, [
    { email: "empty@example.com", phone_number: null, cost_center: null },
    { email: "user@example.com", phone_number: "081-000-0000", cost_center: "001234" },
  ]);
  assert.equal(prepared.conflicts.length, 0);
});

test("quarantines shared email and contradictory snapshots instead of picking a person's value", () => {
  const prepared = buildDefaults([
    { username: "one", email: "same@example.com", phone_number: "0811111111" },
    { username: "two", email: "SAME@example.com", phone_number: "0822222222" },
    { username: "three", email: "mismatch@example.com", phone_number: "0833333333" },
  ], [{ username: "four", email: "mismatch@example.com", cost_center: "001234" }]);
  assert.equal(prepared.contacts.length, 0);
  assert.equal(prepared.conflicts.length, 2);
});

test("never matches missing/invalid emails or coerces non-string source values", () => {
  const prepared = buildDefaults([
    { username: "one", email: null, phone_number: "0811111111" },
    { username: "two", email: "invalid", phone_number: "0822222222" },
    { username: "three", email: "three@example.com", phone_number: null },
  ], [{ username: "three", email: "three@example.com", cost_center: null }]);
  assert.equal(prepared.unmatched.length, 2);
  assert.deepEqual(prepared.contacts, [{ email: "three@example.com", phone_number: null, cost_center: null }]);
});

test("refuses a tampered snapshot before database access", async () => {
  const directory = await mkdtemp(resolve(tmpdir(), "bambam-defaults-test-"));
  try {
    await writeFile(resolve(directory, "users.json"), "[]");
    await writeFile(resolve(directory, "manifest.json"), JSON.stringify({ rows: 0, sha256: "wrong" }));
    await assert.rejects(loadSnapshot(directory, "phones"), /checksum mismatch/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("PostgreSQL constraints and merge preserve edits, fill only missing fields and make reruns no-ops", {
  skip: !process.env.BOOKING_DEFAULTS_TEST_ENV_FILE,
}, async () => {
  const config = parseEnv(await readFile(process.env.BOOKING_DEFAULTS_TEST_ENV_FILE, "utf8"));
  const client = new pg.Client({ connectionString: config.DATABASE_URL, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    // Only a session-local TEMP table receives synthetic test data; nothing persists in production.
    const sql = await readFile(new URL("../db/migrations/20261215000001_platform_booking_defaults.sql", import.meta.url), "utf8");
    const up = sql.split("-- +goose Up")[1].split("-- +goose Down")[0]
      .replace("CREATE TABLE platform.user_booking_defaults", "CREATE TEMP TABLE booking_defaults_test");
    await client.query(up);
    const upsert = upsertSQL.replace("platform.user_booking_defaults", "pg_temp.booking_defaults_test");
    await client.query("INSERT INTO pg_temp.booking_defaults_test(email,phone_number,cost_center) VALUES ('saved@example.com','0999999999',NULL),('cost@example.com',NULL,'000999')");
    const batch = JSON.stringify([
      { email: "saved@example.com", phone_number: "0811111111", cost_center: "001234" },
      { email: "cost@example.com", phone_number: "0822222222", cost_center: "001111" },
      { email: "new@example.com", phone_number: null, cost_center: null },
    ]);
    assert.equal((await client.query(upsert, [batch])).rowCount, 3);
    const rows = (await client.query("SELECT email,phone_number,cost_center,updated_at FROM pg_temp.booking_defaults_test ORDER BY email")).rows;
    assert.equal(rows[0].cost_center, "000999");
    assert.equal(rows[0].phone_number, "0822222222");
    assert.equal(rows[1].phone_number, null);
    assert.equal(rows[1].cost_center, null);
    assert.equal(rows[2].phone_number, "0999999999");
    assert.equal(rows[2].cost_center, "001234");
    assert.equal((await client.query(upsert, [batch])).rowCount, 0);
    assert.deepEqual((await client.query("SELECT email,phone_number,cost_center,updated_at FROM pg_temp.booking_defaults_test ORDER BY email")).rows, rows);
    await client.query("SAVEPOINT invalid_email");
    await assert.rejects(client.query("INSERT INTO pg_temp.booking_defaults_test(email) VALUES ('Mixed@Example.com')"), { code: "23514" });
    await client.query("ROLLBACK TO SAVEPOINT invalid_email");
    await client.query("SAVEPOINT duplicate_email");
    await assert.rejects(client.query("INSERT INTO pg_temp.booking_defaults_test(email) VALUES ('saved@example.com')"), { code: "23505" });
    await client.query("ROLLBACK TO SAVEPOINT duplicate_email");
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    await client.end();
  }
});
