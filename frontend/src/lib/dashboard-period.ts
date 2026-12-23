// Dashboard period (repair CR-091, owner 2026-12-18), shared by the server (#44 window) and the แดชบอร์ด tabs (CR-092):
// the presets, any month (`period=month&month=YYYY-MM`) or a custom range (`period=custom&from&to`, to ≤ today,
// at most MAX_RANGE_DAYS days). Dates are Bangkok calendar days as YYYY-MM-DD. Pure functions only (no server / DOM).

export type DashboardPeriodKey = "30d" | "month" | "prev" | "quarter" | "year" | "custom";
export type PeriodQuery = { period?: DashboardPeriodKey; month?: string; from?: string; to?: string };

export const PERIOD_PRESETS: { value: Exclude<DashboardPeriodKey, "custom">; label: string }[] = [
  { value: "30d", label: "30 วันล่าสุด" }, { value: "month", label: "เดือนนี้" }, { value: "prev", label: "เดือนก่อน" },
  { value: "quarter", label: "ไตรมาสนี้" }, { value: "year", label: "ปีนี้" },
];
export const PERIOD_KEYS: readonly DashboardPeriodKey[] = ["30d", "month", "prev", "quarter", "year", "custom"];
/** Longest custom range, in days. */
export const MAX_RANGE_DAYS = 366;
/** Earliest month the month picker offers (the system went live in 2026; a little slack). */
export const FIRST_YEAR = 2025;
export const MONTHS_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

const be = (y: number) => y + 543;
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day as YYYY-MM-DD (rejects 2026-02-30). */
export const isDay = (v: string) => DATE_RE.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const isMonth = (v: string) => MONTH_RE.test(v);
export const daysInclusive = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** `ก.ย. 2569` for `2026-09`. */
export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS_TH[m - 1]} ${be(y)}`;
}

/** `1 – 15 ธ.ค. 2569`, `1 พ.ย. – 15 ธ.ค. 2569`, `1 ธ.ค. 2568 – 15 ม.ค. 2569` (one day: `15 ธ.ค. 2569`). */
export function rangeLabel(from: string, to: string) {
  const [fy, fm, fd] = from.split("-").map(Number), [ty, tm, td] = to.split("-").map(Number);
  const end = `${td} ${MONTHS_TH[tm - 1]} ${be(ty)}`;
  if (from === to) return end;
  if (fy !== ty) return `${fd} ${MONTHS_TH[fm - 1]} ${be(fy)} – ${end}`;
  if (fm !== tm) return `${fd} ${MONTHS_TH[fm - 1]} – ${end}`;
  return `${fd} – ${end}`;
}

/** Why a custom range cannot be used, or null when it can (same rules as the server). */
export function rangeError(from: string, to: string, today: string): string | null {
  if (!isDay(from) || !isDay(to)) return "กรุณาเลือกวันที่เริ่มและวันที่สิ้นสุด";
  if (to > today) return "วันที่สิ้นสุดต้องไม่เกินวันนี้";
  if (from > to) return "วันที่เริ่มต้องไม่อยู่หลังวันที่สิ้นสุด";
  if (daysInclusive(from, to) > MAX_RANGE_DAYS) return `เลือกช่วงได้ไม่เกิน ${MAX_RANGE_DAYS} วัน`;
  return null;
}

/** The label of a period as the user picked it (the server sends the same label back with the figures). */
export function periodLabel(q: PeriodQuery, today: string) {
  if (q.period === "custom" && q.from && q.to) return rangeLabel(q.from, q.to);
  if (q.period === "month" && q.month && q.month !== today.slice(0, 7)) return monthLabel(q.month);
  return PERIOD_PRESETS.find((p) => p.value === (q.period ?? "30d"))?.label ?? "30 วันล่าสุด";
}

/** The period part of a URL query (unknown / incomplete values fall back to 30 วันล่าสุด). */
export function readPeriod(params: URLSearchParams): PeriodQuery {
  const period = params.get("period") as DashboardPeriodKey | null;
  if (period === "custom") {
    const from = params.get("from") ?? "", to = params.get("to") ?? "";
    return isDay(from) && isDay(to) ? { period, from, to } : { period: "30d" };
  }
  if (period === "month") {
    const month = params.get("month") ?? "";
    return isMonth(month) ? { period, month } : { period };
  }
  return period && PERIOD_KEYS.includes(period) ? { period } : { period: "30d" };
}

/** `period=…[&month=…|&from=…&to=…]` for links between the dashboard tabs; '' for the default. */
export function periodSearch(q: PeriodQuery) {
  const p = new URLSearchParams();
  if (q.period && q.period !== "30d") p.set("period", q.period);
  if (q.period === "month" && q.month) p.set("month", q.month);
  if (q.period === "custom" && q.from && q.to) { p.set("from", q.from); p.set("to", q.to); }
  return p.toString();
}
