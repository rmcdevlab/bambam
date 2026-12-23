import type { ClosedReason, CostType, OwnerAdmin, Priority, TicketCost, TicketStep, TicketSummary, WorkBy } from "../types";

/**
 * Per step (CR-005, wording CR-009 / D-060; CR-081 รอประเมินงาน / ประเมินความพึงพอใจ): แจ้งงาน → รับเรื่อง → (รอประเมินงาน) → กำลังดำเนินการ → (ส่งกลับให้แก้) → เสร็จ →
 * ประเมินความพึงพอใจ. Badge label + soft colours; `awaiting_rating` reads "รอคุณประเมินความพึงพอใจ" for the reporter.
 */
export const STEP = {
  /** CR-079: a team job opened to close later. */
  team_working: { label: "ทีมกำลังแก้ไข", color: "bg-status-in-progress/10 text-status-in-progress", solid: "bg-status-in-progress", ring: "ring-status-in-progress/15" },
  awaiting_assessment: { label: "รับเคส", color: "bg-status-new/10 text-status-new", solid: "bg-status-new", ring: "ring-status-new/15" },
  /** CR-081: started without an expected date, until the technician sets one. */
  awaiting_date: { label: "รอประเมินงาน", color: "bg-status-awaiting-date/10 text-status-awaiting-date", solid: "bg-status-awaiting-date", ring: "ring-status-awaiting-date/15" },
  in_repair: { label: "รับเรื่อง/กำลังดำเนินการ", color: "bg-status-in-progress/10 text-status-in-progress", solid: "bg-status-in-progress", ring: "ring-status-in-progress/15" },
  reworking: { label: "ส่งกลับให้แก้", color: "bg-status-rework/10 text-status-rework", solid: "bg-status-rework", ring: "ring-status-rework/15" },
  awaiting_rating: { label: "รอประเมินความพึงพอใจ", color: "bg-status-resolved/10 text-status-resolved", solid: "bg-status-resolved", ring: "ring-status-resolved/15" },
  closed: { label: "ปิดงานแล้ว", color: "bg-status-closed/10 text-status-closed", solid: "bg-status-closed", ring: "ring-status-closed/15" },
} as const satisfies Record<TicketStep, { label: string; color: string; solid: string; ring: string }>;

/** Badge text for this viewer: the reporter is asked directly while it waits for the rating. */
export function stepLabel(ticket: Pick<TicketSummary, "step" | "awaitingMyConfirmation">) {
  return ticket.step === "awaiting_rating" && ticket.awaitingMyConfirmation ? "รอคุณประเมินความพึงพอใจ" : STEP[ticket.step].label;
}

export const CLOSED_LABELS: Record<ClosedReason, string> = {
  confirmed: "ประเมินความพึงพอใจแล้ว", auto_closed: "ปิดอัตโนมัติ", team_handled: "ทีมดำเนินการเอง", admin_closed: "Admin ปิดงาน",
};
export const PRIORITY_LABELS: Record<Priority, string> = { critical: "ฉุกเฉิน", high: "สูง", medium: "ปกติ", low: "ต่ำ" };
export const RATING_LABELS = ["", "ต้องปรับปรุง", "พอใช้", "ดี", "ดีมาก", "ยอดเยี่ยม"];

/** Symptom names, then the typed symptom (CR-008). */
export const ticketTitle = (ticket: Pick<TicketSummary, "symptoms" | "symptomOther">) =>
  [...ticket.symptoms.map((s) => s.name), ...(ticket.symptomOther ? [ticket.symptomOther] : [])].join(" · ");
/**
 * The category; CR-014: `อื่น ๆ · {typed name}` under the "อื่น ๆ" category; before CR-014 a typed
 * category had no category (CR-008).
 */
export const categoryName = (ticket: Pick<TicketSummary, "category" | "categoryOther">) =>
  ticket.category
    ? [ticket.category.name, ticket.categoryOther].filter(Boolean).join(" · ")
    : ticket.categoryOther ?? "อื่นๆ";
/** "ชั้น 5"; a floor named in Thai (e.g. `ลานจอดรถ` of พื้นที่ภายนอกอาคาร, CR-014) shows its name only. */
export const floorLabel = (name: string) => (/^\p{Script=Thai}/u.test(name) ? name : `ชั้น ${name}`);
/**
 * Location line without the building (CR-014): `ชั้น {n} · {room}` + ` · {extra spot}`; tickets before
 * CR-014 keep `ชั้น {n} · {spot}`. A part equal to the one before it is shown once (ลานจอดรถ · ลานจอดรถ).
 */
