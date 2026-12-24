import "server-only";
import { rows, query, type DB, type Row } from "./query";
import { config } from "./config";
import { forgetCachedHolidays } from "./holidays";
import { bangkokDay, shiftDay, weekday } from "@/lib/working-calendar";

// repair CR-095 (owner 2026-12-23): once a week the holiday calendar (platform.holidays) takes the Bank of Thailand
// financial-institution holidays (API "Financial Institutions' Holidays", GET <BOT_HOLIDAYS_URL>?year=YYYY with the
// token in `Authorization`; 200 → `result.data[]` { Date, HolidayDescriptionThai, … }, 204 → year not announced yet).
// Run by maintenance from Monday 06:00 Bangkok, for this year and next; a failed run is retried every 6 hours until
// that week's run succeeds. Rules per year that ธปท. has announced:
//   * a day ธปท. lists and the calendar lacks → added (source 'bot') — unless an Admin removed that day before
//     (platform.holiday_dismissals);
//   * a 'bot' row no Admin has edited → takes ธปท.'s name; it is removed when ธปท. no longer lists its day;
//   * a row an Admin added or edited is never touched.
// Every change is audited on `holiday` with no actor (`data.system = "holiday_sync"`, shown as ระบบ).

const KEY = "platform.holiday_sync";
/** Bangkok hour on Monday from which the week's import runs. */
export const HOLIDAY_SYNC_HOUR = 6;
const RETRY_MS = 6 * 3600_000;
const NAME_MAX = 200;
const hourOf = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hourCycle: "h23" });

export type BotHoliday = { day: string; name: string };
export type HolidaySyncCounts = { added: number; renamed: number; removed: number };
type State = { week?: string; at?: string; attemptAt?: string; error?: string | null };

/** The Monday (Bangkok) of the week `day` falls in. */
const weekOf = (day: string) => shiftDay(day, -((weekday(day) + 6) % 7));

/** Whether the weekly import should run now, given what the last run stored. */
export function holidaySyncDue(now: Date, state: State | undefined) {
  const today = bangkokDay(now), week = weekOf(today);
  if (state?.week === week) return false;
  // Monday before 06:00: last week's run still stands.
  if (today === week && Number(hourOf.format(now)) < HOLIDAY_SYNC_HOUR && state?.week === weekOf(shiftDay(today, -1))) return false;
  if (state?.attemptAt && now.getTime() - Date.parse(state.attemptAt) < RETRY_MS) return false;
  return true;
}

/** One year from the ธปท. API; null = not announced yet (204 or no rows). Throws on anything unexpected, so a bad
 *  answer never removes holidays. */
export async function fetchBotYear(year: number, token: string, url: string): Promise<BotHoliday[] | null> {
  const res = await fetch(`${url}?year=${year}`, {
    headers: { Authorization: token, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(`BOT_HTTP_${res.status}`);
  const data = ((await res.json()) as { result?: { data?: unknown } } | null)?.result?.data;
  if (!Array.isArray(data)) throw new Error("BOT_BAD_RESPONSE");
  const out = new Map<string, string>();
  for (const x of data as Row[]) {
    const day = typeof x?.Date === "string" ? x.Date : "";
    const name = String(x?.HolidayDescriptionThai || x?.HolidayDescription || "").replace(/\s+/g, " ").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number(day.slice(0, 4)) !== year || !name) throw new Error("BOT_BAD_RESPONSE");
    if (!out.has(day)) out.set(day, [...name].slice(0, NAME_MAX).join(""));
  }
  return out.size ? [...out].map(([day, name]) => ({ day, name })) : null;
}

const log = (db: DB, action: string, id: string, name: string, changes: Row[] = []) =>
  query("platform.InsertAuditLog", {
    actor_user_id: null, action, target_type: "holiday", target_id: id,
    data: JSON.stringify({ entityName: name, changes, system: "holiday_sync" }),
  }, db);

/** Applies one announced year to the calendar (inside the caller's transaction). */
export async function mergeYear(db: DB, year: number, list: BotHoliday[]): Promise<HolidaySyncCounts> {
  const have = await rows("platform.SyncHolidaysOfYear", { year }, db);
  const dismissed = new Set((await rows("platform.HolidayDismissalsOfYear", { year }, db)).map((r) => r.day as string));
  const byDay = new Map(have.map((r) => [r.day as string, r])), listed = new Set(list.map((h) => h.day));
  const c: HolidaySyncCounts = { added: 0, renamed: 0, removed: 0 };
  for (const h of list) {
    const r = byDay.get(h.day);
    if (!r) {
      if (dismissed.has(h.day)) continue;
      const [ins] = await rows("platform.InsertBotHoliday", { day: h.day, name: h.name }, db);
      if (ins) { c.added++; await log(db, "create", ins.id, `${h.day} ${h.name}`); }
    } else if (r.source === "bot" && !r.edited_by_admin && r.name !== h.name) {
      await query("platform.RenameBotHoliday", { id: r.id, name: h.name }, db);
      c.renamed++;
      await log(db, "update", r.id, `${h.day} ${h.name}`, [{ field: "name", before: r.name, after: h.name }]);
    }
  }
  for (const r of have) {
    if (r.source !== "bot" || r.edited_by_admin || listed.has(r.day)) continue;
    await query("platform.DeleteBotHoliday", { id: r.id }, db);
    c.removed++;
    await log(db, "delete", r.id, `${r.day} ${r.name}`);
  }
  return c;
}

/**
 * The weekly import (maintenance, under its advisory lock, on its own client outside other transactions). `force`:
 * run now whatever the week / hour (internal maintenance call). Returns the counts, or null when nothing ran.
 */
export async function runHolidaySync(db: DB, now = new Date(), force = false): Promise<HolidaySyncCounts | null> {
  const { BOT_TOKEN: token, BOT_HOLIDAYS_URL: url } = config();
  if (!token) return null;
  const state = ((await rows("platform.LockAppSetting", { key: KEY }, db))[0]?.value ?? {}) as State;
  if (!force && !holidaySyncDue(now, state)) return null;
  const year = Number(bangkokDay(now).slice(0, 4)), years = [year, year + 1];
  let lists: (BotHoliday[] | null)[];
  try {
    lists = await Promise.all(years.map((y) => fetchBotYear(y, token, url)));
  } catch (err) {
    const error = err instanceof Error ? (err.name === "TimeoutError" ? "BOT_TIMEOUT" : err.message) : "BOT_FAILED";
    await query("platform.SaveAppSetting", { key: KEY, value: JSON.stringify({ ...state, attemptAt: now.toISOString(), error }), actor_id: null }, db);
    console.error(JSON.stringify({ event: "holiday_sync_failed", error }));
    return null;
  }
  const total: HolidaySyncCounts = { added: 0, renamed: 0, removed: 0 };
  await db.query("BEGIN");
  try {
    for (const [i, list] of lists.entries()) {
      if (!list) continue;
      const c = await mergeYear(db, years[i], list);
      total.added += c.added; total.renamed += c.renamed; total.removed += c.removed;
    }
    const value = { week: weekOf(bangkokDay(now)), at: now.toISOString(), attemptAt: now.toISOString(), error: null,
      years: years.filter((_, i) => lists[i]), ...total };
    await query("platform.SaveAppSetting", { key: KEY, value: JSON.stringify(value), actor_id: null }, db);
    await db.query("COMMIT");
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  }
  forgetCachedHolidays();
  console.log(JSON.stringify({ event: "holiday_sync", years: years.filter((_, i) => lists[i]), ...total }));
  return total;
}
