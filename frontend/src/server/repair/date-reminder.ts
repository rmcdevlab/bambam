import "server-only";
import { randomUUID } from "node:crypto";
import { rows, query, type DB, type Row } from "../platform/query";
import { config } from "../platform/config";
import { queueEmails, type OutgoingEmail } from "../platform/mailer";
import { receives } from "@/lib/repair-email-rules";
import { emailRules } from "./email-rules";
import { renderDateReminderEmail, type DateReminderItem } from "./email-template";
import { bangkokDate, daysBetween, DIGEST_HOUR } from "./sla";
import { holidays } from "../platform/holidays";
import { isWorkingDay } from "@/lib/working-calendar";

// repair CR-093 (owner 2026-12-18): a job started (เริ่มดำเนินการ) without an expected date sits in step awaiting_date
// "รอประเมินงาน" (CR-081). Every Monday and Thursday at 09:00 (Asia/Bangkok), while any such job exists:
//   * one e-mail per responsible technician (assignee / holder) with all of their such jobs, and the Admin ผู้ดูแล of
//     those jobs in CC (owner Admin → the category's Admins → every Admin when the e-mail settings say so, CR-065/067);
//   * a job without a technician in the system (ช่างภายนอก / CPO) → to its Admin ผู้ดูแล.
// Settings อีเมลแจ้งเตือน row `date_reminder`: ผู้รับผิดชอบงาน off → the jobs go to their Admin ผู้ดูแล instead;
// Admin ผู้ดูแล off → no CC (and nothing for jobs without a technician). CR-095 (owner 2026-12-23, supersedes "a holiday
// still sends"): nothing on a holiday in the calendar — a holiday Monday waits for Thursday.

const KEY = "repair.date_reminder";
/** Bangkok weekdays the reminder goes out (Intl short names). */
export const DATE_REMINDER_DAYS = ["Mon", "Thu"];
const weekdayOf = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Bangkok", weekday: "short" });
const hourOf = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", hourCycle: "h23" });
const thaiDay = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" });
const PRIORITY_TEXT: Record<string, string> = { critical: "ฉุกเฉิน", high: "สูง", medium: "ปกติ", low: "ต่ำ" };
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

type Person = { id: string | null; email: string; name: string };
type Box = { to: Person; responsible: boolean; items: DateReminderItem[]; ids: Set<string>; cc: Map<string, string> };

/** Whether the reminder is due now: Monday / Thursday in Bangkok, at or after 09:00. */
export function dateReminderDue(now: Date) {
  return DATE_REMINDER_DAYS.includes(weekdayOf.format(now)) && Number(hourOf.format(now)) >= DIGEST_HOUR;
}

/**
 * Sends the รอประเมินงาน reminder once on each Monday / Thursday, at or after 09:00 Bangkok (maintenance, under its
 * advisory lock). The day sent is stored in app_settings `repair.date_reminder` in the same transaction as the queued
 * mail, so it never goes twice. `force` (non-production maintenance call only): send now, whatever the day and hour.
 * Returns the number of e-mails queued.
 */
export async function runDateReminder(db: DB, now = new Date(), force = false): Promise<number> {
  const today = bangkokDate(now);
  if (!force && !dateReminderDue(now)) return 0;
  if (!force && !isWorkingDay(today, await holidays(db))) return 0; // CR-095
  const last = (await rows("platform.LockAppSetting", { key: KEY }, db))[0];
  if (!force && (last?.value as Row | undefined)?.date === today) return 0;
  await query("platform.SaveAppSetting", { key: KEY, value: JSON.stringify({ date: today }), actor_id: null }, db);
  const tickets = await rows("repair.DateReminderTickets", {}, db);
  if (!tickets.length) return 0;
  const rules = await emailRules(db);
  const toTechnician = receives(rules, "date_reminder", "technician"), toAdmin = receives(rules, "date_reminder", "admin");
  const base = config().publicUrl;
  const boxes = new Map<string, Box>();
  const boxFor = (p: Person, responsible: boolean) => {
    const key = p.email.trim().toLowerCase();
    let b = boxes.get(key);
    if (!b) boxes.set(key, (b = { to: { ...p, email: p.email.trim() }, responsible, items: [], ids: new Set(), cc: new Map() }));
    b.responsible ||= responsible;
    return b;
  };
  for (const t of tickets) {
    const started = t.assessed_at ? bangkokDate(new Date(t.assessed_at)) : bangkokDate(new Date(t.created_at));
    const days = Math.max(0, daysBetween(started, today));
    const repairer = t.work_by === "in_house" ? join("ช่างของบริษัท", t.technician_name ? `(${t.technician_name})` : "")
      : t.work_by === "contractor" ? join("ช่างภายนอก", t.contractor_name) : t.work_by === "cpo" ? "จัดหาผ่าน CPO" : "—";
    const item: DateReminderItem = {
      id: t.id, no: t.ticket_no, title: [t.symptoms, t.symptom_other].filter(Boolean).join(" · ") || "—",
      category: t.category_name ? join(t.category_name, t.category_other) : join("อื่น ๆ", t.category_other),
      place: join(t.building_name, `ชั้น ${t.floor_name}`, t.room_name, t.location_detail),
      priority: PRIORITY_TEXT[t.priority] ?? t.priority, startedOn: thaiDay.format(new Date(`${started}T00:00:00+07:00`)),
      status: days ? `รอประเมินงาน ${days} วัน` : "รอประเมินงาน · วันนี้", repairer, link: `${base}/repair/tickets/${t.id}`,
    };
    const people = await rows("repair.ListTicketEmailRecipients", { ticket_id: t.id, all_admins_fallback: rules.noOwnerFallback === "all_admins" }, db);
    const person = (p: Row): Person => ({ id: p.id, email: String(p.email), name: p.name });
    const techs = toTechnician ? people.filter((p) => p.role === "technician").map(person) : [];
    const admins = toAdmin ? people.filter((p) => p.role === "admin").map(person) : [];
    // To: the responsible technician; none (or that column off) → the Admin ผู้ดูแล. CC: the Admin ผู้ดูแล.
    const targets = techs.length ? techs.map((p) => boxFor(p, true)) : admins.map((p) => boxFor(p, false));
    for (const b of targets) {
      if (b.ids.has(item.id)) continue;
      b.ids.add(item.id); b.items.push(item);
      if (techs.length) for (const a of admins) b.cc.set(a.email.trim().toLowerCase(), a.email.trim());
    }
  }
  const dateLabel = thaiDay.format(now);
  const messages: OutgoingEmail[] = [...boxes.values()].filter((b) => b.items.length).map((b) => {
    const m = renderDateReminderEmail({ dateLabel, recipientName: b.to.name, items: b.items, link: `${base}/`, responsible: b.responsible });
    const cc = [...b.cc].filter(([k]) => k !== b.to.email.toLowerCase()).map(([, e]) => e);
    return { toUserId: b.to.id, toEmail: b.to.email, recipientRole: b.responsible ? "technician" : "admin", subject: m.subject, html: m.html, text: m.text, ...(cc.length ? { cc } : {}) };
  });
  await queueEmails(db, { type: "repair.date_reminder", id: randomUUID(), topic: `date_reminder:${today}` }, messages, now);
  return messages.length;
}
