// repair CR-067: which ticket e-mails go to whom — the catalog behind the settings matrix (ตั้งค่างานซ่อม →
// อีเมลแจ้งเตือน). Pure data, used by the server (`server/repair/notify.ts`, `server/repair/email-rules.ts`) and by the
// settings screen; the API only carries the on/off state of the `option` cells.
//
// Columns are the person's relationship to the ticket (not their system role). Cells:
//   option — the company decides (default on = the CR-063 behaviour)
//   locked — always sent: the person has to act, otherwise the job waits or auto-closes without a rating
//   na     — never sent (privacy: transfers are Admin-only; nobody of that relationship exists for the action)
// Fixed regardless of the table: the actor gets nothing (except the reporter's receipt), one mail per person per
// action, who counts as "Admin ผู้ดูแล" (CR-065), staff-only facts. Owner 2026-12-07: no personal opt-out.

export const EMAIL_RELATIONSHIPS = ["reporter", "subscriber", "technician", "admin"] as const;
export type EmailRelationship = (typeof EMAIL_RELATIONSHIPS)[number];

export const EMAIL_GROUPS = [
  "created", "assess_reminder", "date_reminder", "subscribed", "schedule", "repairer", "progress", "resolved", "sent_back", "closed", "transfer", "category_admin",
] as const;
export type EmailGroup = (typeof EMAIL_GROUPS)[number];

export type EmailCell = { kind: "option" } | { kind: "locked"; reason: string } | { kind: "na"; reason: string };

export const RELATIONSHIP_TEXT: Record<EmailRelationship, { label: string; hint: string }> = {
  reporter: { label: "ผู้แจ้ง", hint: "คนที่แจ้งงานนี้" },
  subscriber: { label: "ผู้ติดตาม", hint: "คนที่แจ้งเรื่องเดียวกันและกดติดตามงาน" },
  technician: { label: "ผู้รับผิดชอบงาน", hint: "ช่างที่รับผิดชอบหรือถืองานอยู่" },
  admin: { label: "Admin ผู้ดูแล", hint: "Admin ที่รับงานโยก → Admin ผู้ดูแลหมวด → Admin ทุกคน (ตามการตั้งค่าด้านล่าง)" },
};

const OPTION: EmailCell = { kind: "option" };
const ADMIN_ONLY = "เรื่องนี้เห็นได้เฉพาะ Admin";

