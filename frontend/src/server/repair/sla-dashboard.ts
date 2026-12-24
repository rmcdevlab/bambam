import "server-only";
import { rows, fail, invalid, uuid, type Row } from "../platform/query";
import type { User } from "../platform/service";
import { requirePermission as permit } from "../platform/permissions";
import { can } from "./service";
import { addDays, bangkokDate, daysBetween } from "./sla";
import { holidays } from "../platform/holidays";
import { nextWorkingDay, responseDueAt, workingDaysAfter } from "@/lib/working-calendar";
import { FIRST_YEAR, MAX_RANGE_DAYS, MONTHS_TH, PERIOD_KEYS, isDay, isMonth, rangeLabel, type DashboardPeriodKey } from "@/lib/dashboard-period";

// repair CR-074: GET /repair/dashboard — แดชบอร์ด (mockup `ui/mockups/dashboard-sla.html`). Everyone who sees S11
// (`repair.ticket.view_all` + manages or works tickets, `seesRepairQueue`). Every figure comes from one ticket read
// (`repair.DashboardTickets`) with the place / category / Admin / repairer filters applied; the period filter applies to the
// "reported in the period" figures. CR-096 (owner 2026-12-24): the open-work figures (งานคงค้าง, steps, aging, watch) are
// the tickets reported in the period that are still open now — a month without reports shows no open work.
//
// Definitions (CR-076, owner 2026-12-09):
//  * SLA = the expected date T the technician set (`expected_done_on`). เลยกำหนด = not ซ่อมเสร็จ and T < today;
//    ใกล้ครบกำหนด = T today or tomorrow.
//  * เริ่มดำเนินการภายใน 24 ชม. = started (`assessed_at`) within 24 h of the report (the CR-072 reminder threshold).
//    Measured = started, or not started and older than 24 h. Team-handled records are not measured.
//    CR-095 (owner 2026-12-23): SLA ขั้นรับเคส — 24 working hours from reaching the queue (report / latest hand-over,
//    `queued_at`), and every day count is in working days (`lib/working-calendar.ts`, holiday calendar): ใกล้ครบกำหนด =
//    T today up to the next working day; เลยกำหนด n วัน = working days after T.
//  * ปิดงานตามแผน = ซ่อมเสร็จ (`resolved_at`, Bangkok date) on or before T. Measured = finished (not reopened) or still
//    open after T.
//  * `source`: all (default) · `technician` (went to a technician) · `team` (team-handled records, F04).
//  * Breakdowns (reported in the period): zones = building · floor (the system has no other zone), categories, and
//    symptoms (category + symptom picked on the report).

// repair CR-091 (owner 2026-12-18): besides the presets, any month (`period=month&month=YYYY-MM`) and a custom range
// (`period=custom&from=YYYY-MM-DD&to=YYYY-MM-DD`, to ≤ today, at most 366 days). The trend shows the 6 months that end
// in the period's last month.
const PERIODS = PERIOD_KEYS;
type Period = DashboardPeriodKey;
const MONTHS = MONTHS_TH;
const RANK = ["critical", "high", "medium", "low"];
const be = (y: number) => y + 543;
const DAY = 86_400_000;
const start = (day: string) => new Date(`${day}T00:00:00+07:00`);

type Window = { from: string; to: string; label: string; month: string | null; prevFrom: string; prevTo: string };

