import "server-only";
import { randomUUID } from "node:crypto";
import { rows, query, type DB, type Row } from "../platform/query";
import { config } from "../platform/config";
import { queueEmails, type OutgoingEmail } from "../platform/mailer";
import { emailRules } from "./email-rules";
import { ccFor } from "./email-cc";
import { renderSlaDigestEmail, type SlaDigestItem, type SlaDigestSection } from "./email-template";
import { holidays as loadHolidays } from "../platform/holidays";
import { isWorkingDay, nextWorkingDay, workingDaysAfter } from "@/lib/working-calendar";

// repair CR-076 (owner 2026-12-09, replaces the CR-074 SLA settings): SLA = the expected date (`expected_done_on`) the
// technician sets on each job. Finished (ซ่อมเสร็จ) on or before it = within SLA. No settings page.
//
// Every day at 09:00 (Asia/Bangkok) one e-mail per address, all its jobs in it (T = expected date):
//   T − 1  → the responsible technician
//   T      → the responsible technician, to hurry
//   T + 1, T + n (daily until ซ่อมเสร็จ) → the responsible technician + the Admin ผู้ดูแล + the category's SLA CC addresses
// Responsible technician = assignee / holder; none → the Admin ผู้ดูแล. Admin ผู้ดูแล = owner Admin (moved job) → the
// category's Admins → every Admin when the e-mail settings say so (CR-067). CC = settings อีเมลแจ้งเตือน → the category's
// "เกินกำหนด SLA" list (CR-084: its own list, not the ticket-mail CC of CR-072); a CC
// address gets its own daily mail with the overdue jobs of its categories (one mail per address, so it cannot ride on
// someone else's mail). Jobs not started yet have no expected date: the CR-072 24 h reminder covers them.
//
// CR-095 (owner 2026-12-23): working days only (Mon–Fri not in the holiday calendar, `lib/working-calendar.ts`). No mail
// on a non-working day; "T − 1" = the previous working day (so the bucket "tomorrow" = due on the next working day, or
// on a non-working day before it); "เกินกำหนด n วัน" = working days after T.

const DIGEST_KEY = "repair.sla_digest";
/** Local hour (Asia/Bangkok) the daily reminder goes out. */
export const DIGEST_HOUR = 9;
const PRIORITY_TEXT: Record<string, string> = { critical: "ฉุกเฉิน", high: "สูง", medium: "ปกติ", low: "ต่ำ" };

// ---------------------------------------------------------------- dates (Asia/Bangkok)

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" });
const hourOf = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hourCycle: "h23" });
/** "2026-12-08" in Bangkok. */
export const bangkokDate = (d: Date) => ymd.format(d);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const thaiDay = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" });
const dayText = (day: string) => thaiDay.format(new Date(`${day}T00:00:00+07:00`));

// ---------------------------------------------------------------- daily reminder

type Bucket = SlaDigestSection["key"];
const BUCKETS: { key: Bucket; label: string }[] = [
  { key: "overdue", label: "เกินกำหนด (เลยวันที่คาดว่าจะเสร็จ)" },
  { key: "today", label: "ครบกำหนดวันนี้ · เร่งดำเนินการ" },
  { key: "tomorrow", label: "ครบกำหนดวันทำการถัดไป" },
];

type Role = "responsible" | "escalation" | "cc";
type Box = { email: string; userId: string | null; name: string; roles: Set<Role>; items: Map<Bucket, SlaDigestItem[]>; ids: Set<string> };

const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

/**
 * Sends the day's SLA reminder once a day, at or after 09:00 Bangkok (maintenance, under its advisory lock). The day
 * sent is stored in app_settings `repair.sla_digest` in the same transaction as the queued mail, so it never goes twice.
 * `force` (non-production maintenance call only) sends now regardless of the hour and the day already sent.
 */