export const EMAIL_GROUP_SPEC: Record<EmailGroup, { label: string; hint: string; events: string[]; cells: Record<EmailRelationship, EmailCell> }> = {
  created: {
    label: "แจ้งงานใหม่ / ส่งต่อให้ช่าง", hint: "มีคนแจ้งงาน หรือทีมส่งงานที่แก้เองต่อให้ช่าง", events: ["created", "handed_over"],
    cells: { reporter: OPTION, subscriber: OPTION, technician: OPTION, admin: { kind: "locked", reason: "Admin ต้องรับเคสและมอบหมายงาน" } },
  },
  // CR-072 (2): nobody pressed เริ่มดำเนินการ within 24 h of the report (or of a hand-over) — a reminder to the Admin ผู้ดูแล, CR-077: every day until someone starts it.
  // CR-095: = SLA ขั้นรับเคส not met (24 working hours); the assigned technician too, CC the category's SLA list.
  assess_reminder: {
    label: "เตือน · ไม่ผ่าน SLA ขั้นรับเคส (เกิน 24 ชม. ทำการ)", hint: "ยังไม่มีใครกดเริ่มดำเนินการภายใน 24 ชม. ทำการหลังแจ้ง (ไม่นับเสาร์–อาทิตย์และวันหยุด) · ส่งทุก 24 ชม. ทำการจนกว่าจะกดเริ่มดำเนินการ · CC เกินกำหนด SLA ของหมวดงาน",
    events: ["assess_reminder"],
    cells: {
      reporter: { kind: "na", reason: "เตือนเฉพาะผู้รับผิดชอบงานและ Admin ผู้ดูแล" }, subscriber: { kind: "na", reason: "เตือนเฉพาะผู้รับผิดชอบงานและ Admin ผู้ดูแล" },
      technician: OPTION, admin: OPTION,
    },
  },
  // CR-093 (owner 2026-12-18): started but no expected date yet (รอประเมินงาน) — every Monday and Thursday 09:00 one mail
  // per responsible technician with all such jobs, the jobs' Admin ผู้ดูแล in CC (no technician → to the Admin ผู้ดูแล).
  date_reminder: {
    label: "เตือน · รอประเมินงาน (ยังไม่ระบุวันที่คาดว่าจะเสร็จ)", hint: "เริ่มดำเนินการแล้วแต่ยังไม่กำหนดวันเสร็จ · ส่งทุกวันจันทร์และพฤหัสบดี 09.00 น.",
    events: ["date_reminder"],
    cells: {
      reporter: { kind: "na", reason: "เตือนเฉพาะผู้รับผิดชอบงานและ Admin ผู้ดูแล" }, subscriber: { kind: "na", reason: "เตือนเฉพาะผู้รับผิดชอบงานและ Admin ผู้ดูแล" },
      technician: OPTION, admin: OPTION,
    },
  },
  subscribed: {
    label: "มีผู้ติดตามเพิ่ม", hint: "มีคนแจ้งเรื่องเดียวกันและติดตามงานนี้", events: ["subscribed"],
    cells: { reporter: OPTION, subscriber: OPTION, technician: OPTION, admin: OPTION },
  },
  schedule: {
    label: "เริ่มดำเนินการ / กำหนดวันเสร็จ", hint: "ช่างเริ่มงาน ยืนยัน หรือเลื่อนวันเสร็จ", events: ["assessed", "assessment_changed"],
    cells: { reporter: OPTION, subscriber: OPTION, technician: OPTION, admin: OPTION },
  },
  repairer: {
    label: "เปลี่ยนผู้ซ่อม", hint: "เปลี่ยนเป็นช่างของบริษัท ช่างภายนอก หรือจัดหาผ่าน CPO", events: ["repairer_changed"],
    cells: { reporter: OPTION, subscriber: OPTION, technician: { kind: "locked", reason: "ผู้ซ่อมคนใหม่ต้องรู้ว่าได้รับงาน" }, admin: OPTION },
  },
  progress: {
    label: "อัปเดตความคืบหน้า", hint: "ข้อความระหว่างซ่อมจากช่างหรือ Admin", events: ["progress_updated"],
    cells: { reporter: OPTION, subscriber: OPTION, technician: OPTION, admin: OPTION },
  },
  resolved: {
    label: "ซ่อมเสร็จ รอประเมิน", hint: "ช่างบันทึกผลซ่อมแล้ว", events: ["resolved"],
    cells: { reporter: { kind: "locked", reason: "ผู้แจ้งต้องประเมินความพึงพอใจ ไม่เช่นนั้นระบบจะปิดงานเอง" }, subscriber: OPTION, technician: OPTION, admin: OPTION },
  },
  sent_back: {
    label: "ส่งกลับให้แก้", hint: "ผู้แจ้งยังไม่พอใจผลซ่อม", events: ["sent_back"],
    cells: { reporter: OPTION, subscriber: OPTION, technician: { kind: "locked", reason: "ต้องแก้งานตามที่ส่งกลับ" }, admin: { kind: "locked", reason: "ต้องแก้งานตามที่ส่งกลับ" } },
  },
  closed: {
    label: "ปิดงาน", hint: "ผู้แจ้งประเมินแล้ว ระบบปิดเอง Admin ปิด หรือทีมแก้เอง", events: ["confirmed", "auto_closed", "admin_closed", "team_handled"],
    cells: { reporter: OPTION, subscriber: OPTION, technician: OPTION, admin: OPTION },
  },
  transfer: {
    label: "โยกงาน", hint: "ขอโยก รับ ไม่รับ ยกเลิก หรือรับงานมาดูแลเอง — ส่งถึง Admin อีกฝั่งเท่านั้น",
    events: ["transfer_requested", "transfer_accepted", "transfer_declined", "transfer_cancelled", "transfer_taken"],
    cells: {
      reporter: { kind: "na", reason: ADMIN_ONLY }, subscriber: { kind: "na", reason: ADMIN_ONLY }, technician: { kind: "na", reason: ADMIN_ONLY },
      admin: { kind: "locked", reason: "Admin อีกฝั่งต้องตอบรับหรือรู้ผล" },
    },
  },
  category_admin: {
    label: "เปลี่ยน Admin ผู้ดูแลหมวด", hint: "ส่งถึง Admin ที่ถูกเพิ่มหรือนำออกจากหมวดงาน", events: ["category_admins_changed"],
    cells: {
      reporter: { kind: "na", reason: ADMIN_ONLY }, subscriber: { kind: "na", reason: ADMIN_ONLY }, technician: { kind: "na", reason: ADMIN_ONLY },
      admin: { kind: "locked", reason: "Admin ต้องรู้ว่าดูแลหมวดไหน" },
    },
  },
};

/** "progress.subscriber" — the key of one cell in the stored / sent state. */
export const cellKey = (group: EmailGroup, relationship: EmailRelationship) => `${group}.${relationship}`;

/** Every `option` cell key, in table order. */
export const OPTION_CELLS: string[] = EMAIL_GROUPS.flatMap((g) =>
  EMAIL_RELATIONSHIPS.filter((r) => EMAIL_GROUP_SPEC[g].cells[r].kind === "option").map((r) => cellKey(g, r)));

/** When a ticket has no owner Admin and its category no Admins: mail every Admin (CR-065, default) or nobody. */
export type NoOwnerFallback = "all_admins" | "none";

export type EmailRulesState = { cells: Record<string, boolean>; noOwnerFallback: NoOwnerFallback };

/** Today's behaviour (CR-063 / CR-065): every option on, fallback to every Admin. */
export function defaultEmailRules(): EmailRulesState {
  return { cells: Object.fromEntries(OPTION_CELLS.map((k) => [k, true])), noOwnerFallback: "all_admins" };
}

const GROUP_OF_EVENT: Record<string, EmailGroup> = Object.fromEntries(
  EMAIL_GROUPS.flatMap((g) => EMAIL_GROUP_SPEC[g].events.map((e) => [e, g] as const)));

export const groupOfEvent = (eventType: string): EmailGroup | undefined => GROUP_OF_EVENT[eventType];

/** Whether a person with this relationship gets an event of this type. Unknown event types are sent (safe default). */
export function receives(state: EmailRulesState, eventType: string, relationship: EmailRelationship): boolean {
  const group = groupOfEvent(eventType);
  if (!group) return true;
  const cell = EMAIL_GROUP_SPEC[group].cells[relationship];
  if (cell.kind === "locked") return true;
  if (cell.kind === "na") return false;
  return state.cells[cellKey(group, relationship)] !== false;
}
