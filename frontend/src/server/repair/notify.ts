import "server-only";
import { config } from "../platform/config";
import { queueEmails, type OutgoingEmail } from "../platform/mailer";
import { one, rows, type DB, type Row } from "../platform/query";
import { step as stepOf } from "./repository";
import { renderTicketEmail, type EmailEvent, type EmailRole, type TicketEmailView, type TicketStep } from "./email-template";
import { receives, type EmailRelationship } from "@/lib/repair-email-rules";
import { emailRules } from "./email-rules";
import { ccFor, type CcList } from "./email-cc";

// CR-063: one e-mail per person for every action that adds to a ticket's timeline (incl. the report itself).
// Recipients: reporter, followers, the responsible technician(s) and the Admins (CR-065: the owner Admin → the
// category's Admins → every Admin, in `ListTicketEmailRecipients`). Transfer actions (CR-065, BR-F32-6) mail only the
// Admin on the other side: request / cancel → the receiver, accept / decline → the sender, taken (CR-084) → the Admin
// ผู้ดูแล it was taken from. The person who acted gets nothing,
// except the reporter, who gets a receipt of their own report. Staff (technician / Admin) see the same staff-only facts
// as on S07 (priority, contractor and technician names); reporters and followers do not. No cost, no photos.
// The look and the copy live in `email-template.ts` (pure, previewable with `npm run email:preview`).
// CR-067: each person gets only the events their relationship is set to receive in settings (`lib/repair-email-rules.ts`,
// stored by `email-rules.ts`); nothing left → no mail. The CR-065 "every Admin" fallback can be switched to "nobody".
// CR-072: the category's CC addresses (`email-cc.ts`) ride on ONE message of each action — the first Admin's, else the
// first one sent — so they get one copy, not one per recipient; addresses already mailed in this action are left out.
// Transfer mails carry no CC. CR-079 (owner 2026-12-09): a team job (open = team_working, or closed by the team) mails
// nobody responsible — no technician, no Admin ผู้ดูแล, no category CC; the reporter's receipt and followers stay. Once
// handed over (F05) it is a normal job again and mails as usual. The 24 h "not started" reminder (`notifyAssessReminder`, maintenance) mails the Admin ผู้ดูแล
// (CR-095: and the assigned technician, CC the category's SLA list — it is the SLA ขั้นรับเคส breach).

type Role = EmailRole;
type Recipient = { id: string; email: string; name: string; role: Role };

const WORK_BY: Record<string, string> = { in_house: "ช่างของบริษัท", contractor: "ช่างภายนอก", cpo: "จัดหาผ่าน CPO" };
const PRIORITY: Record<string, string> = { critical: "ฉุกเฉิน", high: "สูง", medium: "ปกติ", low: "ต่ำ" };
const RATING = ["", "ต้องปรับปรุง", "พอใช้", "ดี", "ดีมาก", "ยอดเยี่ยม"];

const thaiDay = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" });
const thaiTime = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const day = (ymd: string) => thaiDay.format(new Date(`${ymd}T00:00:00+07:00`));
const dateTime = (at: string | Date) => `${thaiDay.format(new Date(at))} ${thaiTime.format(new Date(at))} น.`;
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

type Snapshot = { workBy?: string; contractor?: { name?: string }; assignee?: { name?: string } };
function repairer(s: Snapshot | undefined, staff: boolean) {
  if (!s?.workBy) return "";
  const name = staff ? (s.contractor?.name ?? s.assignee?.name) : undefined;
  return name ? `${WORK_BY[s.workBy] ?? s.workBy} (${name})` : WORK_BY[s.workBy] ?? s.workBy;
}

type Line = { type: string; title: string; detail: string; by: string; at: string; skip?: boolean };