export function placeLine(t: Pick<TicketSummary, "floor" | "room" | "locationDetail">) {
  const parts = [floorLabel(t.floor.name), t.room?.name, t.locationDetail].filter((p): p is string => !!p);
  return parts.filter((p, i) => p !== parts[i - 1]).join(" · ");
}
/** `{building} ชั้น {n} · {room}` (+ extra spot). */
export const ticketLocation = (ticket: Pick<TicketSummary, "building" | "floor" | "room" | "locationDetail">) =>
  `${ticket.building.name} ${placeLine(ticket)}`;
export const ticketHref = (id: string) => `/repair/tickets/${encodeURIComponent(id)}`;

/** "ช่างของบริษัท" / "ช่างภายนอก · แอร์, ไฟฟ้า" (+ contractor name for staff) / "จัดหาผ่าน CPO" (CR-064). */
export function workByText(ticket: Pick<TicketSummary, "workBy" | "contractor" | "contractorTypes">) {
  const by: WorkBy | null = ticket.workBy;
  if (!by) return "";
  if (by === "in_house") return "ช่างของบริษัท";
  if (by === "cpo") return "จัดหาผ่าน CPO";
  const types = ticket.contractorTypes.join(", ");
  return ["ช่างภายนอก", ticket.contractor?.name, types].filter(Boolean).join(" · ");
}

const dayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" });
const thaiDate = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" });
const thaiTime = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export function shortDate(value: string, withYear = false) {
  const parts = thaiDate.formatToParts(new Date(value));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")} ${get("month")}${withYear ? ` ${get("year")}` : ""}`;
}
/** "14 ต.ค. 08:40" */
export function dateTime(value: string, withYear = false) {
  return `${shortDate(value, withYear)} ${thaiTime.format(new Date(value))}`;
}
/** "08:40" (Asia/Bangkok) */
export function timeOf(value: string) {
  return thaiTime.format(new Date(value));
}
/** `YYYY-MM-DD` (a Bangkok calendar day) → "20 ต.ค." */
export function dayLabel(day: string, withYear = false) {
  return shortDate(`${day}T12:00:00+07:00`, withYear);
}
/** Today in Asia/Bangkok as `YYYY-MM-DD`. */
export function todayBangkok(now = new Date()) {
  return dayFormatter.format(now);
}
/** `YYYY-MM-DD` plus `days` calendar days. */
export function addDays(day: string, days: number) {
  const d = new Date(`${day}T12:00:00+07:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return dayFormatter.format(d);
}
export function listDate(value: string, now = new Date()) {
  const date = new Date(value);
  const day = dayFormatter.format(date);
  if (day === dayFormatter.format(now)) return thaiTime.format(date);
  if (day === dayFormatter.format(new Date(now.getTime() - 86_400_000))) return `เมื่อวาน ${thaiTime.format(date)}`;
  const year = (d: Date) => dayFormatter.formatToParts(d).find((p) => p.type === "year")?.value;
  return year(date) === year(now) ? `${shortDate(value)} ${thaiTime.format(date)}` : shortDate(value, true);
}

/** CR-062: ประเภทค่าใช้จ่าย labels (S10 radio, S07 result, PDF). */
export const COST_LABELS: Record<CostType, string> = { ga: "GA", capex: "CAPEX", none: "ไม่มีค่าใช้จ่าย" };
const baht = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "GA · 12,500.00 บาท" · "CAPEX · 85,000.00 บาท · IO 4500012345" · "ไม่มีค่าใช้จ่าย" (CR-066: IO, was PO). */
export function costText(cost: TicketCost) {
  return [COST_LABELS[cost.type], cost.budget != null && `${baht.format(cost.budget)} บาท`, cost.poNo && `IO ${cost.poNo}`].filter(Boolean).join(" · ");
}

/**
 * CR-065 / CR-083 `Admin ผู้ดูแล` as text: the names (the viewer reads "คุณ") and where they come from —
 * `ตามหมวดงาน` (category Admins), `รับงานโยก` (owner Admin of a moved job) or nobody set (every Admin).
 */
export function ownerAdminText(owner: OwnerAdmin, meId?: string): { names: string; source: string; mine: boolean } {
  if (owner.kind === "all") return { names: "Admin ทุกคน", source: "หมวดนี้ยังไม่มี Admin ผู้ดูแล", mine: true };
  const mine = owner.admins.some((a) => a.id === meId);
  const names = [...owner.admins].sort((a, b) => Number(b.id === meId) - Number(a.id === meId)).map((a) => a.id === meId ? `${a.name} (คุณ)` : a.name).join(", ");
  return { names, source: owner.kind === "owner" ? "รับงานโยก" : "ตามหมวดงาน", mine };
}