export async function runSlaDigest(db: DB, now = new Date(), force = false): Promise<number> {
  const today = bangkokDate(now);
  if (!force && Number(hourOf.format(now)) < DIGEST_HOUR) return 0;
  const off = await loadHolidays(db);
  if (!force && !isWorkingDay(today, off)) return 0; // CR-095: no SLA mail on a non-working day
  const last = (await rows("platform.LockAppSetting", { key: DIGEST_KEY }, db))[0];
  if (!force && (last?.value as Row | undefined)?.date === today) return 0;
  await query("platform.SaveAppSetting", { key: DIGEST_KEY, value: JSON.stringify({ date: today }), actor_id: null }, db);
  const tickets = await rows("repair.SlaDigestTickets", { until: nextWorkingDay(today, off) }, db);
  if (!tickets.length) return 0;
  const rules = await emailRules(db);
  const boxes = new Map<string, Box>();
  const boxFor = (email: string, userId: string | null, name: string) => {
    const key = email.trim().toLowerCase();
    let b = boxes.get(key);
    if (!b) boxes.set(key, (b = { email: email.trim(), userId, name, roles: new Set(), items: new Map(), ids: new Set() }));
    if (!b.userId && userId) { b.userId = userId; b.name = name; }
    return b;
  };
  const put = (b: Box, role: Role, bucket: Bucket, item: SlaDigestItem) => {
    b.roles.add(role);
    if (b.ids.has(item.id)) return;
    b.ids.add(item.id);
    b.items.set(bucket, [...(b.items.get(bucket) ?? []), item]);
  };
  const ccOf = new Map<string, string[]>();
  const base = config().publicUrl;
  for (const t of tickets) {
    const due = t.expected_done_on as string, late = due < today ? Math.max(1, workingDaysAfter(due, today, off)) : daysBetween(due, today);
    const bucket: Bucket = late >= 1 ? "overdue" : late === 0 ? "today" : "tomorrow";
    const repairer = t.work_by === "in_house" ? t.technician_name : t.work_by === "contractor" ? join("ช่างภายนอก", t.contractor_name) : t.work_by === "cpo" ? "จัดหาผ่าน CPO" : "";
    const item: SlaDigestItem = {
      id: t.id, no: t.ticket_no, title: [t.symptoms, t.symptom_other].filter(Boolean).join(" · ") || "—",
      category: t.category_name ? join(t.category_name, t.category_other) : join("อื่น ๆ", t.category_other),
      place: join(t.building_name, `ชั้น ${t.floor_name}`, t.room_name, t.location_detail),
      priority: PRIORITY_TEXT[t.priority] ?? t.priority, due: dayText(due),
      status: late >= 1 ? `เกินกำหนด ${late} วันทำการ` : late === 0 ? "ครบกำหนดวันนี้" : late === -1 ? "ครบกำหนดพรุ่งนี้" : `ครบกำหนด ${dayText(due)}`,
      repairer: repairer || "—", link: `${base}/repair/tickets/${t.id}`,
    };
    const people = await rows("repair.ListTicketEmailRecipients", { ticket_id: t.id, all_admins_fallback: rules.noOwnerFallback === "all_admins" }, db);
    const techs = people.filter((p) => p.role === "technician"), admins = people.filter((p) => p.role === "admin");
    // T − 1 / T / T + n: the responsible technician (none → the Admin ผู้ดูแล).
    for (const p of techs.length ? techs : admins) put(boxFor(p.email, p.id, p.name), "responsible", bucket, item);
    if (bucket !== "overdue") continue;
    // T + 1 onwards: the Admin ผู้ดูแล and the category's SLA CC addresses as well.
    for (const p of admins) put(boxFor(p.email, p.id, p.name), "escalation", bucket, item);
    if (t.category_id) {
      if (!ccOf.has(t.category_id)) ccOf.set(t.category_id, await ccFor(db, t.category_id, "sla")); // CR-084: the SLA CC list
      for (const e of ccOf.get(t.category_id)!) put(boxFor(e, null, ""), "cc", bucket, item);
    }
  }
  const dateLabel = dayText(today);
  const messages: OutgoingEmail[] = [...boxes.values()].filter((b) => b.ids.size).map((b) => {
    const sections: SlaDigestSection[] = BUCKETS.filter((k) => b.items.get(k.key)?.length).map((k) => ({ key: k.key, label: k.label, items: b.items.get(k.key)! }));
    const roles = { responsible: b.roles.has("responsible"), escalation: b.roles.has("escalation"), cc: b.roles.has("cc") };
    const m = renderSlaDigestEmail({ dateLabel, recipientName: b.name, sections, link: `${base}/`, ...roles });
    return { toUserId: b.userId, toEmail: b.email, recipientRole: roles.responsible ? "responsible" : roles.escalation ? "escalation" : "cc", subject: m.subject, html: m.html, text: m.text };
  });
  await queueEmails(db, { type: "repair.sla_digest", id: randomUUID(), topic: `sla_digest:${today}` }, messages, now);
  return messages.length;
}