/** First and last Bangkok day of the period + its label, and the window before it of the same length. */
function window(key: Period, today: string, q: URLSearchParams): Window {
  const [y, m] = today.split("-").map(Number);
  const first = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}-01`;
  const lastOf = (yy: number, mm: number) => addDays(mm === 12 ? first(yy + 1, 1) : first(yy, mm + 1), -1);
  let from: string, to: string, label: string, month: string | null = null;
  if (key === "month") {
    const pick = q.get("month");
    let my = y, mm = m;
    if (pick) {
      if (!isMonth(pick) || pick > today.slice(0, 7) || Number(pick.slice(0, 4)) < FIRST_YEAR) invalid({ month: "INVALID" });
      [my, mm] = pick.split("-").map(Number);
    }
    from = first(my, mm); to = my === y && mm === m ? today : lastOf(my, mm); label = `${MONTHS[mm - 1]} ${be(my)}`; month = from.slice(0, 7);
  } else if (key === "custom") {
    const f = q.get("from") ?? "", t = q.get("to") ?? "";
    if (!isDay(f)) invalid({ from: "INVALID" });
    if (!isDay(t) || t > today) invalid({ to: "INVALID" });
    if (f > t) invalid({ from: "AFTER_TO" });
    if (daysBetween(f, t) + 1 > MAX_RANGE_DAYS) invalid({ to: "RANGE_TOO_LONG" });
    from = f; to = t; label = rangeLabel(f, t);
  }
  else if (key === "prev") { const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1; from = first(py, pm); to = lastOf(py, pm); label = `${MONTHS[pm - 1]} ${be(py)}`; }
  else if (key === "quarter") { const q4 = Math.floor((m - 1) / 3); from = first(y, q4 * 3 + 1); to = today; label = `ไตรมาส ${q4 + 1}/${be(y)}`; }
  else if (key === "year") { from = first(y, 1); to = today; label = `ปี ${be(y)}`; }
  else { from = addDays(today, -29); to = today; label = "30 วันล่าสุด"; }
  const length = daysBetween(from, to) + 1;
  return { from, to, label, month, prevFrom: addDays(from, -length), prevTo: addDays(from, -1) };
}

const titleOf = (t: Row) => [t.symptoms, t.symptom_other].filter(Boolean).join(" · ") || "—";
const time = (v: unknown) => new Date(v as string).getTime();
/** Earliest of a timestamp column (pg gives Date objects), as ISO; null when none. */
const earliest = (list: Row[], col: string) => { const ts = list.map((t) => t[col]).filter(Boolean).map(time); return ts.length ? new Date(Math.min(...ts)).toISOString() : null; };
const resolvedDay = (t: Row) => (t.resolved_at ? bangkokDate(new Date(t.resolved_at)) : null);

export async function dashboard(u: User, url: URL) {
  permit(u.permissions, "repair.ticket.view_all");
  if (!["repair.ticket.close_any", "repair.ticket.handover_any", "repair.overview.view", "repair.ticket.work"].some((p) => can(u, p))) fail("FORBIDDEN", "forbidden");
  const q = url.searchParams, period = (PERIODS as readonly string[]).includes(q.get("period") ?? "") ? (q.get("period") as Period) : "30d";
  const optional = (name: string) => (q.get(name) ? uuid(q.get(name), name) : null);
  // CR-096: ผู้รับผิดชอบ = the job's Admin ผู้ดูแล (`adminId`); ประเภทช่าง = `workBy` in_house · outside (contractor / CPO).
  const workBy = q.get("workBy") ?? "";
  if (workBy && workBy !== "in_house" && workBy !== "outside") invalid({ workBy: "INVALID" });
  const source = q.get("source") ?? "";
  if (source && source !== "technician" && source !== "team") invalid({ source: "INVALID" });
  const now = new Date(), today = bangkokDate(now), w = window(period, today, q);
  // Trend: the 6 months ending in the period's last month (CR-091; this month for the presets that run to today).
  const [ty, tm] = w.to.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(ty, tm - 1 - (5 - i), 1)); return d.toISOString().slice(0, 7); });
  const since = start([w.prevFrom, `${months[0]}-01`].sort()[0]);
  const [tickets, buildings, floors, categories, admins, off] = await Promise.all([
    rows("repair.DashboardTickets", { since, building_id: optional("buildingId"), floor_id: optional("floorId"), category_id: optional("categoryId"), admin_owner: optional("adminId"), work_by: workBy, source }),
    rows("repair.ListActiveBuildings"), rows("repair.ListActiveFloors"), rows("repair.AdminListCategories"), rows("repair.ListAdmins"), holidays(),
  ]);
  const created = (t: Row) => bangkokDate(new Date(t.created_at));
  const inPeriod = tickets.filter((t) => { const d = created(t); return d >= w.from && d <= w.to; });
  const prev = tickets.filter((t) => { const d = created(t); return d >= w.prevFrom && d <= w.prevTo; });
  const open = inPeriod.filter((t) => t.status !== "closed"); // CR-096: reported in the period, still open
  const rescheduled = (list: Row[]) => list.filter((t) => Number(t.reschedule_count) > 0).length; // CR-096 เลื่อนแผน
  const working = open.filter((t) => t.status === "in_progress");

  // CR-079: a team job still open (team_working) is a team job too.
  const team = (t: Row) => t.closed_reason === "team_handled" || t.status === "team_working";
  // Start within 24 h
  let responseMet = 0, responseMeasured = 0, startHours = 0, started = 0;
  for (const t of inPeriod) {
    if (team(t)) continue;
    const due = responseDueAt(t.queued_at ?? t.created_at, off).getTime(); // CR-095
    if (t.assessed_at) {
      responseMeasured++; started++; startHours += (time(t.assessed_at) - time(t.queued_at ?? t.created_at)) / 3_600_000;
      if (time(t.assessed_at) <= due) responseMet++;
    } else if (t.status !== "closed" && now.getTime() > due) responseMeasured++;
  }
  // Finished by the expected date
  let resolutionMet = 0, resolutionMeasured = 0;
  for (const t of inPeriod) {
    if (!t.expected_done_on) continue;
    const done = t.status !== "in_progress" ? resolvedDay(t) : null;
    if (done) { resolutionMeasured++; if (done <= t.expected_done_on) resolutionMet++; }
    else if (t.status === "in_progress" && t.expected_done_on < today) resolutionMeasured++;
  }

  const closed = inPeriod.filter((t) => t.status === "closed");
  const overdue = working.filter((t) => t.expected_done_on && t.expected_done_on < today);
  const soon = working.filter((t) => t.expected_done_on && t.expected_done_on >= today && t.expected_done_on <= nextWorkingDay(today, off));
  const oldest = earliest(open, "created_at");

  const ages = [[0, 1, "0–1 วัน"], [2, 3, "2–3 วัน"], [4, 7, "4–7 วัน"], [8, 15, "8–15 วัน"], [16, Infinity, "มากกว่า 15 วัน"]] as const;
  const ageOf = (t: Row) => daysBetween(created(t), today);

  const awaiting = working.filter((t) => !t.work_by);
  const rated = closed.filter((t) => t.rating);
  const share = (n: number) => (inPeriod.length ? Math.round((n / inPeriod.length) * 1000) / 10 : 0);
  // Zones (building · floor), with the room reported most in each.
  const zoneMap = new Map<string, { building: string; floor: string; count: number; rooms: Map<string, number> }>();
  for (const t of inPeriod) {
    const k = `${t.building_id}|${t.floor_id}`, z = zoneMap.get(k) ?? { building: t.building_name, floor: t.floor_name, count: 0, rooms: new Map() };
    z.count++;
    if (t.room_name) z.rooms.set(t.room_name, (z.rooms.get(t.room_name) ?? 0) + 1);
    zoneMap.set(k, z);
  }
  const zones = [...zoneMap.values()].sort((a, b) => b.count - a.count).slice(0, 6).map((z) => {
    const room = [...z.rooms].sort((a, b) => b[1] - a[1])[0];
    return { building: z.building, floor: z.floor, count: z.count, share: share(z.count), topRoom: room ? { name: room[0], count: room[1] } : null };
  });
  // Categories, with their most frequent symptom; symptoms (category + symptom).
  const catMap = new Map<string, { name: string; icon: string | null; count: number }>(), symMap = new Map<string, { name: string; category: string; count: number }>();
  for (const t of inPeriod) {
    const cat = t.category_name ?? "อื่น ๆ", c = catMap.get(cat) ?? { name: cat, icon: t.category_icon ?? null, count: 0 };
    c.count++; catMap.set(cat, c);
    for (const sym of (t.symptom_list as string[] | null) ?? []) {
      const k = `${cat}|${sym}`, x = symMap.get(k) ?? { name: sym, category: cat, count: 0 };
      x.count++; symMap.set(k, x);
    }
  }
  const symptomsRanked = [...symMap.values()].sort((a, b) => b.count - a.count);
  const categoriesRanked = [...catMap.values()].sort((a, b) => b.count - a.count).slice(0, 6).map((c) => {
    const top = symptomsRanked.find((x) => x.category === c.name);
    return { ...c, share: share(c.count), topSymptom: top ? { name: top.name, count: top.count } : null };
  });
  const topCat = categoriesRanked[0];
  const places = new Map<string, number>();
  for (const t of open) { const k = `${t.building_name} ชั้น ${t.floor_name}`; places.set(k, (places.get(k) ?? 0) + 1); }
  const topPlace = [...places].sort((a, b) => b[1] - a[1])[0];

  const watchItem = (t: Row) => {
    const late = t.expected_done_on < today ? Math.max(1, workingDaysAfter(t.expected_done_on, today, off)) : daysBetween(t.expected_done_on, today);
    return {
      id: t.id, ticketNo: t.ticket_no, title: titleOf(t), category: t.category_id ? { name: t.category_name, icon: t.category_icon } : null,
      building: t.building_name, floor: t.floor_name, room: t.room_name, priority: t.priority, expectedDoneOn: t.expected_done_on,
      status: late >= 1 ? "overdue" : "soon", daysLate: late,
      responsible: t.work_by === "in_house" ? { name: t.technician_name ?? "ช่างของบริษัท", kind: "in_house" }
        : t.work_by === "contractor" ? { name: t.contractor_name ?? "ช่างภายนอก", kind: "outside" }
          : t.work_by === "cpo" ? { name: "จัดหาผ่าน CPO", kind: "outside" } : { name: "ยังไม่มีผู้ดำเนินการ", kind: "none" },
    };
  };
  const byPriority = (a: Row, b: Row) => RANK.indexOf(a.priority) - RANK.indexOf(b.priority);
  const watch = [
    ...[...overdue].sort((a, b) => (a.expected_done_on < b.expected_done_on ? -1 : a.expected_done_on > b.expected_done_on ? 1 : byPriority(a, b))),
    ...[...soon].sort((a, b) => (a.expected_done_on < b.expected_done_on ? -1 : a.expected_done_on > b.expected_done_on ? 1 : byPriority(a, b))),
  ].slice(0, 50).map(watchItem);

  return {
    generatedAt: now.toISOString(), today,
    period: { key: period, from: w.from, to: w.to, label: w.label, month: w.month },
    /** Can open settings อีเมลแจ้งเตือน (the SLA e-mail conditions). */
    canSeeEmailRules: can(u, "settings.repair_options.manage"),
    kpis: {
      reported: inPeriod.length, reportedPrev: prev.length, teamHandled: inPeriod.filter(team).length,
      response: { met: responseMet, measured: responseMeasured, averageHours: started ? Math.round((startHours / started) * 10) / 10 : null },
      open: open.length, oldestOpenDays: oldest ? Math.floor((now.getTime() - time(oldest)) / DAY) : null, overdueOpen: overdue.length,
      rescheduledOpen: rescheduled(open),
      closed: closed.length, autoClosed: closed.filter((t) => t.closed_reason === "auto_closed").length, rescheduledClosed: rescheduled(closed),
      resolution: { met: resolutionMet, measured: resolutionMeasured },
    },
    trend: months.map((m) => {
      const of = tickets.filter((t) => created(t).startsWith(m));
      return { month: m, reported: of.length, closed: of.filter((t) => t.status === "closed").length };
    }),
    steps: {
      awaitingAssessment: awaiting.length,
      awaitingDate: working.filter((t) => t.work_by && !t.expected_done_on).length, // CR-081 รอประเมินงาน
      inRepair: working.filter((t) => t.work_by && t.expected_done_on && !(Number(t.send_back_count) > 0)).length,
      reworking: working.filter((t) => t.work_by && t.expected_done_on && Number(t.send_back_count) > 0).length,
      teamWorking: open.filter((t) => t.status === "team_working").length, // CR-079 ทีมกำลังแก้ไข (owner 2026-12-11)
      awaitingRating: open.filter((t) => t.status === "resolved").length,
      oldestAwaitingAssessmentAt: earliest(awaiting, "created_at"),
      nextAutoCloseAt: earliest(open.filter((t) => t.status === "resolved"), "auto_close_at"),
    },
    aging: ages.map(([lo, hi, label]) => ({ label, count: open.filter((t) => { const a = ageOf(t); return a >= lo && a <= hi; }).length })),
    watch: { overdue: overdue.length, soon: soon.length, items: watch },
    rating: {
      average: rated.length ? Math.round((rated.reduce((n, t) => n + Number(t.rating), 0) / rated.length) * 10) / 10 : null,
      distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: rated.filter((t) => Number(t.rating) === stars).length })),
      rated: rated.length, closed: closed.length,
    },
    breakdown: {
      zones, categories: categoriesRanked,
      symptoms: symptomsRanked.slice(0, 8).map((x) => ({ ...x, share: share(x.count) })),
    },
    insights: {
      topCategory: topCat ? { name: topCat.name, count: topCat.count, share: topCat.share } : null,
      topPlace: topPlace ? { name: topPlace[0], count: topPlace[1] } : null,
      topZone: zones[0] ? { name: `${zones[0].building} ชั้น ${zones[0].floor}`, count: zones[0].count } : null,
      topSymptom: symptomsRanked[0] ? { name: symptomsRanked[0].name, category: symptomsRanked[0].category, count: symptomsRanked[0].count } : null,
    },
    filters: {
      buildings: buildings.map((b) => ({ id: b.id, name: b.name })),
      floors: floors.map((f) => ({ id: f.id, name: f.name, buildingId: f.building_id })),
      categories: categories.filter((c) => c.is_active).map((c) => ({ id: c.id, name: c.name })),
      admins: admins.map((a) => ({ id: a.id, name: a.name })), // CR-096
    },
  };
}
