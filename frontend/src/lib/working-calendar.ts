// repair CR-095 (owner 2026-12-23): working days for every SLA rule. A working day = Monday–Friday (Asia/Bangkok) that
// is not in the holiday calendar (platform.holidays, settings ปฏิทินวันหยุด). Pure functions, used by the server (SLA
// e-mail, dashboard, ticket lists) and by screens (the expected-date warning). Days are "YYYY-MM-DD" in Bangkok; Bangkok
// has no daylight saving, so a day is always 00:00–24:00 at +07:00.

export type Holidays = ReadonlySet<string>;

const DAY_MS = 86_400_000;
const OFFSET_MS = 7 * 3_600_000;
/** SLA ขั้นรับเคส: a job must be started within this many working hours of reaching the queue (owner option ก). */
export const RESPONSE_SLA_HOURS = 24;

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" });

/** "2026-12-23" — the Bangkok date of an instant. */
export const bangkokDay = (d: Date) => ymd.format(d);
export const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** 0 = Sunday … 6 = Saturday. */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const isWeekend = (day: string) => weekday(day) === 0 || weekday(day) === 6;
export const isWorkingDay = (day: string, holidays: Holidays) => !isWeekend(day) && !holidays.has(day);
/** 00:00 Bangkok of a day, as an instant. */
const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`) - OFFSET_MS;

/** The first working day after `day`. */
export function nextWorkingDay(day: string, holidays: Holidays) {
  let d = shiftDay(day, 1);
  for (let i = 0; i < 366 && !isWorkingDay(d, holidays); i++) d = shiftDay(d, 1);
  return d;
}

/** The last working day before `day`. */
export function previousWorkingDay(day: string, holidays: Holidays) {
  let d = shiftDay(day, -1);
  for (let i = 0; i < 366 && !isWorkingDay(d, holidays); i++) d = shiftDay(d, -1);
  return d;
}

/** Working days d with from < d ≤ to (0 when to ≤ from): "เกินกำหนด n วัน" after an expected date. */
export function workingDaysAfter(from: string, to: string, holidays: Holidays) {
  let n = 0;
  for (let d = shiftDay(from, 1), i = 0; d <= to && i < 3660; d = shiftDay(d, 1), i++) if (isWorkingDay(d, holidays)) n++;
  return n;
}

/**
 * `start` + `hours` counted only through working days (owner option ก): time on a non-working day does not count, so a
 * start on a non-working day begins at 00:00 of the next working day. Fri 15:00 + 24 h → Mon 15:00; Sat 10:00 → Tue 00:00.
 */
export function addWorkingHours(start: Date, hours: number, holidays: Holidays): Date {
  let at = start.getTime(), left = hours * 3_600_000;
  for (let i = 0; i < 3660 && left > 0; i++) {
    const day = bangkokDay(new Date(at)), end = startOf(day) + DAY_MS;
    if (isWorkingDay(day, holidays)) { const used = Math.min(left, end - at); at += used; left -= used; }
    else at = end;
  }
  return new Date(at);
}

/** When a job that reached the queue at `queuedAt` must be started (SLA ขั้นรับเคส). */
export const responseDueAt = (queuedAt: Date | string, holidays: Holidays) =>
  addWorkingHours(new Date(queuedAt), RESPONSE_SLA_HOURS, holidays);
