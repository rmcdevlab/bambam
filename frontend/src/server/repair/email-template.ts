// CR-063: how a ticket e-mail looks and reads — subject, HTML and plain text. Pure (no DB, no server-only imports) so
// `npm run email:preview` can render it with sample data. `notify.ts` decides who gets what and which facts each person
// may see (staff-only values arrive as null for reporters / followers); this file only lays them out.
//
// E-mail rules (not the app's Tailwind rules): table layout, inline styles, hex colours, no CSS classes, no external
// images; the app font (Anuphan) is the only remote resource. Images: files in `public/email/`, referenced with
// `emailImage()` (`cid:<file>@bambam`) — the mailer attaches them inline (`mailer.ts`); the header uses the white logo.
// Every user-provided string goes through `esc()` in HTML.

/** `transfer` (CR-065): the Admin on the other side of a โยกงาน action (request / cancel → receiver, accept / decline → sender). */
export type EmailRole = "reporter" | "subscriber" | "technician" | "admin" | "transfer";
export type TicketStep = "team_working" | "awaiting_assessment" | "awaiting_date" | "in_repair" | "reworking" | "awaiting_rating" | "closed"; // CR-079: team_working

/** One timeline event of this action, already in the S07 wording (`notify.ts` `describe`). */
export type EmailEvent = {
  /** `created` · `subscribed` · `assessed` · `assessment_changed` · `repairer_changed` · `progress_updated` · `resolved` ·
   *  `sent_back` · `confirmed` · `auto_closed` · `team_handled` · `handed_over` · `admin_closed` */
  type: string;
  title: string;
  /** May contain user text (a note, a reason) — escape it. Can be empty. */
  detail: string;
  /** Who did it ("ระบบ" for auto-close). */
  by: string;
  /** "1 ธ.ค. 2569 13:45 น." */
  at: string;
};

