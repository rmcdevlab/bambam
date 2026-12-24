import "server-only";
import { NextResponse } from "next/server";
import { transaction } from "./db";
import { rows, one, query, text, invalid, fail, uuid, type DB, type Row } from "./query";
import { audit, actor, version } from "./audit";
import type { User } from "./service";
import { bangkokDay, isWeekend, type Holidays } from "@/lib/working-calendar";

// repair CR-095 (owner 2026-12-23): the holiday calendar (platform.holidays). The SLA rules read it through
// `holidays()`; settings ปฏิทินวันหยุด edits it (`settings.repair_options.manage`, checked by the settings controller),
// audited as create / update / delete on `holiday`. Admin may change or remove any row, whatever its source; a removed
// day (or the old day of a moved holiday) is remembered so the weekly ธปท. import (`holiday-sync.ts`) never brings it back.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FIRST_YEAR = 2020, LAST_YEAR = 2100, NAME_MAX = 200;

/** Every holiday day, for the working-day rules (`lib/working-calendar.ts`). */
export async function holidays(db?: DB): Promise<Holidays> {
  return new Set((await rows("platform.ListHolidayDays", {}, db)).map((r) => r.day as string));
}

// Ticket lists ask per row: a short in-process cache (cleared when this instance saves a holiday).
let cached: { at: number; days: Promise<Holidays> } | null = null;
const CACHE_MS = 60_000;
/** `holidays()` cached for a minute — for read-only screens, never for e-mail runs. */
export function cachedHolidays(): Promise<Holidays> {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    const days = holidays();
    cached = { at: Date.now(), days };
    days.catch(() => { if (cached?.days === days) cached = null; });
  }
  return cached.days;
}
/** Drops this instance's cache (after the ธปท. import). */
export function forgetCachedHolidays() { cached = null; }

function day(value: unknown, field = "day"): string {
  if (value == null || value === "") invalid({ [field]: "REQUIRED" });
  if (typeof value !== "string" || !DAY.test(value) || new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value) invalid({ [field]: "INVALID" });
  const y = Number((value as string).slice(0, 4));
  if (y < FIRST_YEAR || y > LAST_YEAR) invalid({ [field]: "INVALID" });
  return value as string;
}

const view = (r: Row) => ({ id: r.id as string, day: r.day as string, name: r.name as string, source: r.source as "bot" | "manual", weekend: isWeekend(r.day), updatedAt: r.updated_at, updatedBy: actor(r) });

/** settings GET /settings/holidays?year=YYYY — one year (default this year) and the years that have rows. */
export async function list(url: URL) {
  const q = url.searchParams.get("year"), year = q == null ? Number(bangkokDay(new Date()).slice(0, 4)) : Number(q);
  if (!Number.isInteger(year) || year < FIRST_YEAR || year > LAST_YEAR) invalid({ year: "INVALID" });
  const [items, years] = await Promise.all([rows("platform.AdminListHolidays", { year }), rows("platform.HolidayYears", {})]);
  return NextResponse.json({ data: { year, years: years.map((r) => Number(r.year)), items: items.map(view) } });
}

/** repair GET /repair/holidays?from&to — the holidays in a range (≤ 400 days) for screens (expected-date warning). */
export async function between(url: URL) {
  const from = day(url.searchParams.get("from"), "from"), to = day(url.searchParams.get("to"), "to");
  if (from > to) invalid({ from: "AFTER_TO" });
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 400) invalid({ to: "RANGE_TOO_LONG" });
  return NextResponse.json({ data: await rows("platform.ListHolidaysBetween", { from_day: from, to_day: to }) });
}

/** settings POST /settings/holidays · PATCH /settings/holidays/:id `{ day, name, updatedAt }` · DELETE /settings/holidays/:id. */
export async function save(u: User, id: string | null, b: Row, remove = false) {
  cached = null;
  const out = await transaction(async (db) => {
    const old = id ? await one("platform.LockHoliday", { id: uuid(id) }, db, "HOLIDAY_NOT_FOUND") : null;
    if (remove) {
      await query("platform.DeleteHoliday", { id: old!.id }, db);
      await query("platform.DismissHoliday", { day: old!.day, actor_id: u.id }, db);
      await audit(db, u, "delete", "holiday", old!.id, `${old!.day} ${old!.name}`);
      return null;
    }
    if (old) version(old, b);
    const d = day(b.day ?? old?.day), name = text(b.name ?? old?.name, "name", NAME_MAX, true);
    const taken = (await rows("platform.HolidayOnDay", { day: d }, db))[0];
    if (taken && taken.id !== old?.id) fail("HOLIDAY_DAY_TAKEN", "conflict");
    if (!old) {
      const r = await one("platform.InsertHoliday", { day: d, name, actor_id: u.id }, db);
      await audit(db, u, "create", "holiday", r.id, `${d} ${name}`);
      return { id: r.id as string, day: d };
    }
    if (old.day === d && old.name === name) return { id: old.id as string, day: d };
    await query("platform.UpdateHoliday", { id: old.id, day: d, name, actor_id: u.id }, db);
    if (old.day !== d) await query("platform.DismissHoliday", { day: old.day, actor_id: u.id }, db);
    const changes = [...(old.day !== d ? [{ field: "day", before: old.day, after: d }] : []), ...(old.name !== name ? [{ field: "name", before: old.name, after: name }] : [])];
    await audit(db, u, "update", "holiday", old.id, `${d} ${name}`, changes);
    return { id: old.id as string, day: d };
  });
  cached = null;
  if (!out) return new NextResponse(null, { status: 204 });
  const r = (await rows("platform.AdminListHolidays", { year: Number(out.day.slice(0, 4)) })).find((x) => x.id === out.id);
  return NextResponse.json({ data: r ? view(r) : null }, { status: id ? 200 : 201 });
}