/** One timeline event as a title + detail, in the S07 wording (ticket-story.ts). */
function describe(e: Row, history: Row[], t: Row, staff: boolean): Line {
  const d = e.data ?? {}, actor = e.actor_name ?? "";
  const base = { type: e.type as string, by: actor, at: dateTime(e.created_at) };
  switch (e.type) {
    case "created": return { ...base, title: "แจ้งงาน", detail: t.details ?? "" };
    case "subscribed": return { ...base, title: "มีผู้ติดตามเพิ่ม", detail: join(`${actor} แจ้งเรื่องเดียวกันและติดตามงานนี้`, e.note) };
    case "assessed": return { ...base, title: "เริ่มดำเนินการ", detail: join(d.expectedDoneOn ? `คาดว่าจะเสร็จ ${day(d.expectedDoneOn)}`
      : `ยังไม่สามารถระบุวันที่เสร็จได้${d.undatedReason ? ` · เหตุผล: ${d.undatedReason}` : ""}`, WORK_BY[d.workBy]) }; // CR-072
    case "assessment_changed": {
      const earlier = history.filter((h) => h.created_at < e.created_at && (h.type === "assessed" || h.type === "assessment_changed")).at(-1);
      const from = earlier?.data?.expectedDoneOn as string | undefined, to = d.expectedDoneOn as string | undefined;
      if (!from && to && !Number(t.send_back_count)) return { ...base, title: "ระบุวันที่คาดว่าจะเสร็จ", detail: `คาดว่าจะเสร็จ ${day(to)}` }; // CR-072
      if (from && to && from !== to) return { ...base, title: "เลื่อนวันเสร็จ", detail: join(`จาก ${day(from)} เป็น ${day(to)}`, d.reason && `เหตุผล: ${d.reason}`) };
      // Same date: the repairer change (its own event) or a re-accept after a send back says what happened.
      if (d.repairerChanged) return { ...base, title: "", detail: "", skip: true };
      return { ...base, title: Number(t.send_back_count) > 0 ? "ช่างรับแก้ไข" : "ยืนยันกำหนดการ", detail: join(to && `คาดว่าจะเสร็จ ${day(to)}`, d.reason) };
    }
    case "repairer_changed":
      return { ...base, title: "เปลี่ยนผู้ซ่อม", detail: join(`จาก ${repairer(d.fromRepairer, staff) || "—"} เป็น ${repairer(d.toRepairer, staff) || "—"}`, e.note && `เหตุผล: ${e.note}`) };
    case "progress_updated": return { ...base, title: "อัปเดตความคืบหน้า", detail: e.note ?? "" };
    case "resolved": return { ...base, title: "ช่างบันทึกผลซ่อม", detail: e.note ?? "" };
    case "sent_back": return { ...base, title: "ผู้แจ้งส่งกลับให้แก้", detail: e.note ?? "" };
    case "confirmed": return { ...base, title: "ประเมินความพึงพอใจและปิดงาน", detail: join(d.rating && `${d.rating}/5 · ${RATING[d.rating]}`, t.rating_comment) };
    case "auto_closed": return { ...base, by: "ระบบ", title: "ระบบปิดงานอัตโนมัติ", detail: "ผู้แจ้งไม่ได้ประเมินความพึงพอใจภายในเวลาที่กำหนด" };
    case "team_handled": return { ...base, title: "ทีมดำเนินการเอง", detail: e.note ?? "" };
    case "handed_over": return { ...base, title: "ส่งต่อให้ช่าง", detail: e.note ?? "" };
    case "admin_closed": return { ...base, title: "Admin ปิดงาน", detail: e.note ?? "" };
    // CR-065 (F32)
    case "transfer_requested": return { ...base, title: "โยกงาน", detail: join(`จาก ${d.from?.name ?? actor} ให้ ${d.to?.name ?? ""}`, e.note && `เหตุผล: ${e.note}`) };
    case "transfer_accepted": return { ...base, title: "รับงาน", detail: `${d.to?.name ?? actor} เป็น Admin ผู้ดูแลงาน` };
    case "transfer_declined": return { ...base, title: "ไม่รับงาน", detail: e.note ? `เหตุผล: ${e.note}` : "" };
    case "transfer_cancelled": return { ...base, title: "ยกเลิกการโยกงาน", detail: d.to?.name ? `ที่โยกให้ ${d.to.name}` : "" };
    case "transfer_taken": return { ...base, title: "รับงานมาดูแลเอง", detail: join(`${d.to?.name ?? actor} เป็น Admin ผู้ดูแลงานแทน`, e.note && `หมายเหตุ: ${e.note}`) }; // CR-084
    default: return { ...base, title: "อัปเดตงาน", detail: e.note ?? "" };
  }
}

/** What the template gets: only the facts this person may see (staff-only values null otherwise). */
function view(r: Recipient, t: Row, symptoms: string[], lines: Line[], types: string[], link: string): TicketEmailView {
  const staff = r.role === "technician" || r.role === "admin" || r.role === "transfer";
  const step = stepOf(t) as TicketStep;
  return {
    role: r.role, staff, recipientName: r.name, types, link,
    events: lines.filter((l) => !l.skip).map((l): EmailEvent => ({ type: l.type, title: l.title, detail: l.detail, by: l.by, at: l.at })),
    ticket: {
      no: t.ticket_no, title: symptoms.join(" · "),
      category: t.category_name ? join(t.category_name, t.category_other) : join("อื่น ๆ", t.category_other),
      place: join(t.building_name, `ชั้น ${t.floor_name}`, t.room_name, t.location_detail),
      step, expectedDoneOn: t.status !== "in_progress" ? null : t.expected_done_on ? day(t.expected_done_on) : t.work_by ? "ยังไม่ระบุวัน" : null, // CR-072
      reporter: join(t.reporter_name, t.reporter_department),
      repairer: t.work_by ? repairer({ workBy: t.work_by, contractor: t.contractor_id ? { name: t.contractor_name } : undefined,
        assignee: t.assignee_id ? { name: t.assignee_name } : undefined }, staff) : "",
      priority: staff ? PRIORITY[t.priority] ?? t.priority : null,
    },
  };
}