export type TicketEmailView = {
  /** Why this person gets the mail. */
  role: EmailRole;
  /** Technician / Admin — they also get `priority` and repairer names. */
  staff: boolean;
  /** Recipient's display name (may be the employee code if the name is unknown). */
  recipientName: string;
  /** Event types of this action, oldest first (e.g. ["created"] or ["assessment_changed", "repairer_changed"]). */
  types: string[];
  events: EmailEvent[];
  ticket: {
    no: string;
    /** Symptoms joined with " · " (the ticket's title in the app). */
    title: string;
    category: string;
    place: string;
    step: TicketStep;
    /** "15 ธ.ค. 2569" while the job is open and has a date, else null. */
    expectedDoneOn: string | null;
    /** "name · department". */
    reporter: string;
    /** "ช่างของบริษัท", "ช่างภายนอก (ร้าน…)" for staff, "จัดหาผ่าน CPO"; "" before the technician starts. */
    repairer: string;
    /** "ฉุกเฉิน" · "สูง" · "ปกติ" · "ต่ำ" — staff only, else null. */
    priority: string | null;
  };
  /** S07 of this ticket on production (https://rmc.cipcloud.net/bambam/repair/tickets/{id}). */
  link: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

/** An image in `public/email/` (PNG), attached inline by the mailer. */
export const emailImage = (file: string) => `cid:${file}@bambam`;

/** Fits "คุณได้รับอีเมลนี้เพราะเป็น{…}ของงานนี้" — a Latin word keeps a space on both sides. */
const ROLE_TEXT: Record<EmailRole, string> = { reporter: "ผู้แจ้ง", subscriber: "ผู้ติดตาม", technician: "ช่างผู้รับผิดชอบ", admin: " Admin ผู้ดูแล", transfer: "" };
const STEP_TEXT: Record<TicketStep, string> = {
  team_working: "ทีมกำลังแก้ไข", awaiting_assessment: "รับเคส · รอช่างกำหนดวันเสร็จ", awaiting_date: "รอประเมินงาน", in_repair: "รับเรื่อง/กำลังดำเนินการ", reworking: "แก้ไขตามที่ส่งกลับ",
  awaiting_rating: "รอผู้แจ้งประเมินความพึงพอใจ", closed: "ปิดงานแล้ว",
};

/** The subject / heading: what this person needs to know first. */
function headline(v: TicketEmailView) {
  const has = (t: string) => v.types.includes(t);
  if (has("assess_reminder")) return "ไม่ผ่าน SLA · งานรอรับเคสเกิน 24 ชม. ทำการ"; // CR-072, CR-095
  if (has("team_handled")) return "ทีมดำเนินการเองแล้ว";
  if (has("created")) return v.role === "reporter" ? "รับเคสแจ้งซ่อมของคุณแล้ว" : "มีงานแจ้งซ่อมใหม่";
  if (has("resolved")) return v.role === "reporter" ? "ซ่อมเสร็จแล้ว รอคุณประเมินความพึงพอใจ" : "ซ่อมเสร็จแล้ว รอผู้แจ้งประเมินความพึงพอใจ";
  if (has("confirmed")) return "ผู้แจ้งประเมินความพึงพอใจแล้ว งานปิดแล้ว";
  if (has("auto_closed")) return "ระบบปิดงานอัตโนมัติแล้ว";
  if (has("admin_closed")) return "Admin ปิดงานแล้ว";
  if (has("sent_back")) return "ผู้แจ้งส่งกลับให้แก้";
  // CR-065 (F32)
  if (has("transfer_requested")) return "มีงานโยกมาให้คุณ";
  if (has("transfer_accepted")) return "Admin รับงานที่คุณโยกแล้ว";
  if (has("transfer_declined")) return "Admin ไม่รับงานที่คุณโยก";
  if (has("transfer_cancelled")) return "ยกเลิกการโยกงานให้คุณแล้ว";
  if (has("transfer_taken")) return "Admin รับงานของคุณไปดูแลเอง"; // CR-084
  return v.events[0]?.title || "อัปเดตงานแจ้งซ่อม";
}

/**
 * One row of the fact table. Owner 2026-12-07: weight follows importance — what identifies the job and what the reader
 * acts on (number, title, status, due date, priority) is bold / coloured; context (category, place, people) is regular.
 */
type Fact = { label: string; value: string; strong?: boolean; badge?: Tone; tone?: string };
type Tone = { fg: string; bg: string };

// App step / priority colours (globals.css) with solid tints — e-mail clients need hex, not 10 % alpha.
const STEP_TONE: Record<TicketStep, Tone> = {
  team_working: { fg: "#2741FA", bg: "#EFF2FF" }, awaiting_assessment: { fg: "#8C6600", bg: "#F6F1E3" }, awaiting_date: { fg: "#6941C6", bg: "#F4F0FC" }, in_repair: { fg: "#2741FA", bg: "#EFF2FF" },
  reworking: { fg: "#B42318", bg: "#FBEBEA" }, awaiting_rating: { fg: "#B93D0A", bg: "#FCEEE7" }, closed: { fg: "#0B7A5E", bg: "#E6F3EF" },
};
const PRIORITY_TONE: Record<string, string> = { "ฉุกเฉิน": "#B42318", "สูง": "#B54708", "ปกติ": "#2741FA", "ต่ำ": "#475467" };

function facts(v: TicketEmailView): Fact[] {
  const t = v.ticket;
  return [
    { label: "เลขที่งาน", value: t.no, strong: true },
    { label: "เรื่อง", value: t.title || "—", strong: true },
    { label: "สถานะ", value: t.step === "awaiting_rating" && v.role === "reporter" ? "รอคุณประเมินความพึงพอใจ" : STEP_TEXT[t.step], badge: STEP_TONE[t.step] },
    ...(t.expectedDoneOn ? [{ label: "คาดว่าจะเสร็จ", value: t.expectedDoneOn, strong: true }] : []),
    ...(t.priority ? [{ label: "ความเร่งด่วน", value: t.priority, strong: true, tone: PRIORITY_TONE[t.priority] }] : []),
    { label: "หมวดงาน", value: t.category },
    { label: "สถานที่", value: t.place },
    { label: "ผู้แจ้ง", value: t.reporter },
    ...(t.repairer ? [{ label: "ผู้ซ่อม", value: t.repairer }] : []),
  ];
}

// Owner 2026-12-01: the first layout (blue bar · heading · events · fact table · button · footer), larger type, the app
// font. Anuphan loads where the client allows web fonts (Apple Mail, iOS, Samsung, Thunderbird); Gmail / Outlook fall
// back to Thai system fonts; Outlook desktop is pinned to Tahoma so it never shows Times New Roman.
const C = { brand: "#2741FA", ink: "#182238", muted: "#5B6478", line: "#E3E7F0", soft: "#F5F7FB", white: "#FFFFFF" };
const FONT = "'Anuphan','Noto Sans Thai','Sukhumvit Set','Leelawadee UI',Tahoma,Arial,sans-serif";
const FONT_LINK = "https://fonts.googleapis.com/css2?family=Anuphan:wght@400;500;600;700&display=swap";

/** Rounded brand button (owner 2026-12-01: longer, 14 px corners); VML for Outlook desktop, and a white span where clients recolour links. */
function button(href: string, label: string) {
  const h = esc(href), l = esc(label);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="left">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${h}" style="height:56px;v-text-anchor:middle;width:320px" arcsize="25%" stroke="f" fillcolor="${C.brand}"><w:anchorlock/><center style="color:#FFFFFF;font-family:Tahoma,Arial,sans-serif;font-size:17px;font-weight:bold">${l}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${h}" target="_blank" style="display:inline-block;box-sizing:border-box;width:100%;max-width:280px;padding:16px 20px;border:1px solid ${C.brand};border-radius:14px;background:${C.brand};text-align:center;font-family:${FONT};font-size:17px;line-height:24px;font-weight:600;text-decoration:none;color:#FFFFFF"><span style="color:#FFFFFF;text-decoration:none">${l}</span></a><!--<![endif]-->
</td></tr></table>`;
}

export function renderTicketEmail(v: TicketEmailView): RenderedEmail {
  const title = headline(v);
  const action = v.role === "reporter" && v.types.includes("resolved") ? "ดูผลซ่อมและประเมินความพึงพอใจ" : "เปิดดูงานใน BAMBAM";
  const why = `${v.role === "transfer" ? "คุณได้รับอีเมลนี้เพราะเกี่ยวข้องกับการโยกงานนี้" : v.role === "admin" ? "คุณได้รับอีเมลนี้เพราะเป็น Admin ผู้ดูแลงานนี้" : `คุณได้รับอีเมลนี้เพราะเป็น${ROLE_TEXT[v.role]}ของงานนี้`} · ส่งอัตโนมัติจาก BAMBAM โปรดอย่าตอบกลับ`;
  return layout({ subject: `[BAMBAM] ${v.ticket.no} · ${title}`, eyebrow: v.ticket.no, title, eventsLabel: "ความเคลื่อนไหว", events: v.events,
    rowsLabel: "รายละเอียดงาน", rows: facts(v), link: v.link, action, why });
}

/** CR-065 (settings BR-F27-4): an Admin was added to / removed from the Admins who look after a category. */
export type CategoryAdminEmailView = {
  change: "added" | "removed";
  category: string;
  /** Who saved the change, and when ("1 ธ.ค. 2569 13:45 น."). */
  by: string;
  at: string;
  /** The category's Admins after the change (names). */
  admins: string[];
  /** S11 filtered by this category on production. */
  link: string;
  /** CR-067: what happens to the category's job mail while it has no Admins (default: every Admin gets it). */
  noOwnerFallback?: "all_admins" | "none";
};

export function renderCategoryAdminEmail(v: CategoryAdminEmailView): RenderedEmail {
  const added = v.change === "added";
  const title = added ? "คุณได้รับมอบหมายให้ดูแลหมวดนี้" : "คุณไม่ได้ดูแลหมวดนี้แล้ว";
  const detail = added ? "ต่อจากนี้คุณจะได้รับอีเมลงานแจ้งซ่อมหมวดนี้ ยกเว้นงานที่มี Admin ผู้ดูแลรับไปแล้ว"
    : "ต่อจากนี้คุณจะไม่ได้รับอีเมลงานหมวดนี้ ยกเว้นงานที่คุณเป็น Admin ผู้ดูแล";
  return layout({
    subject: `[BAMBAM] หมวดงาน ${v.category} · ${title}`, eyebrow: `หมวดงาน ${v.category}`, title,
    eventsLabel: "การเปลี่ยนแปลง",
    events: [{ type: "category_admins_changed", title: added ? "เพิ่มคุณเป็น Admin ผู้ดูแล" : "นำคุณออกจาก Admin ผู้ดูแล", detail, by: `เปลี่ยนโดย ${v.by}`, at: v.at }],
    rowsLabel: "ข้อมูลหมวดงาน",
    rows: [{ label: "หมวดงาน", value: v.category, strong: true },
      { label: "Admin ผู้ดูแลตอนนี้", value: v.admins.length ? v.admins.join(", ")
        : v.noOwnerFallback === "none" ? "ไม่มี · อีเมลงานหมวดนี้ไม่ส่งถึง Admin" : "ไม่มี · อีเมลงานหมวดนี้ส่งถึง Admin ทุกคน" }],
    link: v.link, action: "ดูงานหมวดนี้ใน BAMBAM",
    why: "คุณได้รับอีเมลนี้เพราะหมวดงานที่คุณดูแลมีการเปลี่ยนแปลง · ส่งอัตโนมัติจาก BAMBAM โปรดอย่าตอบกลับ",
  });
}

type Layout = {
  subject: string; eyebrow: string; title: string; eventsLabel: string; events: EmailEvent[]; rowsLabel: string; rows: Fact[];
  link: string; action: string; why: string;
};

/** "1 ธ.ค. 2569 13:45 น." → ["1 ธ.ค. 2569", "13:45 น."] for the date column; anything else stays whole. */
function splitAt(at: string): [string, string] {
  const m = /^(.+?)\s+(\d{1,2}:\d{2}\s*น\.)$/.exec(at.trim());
  return m ? [m[1], m[2]] : [at, ""];
}
/** "ธนากร" → ["โดย ", "ธนากร"]; "เปลี่ยนโดย ปวีณา" stays as written, the name after "โดย " is the bold part. */
function splitBy(by: string): [string, string] {
  if (!by) return ["", ""];
  const i = by.lastIndexOf("โดย ");
  return i < 0 ? ["โดย ", by] : [by.slice(0, i + 4), by.slice(i + 4)];
}

const sectionLabel = (label: string) =>
  `<div style="margin:0 0 10px;font-size:15px;line-height:1.4;font-weight:700;letter-spacing:.02em;color:${C.muted}">${esc(label)}</div>`;
/** A bordered table (rounded where the client allows; square in Outlook desktop). */
const box = (inner: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${C.line};border-radius:12px;border-collapse:separate;overflow:hidden">${inner}</table>`;

/**
 * The one layout every BAMBAM e-mail uses (owner 2026-12-01; tables + type hierarchy owner 2026-12-07):
 * blue bar · eyebrow + heading · "what happened" table (date | event) · fact table · button · footer.
 */
function layout({ subject, eyebrow, title, eventsLabel, events: list, rowsLabel, rows, link, action, why }: Layout): RenderedEmail {
  const events = list.map((l, i) => {
    const [date, time] = splitAt(l.at), [byPrefix, byName] = splitBy(l.by);
    // Date strip above each event (not a side column): a 375 px phone keeps the full width for the text.
    const top = i ? `border-top:1px solid ${C.line};` : "";
    return `<tr><td bgcolor="${C.soft}" style="padding:8px 16px;${top}background:${C.soft};border-bottom:1px solid ${C.line};font-size:15px;line-height:1.4">
<span style="font-weight:700;color:${C.ink}">${esc(date)}</span>${time ? `<span style="color:${C.muted}">&nbsp;·&nbsp;${esc(time)}</span>` : ""}</td></tr>
<tr><td valign="top" style="padding:12px 16px 14px">
<div style="font-size:18px;line-height:1.45;font-weight:700;color:${C.ink}">${esc(l.title)}</div>
${l.detail ? `<div style="margin-top:4px;font-size:17px;line-height:1.6;font-weight:400;color:${C.ink};white-space:pre-wrap">${esc(l.detail)}</div>` : ""}
${byName ? `<div style="margin-top:6px;font-size:14px;line-height:1.5;color:${C.muted}">${esc(byPrefix)}<span style="font-weight:600;color:${C.ink}">${esc(byName)}</span></div>` : ""}</td></tr>`;
  }).join("");
  const value = (f: Fact) => f.badge
    ? `<span style="display:inline-block;padding:2px 12px;border-radius:10px;background:${f.badge.bg};color:${f.badge.fg};font-size:16px;line-height:1.6;font-weight:700">&#9679;&nbsp;${esc(f.value)}</span>`
    : `<span style="font-size:${f.strong ? 18 : 17}px;font-weight:${f.strong ? 700 : 400};color:${f.tone ?? C.ink}">${esc(f.value)}</span>`;
  const table = rows.map((f, i) => {
    const top = i ? `border-top:1px solid ${C.line};` : "";
    return `<tr><td width="32%" valign="top" bgcolor="${C.soft}" style="width:32%;padding:11px 12px;white-space:nowrap;${top}background:${C.soft};border-right:1px solid ${C.line};font-size:15px;line-height:1.5;font-weight:500;color:${C.muted}">${esc(f.label)}</td><td valign="top" style="padding:11px 16px;${top}line-height:1.5">${value(f)}</td></tr>`;
  }).join("");
  const html = frame({ subject, preheader: join(title, list[0]?.detail), eyebrow, title, why,
    body: `<tr><td style="padding:16px 24px 0">${sectionLabel(eventsLabel)}${box(events)}</td></tr>
<tr><td style="padding:24px 24px 0">${sectionLabel(rowsLabel)}${box(table)}</td></tr>
<tr><td style="padding:24px 24px 28px">${button(link, action)}</td></tr>` });
  // Plain text: the same sections, underlined, so it scans in clients that block HTML.
  const rule = "—".repeat(24);
  const text = [eyebrow, title, "", eventsLabel, rule,
    ...list.flatMap((l) => { const [p, n] = splitBy(l.by); return [`[${l.at}] ${l.title}`, ...(l.detail ? [l.detail] : []), ...(n ? [`${p}${n}`] : []), ""]; }),
    rowsLabel, rule, ...rows.map((f) => `${f.label}: ${f.value}`), "", `${action}: ${link}`, "", why].join("\n");
  return { subject, html, text };
}

/** The frame every BAMBAM e-mail shares: blue bar · eyebrow + heading · `body` rows · footer (`why`). */
function frame({ subject, preheader, eyebrow, title, body, why }: { subject: string; preheader: string; eyebrow: string; title: string; body: string; why: string }) {
  return `<!doctype html><html lang="th" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title>
<!--[if !mso]><!--><link href="${FONT_LINK}" rel="stylesheet"><!--<![endif]-->
<!--[if mso]><style>body,table,td,div,p,a,span,h1{font-family:Tahoma,Arial,sans-serif !important}</style><![endif]--></head>
<body style="margin:0;padding:0;background:${C.soft};color:${C.ink};font-family:${FONT};font-size:17px;line-height:1.6;-webkit-text-size-adjust:100%;overflow-wrap:anywhere">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all" aria-hidden="true">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.soft}" style="background:${C.soft}"><tr><td align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.white}" style="max-width:600px;background:${C.white};border:1px solid ${C.line};border-radius:20px;border-collapse:separate;overflow:hidden;font-family:${FONT}">
<tr><td bgcolor="${C.brand}" style="padding:16px 24px;background:${C.brand};border-radius:19px 19px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle" style="padding-right:14px"><img src="${emailImage("bam-logo-white.png")}" width="100" height="32" alt="BAM" style="display:block;border:0;color:${C.white};font-family:${FONT};font-size:20px;font-weight:700"></td>
<td valign="middle" style="padding-left:14px;border-left:1px solid #8C9BFC;color:${C.white};font-size:18px;line-height:1.4;font-weight:700">ระบบแจ้งซ่อม</td>
</tr></table></td></tr>
<tr><td style="padding:24px 24px 8px">
<div style="font-size:15px;line-height:1.4;font-weight:600;letter-spacing:.02em;color:${C.brand}">${esc(eyebrow)}</div>
<h1 style="margin:4px 0 0;font-size:26px;line-height:1.4;font-weight:700;color:${C.ink}">${esc(title)}</h1>
</td></tr>
${body}
<tr><td style="padding:18px 24px;border-top:1px solid ${C.line};font-size:14px;line-height:1.5;color:${C.muted}">${esc(why)}</td></tr>
</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
}

// ---------------------------------------------------------------- repair CR-074 / CR-076: daily SLA reminder (T = expected date)

/** One job in the SLA reminder (all text already in Thai; staff-only facts are fine: every recipient is staff or a manager). */
export type SlaDigestItem = {
  id: string; no: string; title: string; category: string; place: string; priority: string;
  /** The expected date the technician set (= SLA), "10 ธ.ค. 2569". */
  due: string;
  /** "เกินกำหนด 2 วันทำการ" · "ครบกำหนดวันนี้" · "ครบกำหนดพรุ่งนี้" · "ครบกำหนด 28 ธ.ค. 2569" (CR-095). */
  status: string;
  repairer: string;
  link: string;
};
export type SlaDigestSection = { key: "overdue" | "today" | "tomorrow"; label: string; items: SlaDigestItem[] };
export type SlaDigestView = {
  /** "8 ธ.ค. 2569". */
  dateLabel: string;
  recipientName: string;
  sections: SlaDigestSection[];
  /** BAMBAM on production. */
  link: string;
  /** Responsible technician of a job / Admin ผู้ดูแล of an overdue job / a CC address of an overdue job's category. */
  responsible: boolean;
  escalation: boolean;
  cc: boolean;
};

const SECTION_TONE: Record<SlaDigestSection["key"], Tone> = {
  overdue: { fg: "#B42318", bg: "#FBEBEA" }, today: { fg: "#8C6600", bg: "#F6F1E3" },
  tomorrow: { fg: "#2741FA", bg: "#EFF2FF" },
};

export function renderSlaDigestEmail(v: SlaDigestView): RenderedEmail {
  const count = (k: SlaDigestSection["key"]) => v.sections.find((s) => s.key === k)?.items.length ?? 0;
  const summary = join(count("overdue") > 0 && `เกินกำหนด ${count("overdue")} งาน`, count("today") > 0 && `ครบกำหนดวันนี้ ${count("today")} งาน`,
    count("tomorrow") > 0 && `ครบกำหนดวันทำการถัดไป ${count("tomorrow")} งาน`);
  const title = count("overdue") ? "มีงานเกินวันที่คาดว่าจะเสร็จ" : count("today") ? "มีงานครบกำหนดวันนี้ กรุณาเร่งดำเนินการ" : "มีงานครบกำหนดวันทำการถัดไป";
  const subject = `[BAMBAM] แจ้งเตือน SLA ${v.dateLabel} · ${summary}`;
  const as = [v.responsible && "ช่างผู้รับผิดชอบงาน", v.escalation && "Admin ผู้ดูแลงานที่เกินกำหนด", v.cc && "สำเนา (CC) ของหมวดงานที่มีงานเกินกำหนด"].filter(Boolean).join(" และ");
  const why = `คุณได้รับอีเมลนี้เพราะเป็น${as} · SLA = วันที่คาดว่าจะเสร็จที่ช่างกำหนด นับเฉพาะวันทำการ (จันทร์–ศุกร์ ไม่รวมวันหยุด) · ส่งทุกวันทำการเวลา 09.00 น. จนกว่าจะซ่อมเสร็จ · ส่งอัตโนมัติจาก BAMBAM โปรดอย่าตอบกลับ`;
  const sections = v.sections.map((s) => {
    const tone = SECTION_TONE[s.key];
    const items = s.items.map((it, i) => {
      const top = i ? `border-top:1px solid ${C.line};` : "";
      const facts = [["สถานที่", it.place], ["หมวดงาน", it.category], ["ความเร่งด่วน", it.priority], ["คาดว่าจะเสร็จ (SLA)", it.due], ["ผู้ดำเนินการ", it.repairer]]
        .map(([l, x]) => `<div style="font-size:15px;line-height:1.55;color:${C.muted}">${esc(l)}: <span style="color:${l === "ความเร่งด่วน" ? PRIORITY_TONE[x] ?? C.ink : C.ink};font-weight:${l === "คาดว่าจะเสร็จ (SLA)" || l === "ความเร่งด่วน" ? 700 : 400}">${esc(x)}</span></div>`).join("");
      return `<tr><td style="padding:12px 16px 14px;${top}">
<div><a href="${esc(it.link)}" target="_blank" style="font-size:16px;font-weight:700;color:${C.brand};text-decoration:underline">${esc(it.no)}</a>
&nbsp;<span style="display:inline-block;padding:0 10px;border-radius:10px;background:${tone.bg};color:${tone.fg};font-size:14px;line-height:1.7;font-weight:700">${esc(it.status)}</span></div>
<div style="margin:4px 0 6px;font-size:18px;line-height:1.45;font-weight:700;color:${C.ink}">${esc(it.title)}</div>${facts}</td></tr>`;
    }).join("");
    return `<tr><td style="padding:16px 24px 0">${sectionLabel(`${s.label} (${s.items.length} งาน)`)}${box(items)}</td></tr>`;
  }).join("");
  const html = frame({ subject, preheader: summary, eyebrow: `แจ้งเตือน SLA ประจำวัน ${v.dateLabel}`, title, why,
    body: `<tr><td style="padding:12px 24px 0;font-size:17px;line-height:1.6;color:${C.ink}">${esc(v.recipientName ? `เรียน คุณ${v.recipientName}` : "เรียน ผู้เกี่ยวข้อง")}<br>${esc(summary)}</td></tr>
${sections}
<tr><td style="padding:24px 24px 28px">${button(v.link, "เปิด BAMBAM")}</td></tr>` });
  const rule = "—".repeat(24);
  const text = [`แจ้งเตือน SLA ประจำวัน ${v.dateLabel}`, title, "", v.recipientName ? `เรียน คุณ${v.recipientName}` : "เรียน ผู้เกี่ยวข้อง", summary, "",
    ...v.sections.flatMap((s) => [`${s.label} (${s.items.length} งาน)`, rule, ...s.items.flatMap((it) => [
      `${it.no} · ${it.status}`, it.title, `สถานที่: ${it.place}`, `หมวดงาน: ${it.category} · ความเร่งด่วน: ${it.priority}`,
      `คาดว่าจะเสร็จ (SLA): ${it.due}`, `ผู้ดำเนินการ: ${it.repairer}`, it.link, ""])]),
    `เปิด BAMBAM: ${v.link}`, "", why].join("\n");
  return { subject, html, text };
}

// ---------------------------------------------------------------- repair CR-093: รอประเมินงาน reminder (Mon / Thu 09:00)

/** One job started without an expected date (all text in Thai; every recipient is staff). */
export type DateReminderItem = {
  id: string; no: string; title: string; category: string; place: string; priority: string;
  /** When เริ่มดำเนินการ was pressed, "10 ธ.ค. 2569". */
  startedOn: string;
  /** "รอประเมินงาน 5 วัน" (days since เริ่มดำเนินการ; "วันนี้" on the same day). */
  status: string;
  repairer: string;
  link: string;
};
export type DateReminderView = {
  dateLabel: string;
  recipientName: string;
  items: DateReminderItem[];
  link: string;
  /** The mail goes to the responsible technician (else to the Admin ผู้ดูแล of jobs without one). */
  responsible: boolean;
};

const AWAITING_DATE_TONE: Tone = { fg: "#6941C6", bg: "#F4F0FC" };

export function renderDateReminderEmail(v: DateReminderView): RenderedEmail {
  const n = v.items.length;
  const summary = `รอประเมินงาน ${n} งาน · ยังไม่ระบุวันที่คาดว่าจะเสร็จ`;
  const subject = `[BAMBAM] เตือนงานรอประเมินงาน ${v.dateLabel} · ${n} งาน`;
  const title = "มีงานที่เริ่มดำเนินการแล้วแต่ยังไม่ระบุวันที่คาดว่าจะเสร็จ";
  const why = `คุณได้รับอีเมลนี้เพราะเป็น${v.responsible ? "ผู้รับผิดชอบงาน" : "Admin ผู้ดูแลงาน"}เหล่านี้ (Admin ผู้ดูแลได้รับสำเนา) · ส่งทุกวันจันทร์และพฤหัสบดี เวลา 09.00 น. (เว้นวันหยุด) จนกว่าจะระบุวันที่คาดว่าจะเสร็จ`;
  const items = v.items.map((it, i) => {
    const top = i ? `border-top:1px solid ${C.line};` : "";
    const facts = [["สถานที่", it.place], ["หมวดงาน", it.category], ["ความเร่งด่วน", it.priority], ["เริ่มดำเนินการเมื่อ", it.startedOn], ["ผู้ดำเนินการ", it.repairer]]
      .map(([l, x]) => `<div style="font-size:15px;line-height:1.55;color:${C.muted}">${esc(l)}: <span style="color:${l === "ความเร่งด่วน" ? PRIORITY_TONE[x] ?? C.ink : C.ink};font-weight:600">${esc(x)}</span></div>`).join("");
    return `<tr><td style="padding:12px 16px 14px;${top}">
<div><a href="${esc(it.link)}" target="_blank" style="font-size:16px;font-weight:700;color:${C.brand};text-decoration:underline">${esc(it.no)}</a>
&nbsp;<span style="display:inline-block;padding:0 10px;border-radius:10px;background:${AWAITING_DATE_TONE.bg};color:${AWAITING_DATE_TONE.fg};font-size:14px;line-height:1.7;font-weight:700">${esc(it.status)}</span></div>
<div style="margin:4px 0 6px;font-size:18px;line-height:1.45;font-weight:700;color:${C.ink}">${esc(it.title)}</div>${facts}</td></tr>`;
  }).join("");
  const html = frame({ subject, preheader: summary, eyebrow: `เตือนงานรอประเมินงาน ${v.dateLabel}`, title, why,
    body: `<tr><td style="padding:12px 24px 0;font-size:17px;line-height:1.6;color:${C.ink}">${esc(v.recipientName ? `เรียน คุณ${v.recipientName}` : "เรียน ผู้เกี่ยวข้อง")}<br>${esc(summary)} กรุณาเปิดงานแล้วระบุวันที่คาดว่าจะเสร็จ</td></tr>
<tr><td style="padding:16px 24px 0">${sectionLabel(`รอประเมินงาน (${n} งาน)`)}${box(items)}</td></tr>
<tr><td style="padding:24px 24px 28px">${button(v.link, "เปิด BAMBAM")}</td></tr>` });
  const rule = "—".repeat(24);
  const text = [`เตือนงานรอประเมินงาน ${v.dateLabel}`, title, "", v.recipientName ? `เรียน คุณ${v.recipientName}` : "เรียน ผู้เกี่ยวข้อง", `${summary} กรุณาเปิดงานแล้วระบุวันที่คาดว่าจะเสร็จ`, "",
    `รอประเมินงาน (${n} งาน)`, rule, ...v.items.flatMap((it) => [
      `${it.no} · ${it.status}`, it.title, `สถานที่: ${it.place}`, `หมวดงาน: ${it.category} · ความเร่งด่วน: ${it.priority}`,
      `เริ่มดำเนินการเมื่อ: ${it.startedOn}`, `ผู้ดำเนินการ: ${it.repairer}`, it.link, ""]),
    `เปิด BAMBAM: ${v.link}`, "", why].join("\n");
  return { subject, html, text };
}