async function transferRecipients(db: DB, events: Row[]): Promise<Row[]> {
  const ids = events.flatMap((e) => {
    const d = e.data ?? {};
    // CR-084: taken → the Admin ผู้ดูแล it was taken from (owner, else the category's Admins).
    if (e.type === "transfer_taken") return ((d.from ?? []) as Row[]).map((p) => p.id);
    return [e.type === "transfer_accepted" || e.type === "transfer_declined" ? d.from?.id : d.auto ? null : d.to?.id];
  }).filter(Boolean) as string[];
  if (!ids.length) return [];
  return (await rows("repair.PeopleEmails", { ids }, db)).filter((p) => p.email && String(p.email).trim()).map((p): Row => ({ ...p, role: "transfer" }));
}

/**
 * Queues the e-mails for the events this action added (`eventIds`, already inserted in `db`'s transaction).
 * `actorId` = who acted (null for the system, e.g. auto-close).
 */
export async function notifyTicket(db: DB, ticketId: string, actorId: string | null, eventIds: string[]) {
  if (!eventIds.length) return;
  // Whatever goes wrong while building the mail (a read, a render bug) must never undo the action being reported.
  await db.query("SAVEPOINT ticket_email");
  try {
    await build(db, ticketId, actorId, eventIds);
    await db.query("RELEASE SAVEPOINT ticket_email");
  } catch {
    await db.query("ROLLBACK TO SAVEPOINT ticket_email");
    console.error(JSON.stringify({ event: "email_build_failed", ref: "repair.ticket" }));
  }
}

async function build(db: DB, ticketId: string, actorId: string | null, eventIds: string[]) {
  const t = await one("repair.GetTicket", { id: ticketId, viewer_id: actorId ?? "00000000-0000-0000-0000-000000000000" }, db);
  const [symptomRows, history] = await Promise.all([
    rows("repair.ListSymptomsForTickets", { ticket_ids: [ticketId] }, db),
    rows("repair.ListTicketEvents", { ticket_id: ticketId }, db),
  ]);
  const chronological = [...history].reverse();
  const mine = chronological.filter((e) => eventIds.includes(e.id));
  if (!mine.length) return;
  const types = mine.map((e) => e.type as string);
  // CR-065: a transfer action goes to the one Admin on the other side only.
  const transfer = types.every((x) => x.startsWith("transfer_"));
  const rules = await emailRules(db);
  const team = t.status === "team_working" || (t.status === "closed" && t.closed_reason === "team_handled");
  const people = transfer ? await transferRecipients(db, mine)
    : (await rows("repair.ListTicketEmailRecipients", { ticket_id: ticketId, all_admins_fallback: rules.noOwnerFallback === "all_admins" }, db))
      .filter((p) => !team || p.role === "reporter" || p.role === "subscriber");
  const symptoms = [...symptomRows.map((s) => s.name as string), ...(t.symptom_other ? [t.symptom_other as string] : [])];

  // First role per person wins (reporter → subscriber → technician → admin); one mail per address.
  const seen = new Set<string>(), emails = new Set<string>(), recipients: Recipient[] = [];
  for (const p of people) {
    const email = String(p.email).trim(), key = email.toLowerCase();
    if (seen.has(p.id) || emails.has(key)) continue;
    seen.add(p.id); emails.add(key);
    const receipt = p.role === "reporter" && types.includes("created");
    if (p.id === actorId && !receipt) continue;
    recipients.push({ id: p.id, email, name: p.name, role: p.role });
  }
  if (!recipients.length) return;

  // Owner 2026-12-01: always the production app (APP_PUBLIC_URL, default https://rmc.cipcloud.net/bambam), never localhost.
  const link = `${config().publicUrl}/repair/tickets/${ticketId}`;
  const messages: OutgoingEmail[] = recipients.flatMap((r) => {
    const relationship: EmailRelationship = r.role === "transfer" ? "admin" : r.role;
    const theirs = mine.filter((e) => receives(rules, e.type, relationship));
    if (!theirs.length) return [];
    const staff = r.role === "technician" || r.role === "admin" || r.role === "transfer";
    const lines = theirs.map((e) => describe(e, chronological, t, staff));
    // Skipped lines (e.g. a same-date assessment change beside a repairer change) leave nothing to say → no mail.
    if (lines.every((l) => l.skip)) return [];
    const m = renderTicketEmail(view(r, t, symptoms, lines, theirs.map((e) => e.type as string), link));
    return [{ toUserId: r.id, toEmail: r.email, recipientRole: r.role, subject: m.subject, html: m.html, text: m.text }];
  });
  if (!transfer && !team) await withCc(db, t.category_id, messages);
  await queueEmails(db, { type: "repair.ticket", id: ticketId, topic: types.join(",") }, messages);
}

/** CR-072: puts the category's CC addresses on one message (the first Admin's, else the first), minus anyone already mailed. */
async function withCc(db: DB, categoryId: string, messages: OutgoingEmail[], list: CcList = "ticket") {
  if (!messages.length) return;
  const mailed = new Set(messages.map((m) => m.toEmail.toLowerCase()));
  const cc = (await ccFor(db, categoryId, list)).filter((e) => !mailed.has(e.toLowerCase()));
  if (!cc.length) return;
  (messages.find((m) => m.recipientRole === "admin") ?? messages[0]).cc = cc;
}

/**
 * CR-072 (2): a reminder for a ticket nobody started 24 h after it reached the queue, repeated every 24 h until someone
 * starts it (CR-077). CR-095 (owner 2026-12-23): that is the SLA ขั้นรับเคส breach (24 working hours, `jobs.ts`) — to the
 * Admin ผู้ดูแล (owner Admin → category Admins → every Admin, as for every ticket mail) and the assigned technician, as
 * the settings row `assess_reminder` allows, with the category's "เกินกำหนด SLA" CC list on one message (as T + 1).
 * Runs in the maintenance transaction; like `notifyTicket`, a failure here never undoes the run.
 */
export async function notifyAssessReminder(db: DB, ticketId: string, now = new Date(), dueAt?: Date) {
  await db.query("SAVEPOINT assess_reminder_email");
  try {
    const rules = await emailRules(db);
    const roles = (["admin", "technician"] as const).filter((r) => receives(rules, "assess_reminder", r));
    if (!roles.length) { await db.query("RELEASE SAVEPOINT assess_reminder_email"); return; }
    const t = await one("repair.GetTicket", { id: ticketId, viewer_id: "00000000-0000-0000-0000-000000000000" }, db);
    const [symptomRows, people] = await Promise.all([
      rows("repair.ListSymptomsForTickets", { ticket_ids: [ticketId] }, db),
      rows("repair.ListTicketEmailRecipients", { ticket_id: ticketId, all_admins_fallback: rules.noOwnerFallback === "all_admins" }, db),
    ]);
    const symptoms = [...symptomRows.map((r) => r.name as string), ...(t.symptom_other ? [t.symptom_other as string] : [])];
    const link = `${config().publicUrl}/repair/tickets/${ticketId}`;
    const line: Line = { type: "assess_reminder", title: "ไม่ผ่าน SLA ขั้นรับเคส · ยังไม่มีผู้รับเคสภายใน 24 ชม. ทำการ", by: "ระบบ", at: dateTime(now),
      detail: join(`แจ้งเมื่อ ${dateTime(t.created_at)}`, dueAt && `ครบกำหนดรับเคส ${dateTime(dueAt)}`, "ยังไม่มีผู้กำหนดวันที่คาดว่าจะเสร็จและผู้ดำเนินการซ่อม") };
    const emails = new Set<string>();
    const messages: OutgoingEmail[] = people.filter((p) => (roles as readonly string[]).includes(p.role)).flatMap((p) => {
      const email = String(p.email).trim();
      if (emails.has(email.toLowerCase())) return [];
      emails.add(email.toLowerCase());
      const role = p.role as "admin" | "technician";
      const m = renderTicketEmail(view({ id: p.id, email, name: p.name, role }, t, symptoms, [line], ["assess_reminder"], link));
      return [{ toUserId: p.id, toEmail: email, recipientRole: role, subject: m.subject, html: m.html, text: m.text }];
    });
    await withCc(db, t.category_id, messages, "sla"); // CR-095: the SLA CC list, as T + 1
    await queueEmails(db, { type: "repair.ticket", id: ticketId, topic: "assess_reminder" }, messages, now);
    await db.query("RELEASE SAVEPOINT assess_reminder_email");
  } catch {
    await db.query("ROLLBACK TO SAVEPOINT assess_reminder_email");
    console.error(JSON.stringify({ event: "email_build_failed", ref: "repair.assess_reminder" }));
  }
}
