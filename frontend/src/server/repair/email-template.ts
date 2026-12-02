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
export type TicketStep = "awaiting_assessment" | "in_repair" | "reworking" | "awaiting_rating" | "closed";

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
  awaiting_assessment: "รับเรื่อง · รอช่างกำหนดวันเสร็จ", in_repair: "กำลังดำเนินการ", reworking: "แก้ไขตามที่ส่งกลับ",
  awaiting_rating: "เสร็จ · รอผู้แจ้งประเมินตรวจงาน", closed: "ปิดงานแล้ว",
};

/** The subject / heading: what this person needs to know first. */
function headline(v: TicketEmailView) {
  const has = (t: string) => v.types.includes(t);
  if (has("team_handled")) return "ทีมดำเนินการเองแล้ว";
  if (has("created")) return v.role === "reporter" ? "ได้รับเรื่องแจ้งซ่อมของคุณแล้ว" : "มีงานแจ้งซ่อมใหม่";
  if (has("resolved")) return v.role === "reporter" ? "ซ่อมเสร็จแล้ว รอคุณประเมินตรวจงาน" : "ซ่อมเสร็จแล้ว รอผู้แจ้งประเมินตรวจงาน";
  if (has("confirmed")) return "ผู้แจ้งประเมินตรวจงานแล้ว งานปิดแล้ว";
  if (has("auto_closed")) return "ระบบปิดงานอัตโนมัติแล้ว";
  if (has("admin_closed")) return "Admin ปิดงานแล้ว";
  if (has("sent_back")) return "ผู้แจ้งส่งกลับให้แก้";
  // CR-065 (F32)
  if (has("transfer_requested")) return "มีงานโยกมาให้คุณ";
  if (has("transfer_accepted")) return "Admin รับงานที่คุณโยกแล้ว";
  if (has("transfer_declined")) return "Admin ไม่รับงานที่คุณโยก";
  if (has("transfer_cancelled")) return "ยกเลิกการโยกงานให้คุณแล้ว";
  return v.events[0]?.title || "อัปเดตงานแจ้งซ่อม";
}

function facts(v: TicketEmailView): [string, string][] {
  const t = v.ticket;
  return [
    ["เลขที่งาน", t.no], ["เรื่อง", t.title || "—"], ["หมวดงาน", t.category], ["สถานที่", t.place],
    ["สถานะ", t.step === "awaiting_rating" && v.role === "reporter" ? "เสร็จ · รอคุณประเมินตรวจงาน" : STEP_TEXT[t.step]],
    ...(t.expectedDoneOn ? [["คาดว่าจะเสร็จ", t.expectedDoneOn] as [string, string]] : []),
    ["ผู้แจ้ง", t.reporter],
    ...(t.repairer ? [["ผู้ซ่อม", t.repairer] as [string, string]] : []),
    ...(t.priority ? [["ความเร่งด่วน", t.priority] as [string, string]] : []),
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
  const action = v.role === "reporter" && v.types.includes("resolved") ? "ดูผลซ่อมและประเมินตรวจงาน" : "เปิดดูงานใน BAMBAM";
  const why = `${v.role === "transfer" ? "คุณได้รับอีเมลนี้เพราะเกี่ยวข้องกับการโยกงานนี้" : v.role === "admin" ? "คุณได้รับอีเมลนี้เพราะเป็น Admin ผู้ดูแลงานนี้" : `คุณได้รับอีเมลนี้เพราะเป็น${ROLE_TEXT[v.role]}ของงานนี้`} · ส่งอัตโนมัติจาก BAMBAM โปรดอย่าตอบกลับ`;
  return layout({ subject: `[BAMBAM] ${v.ticket.no} · ${title}`, eyebrow: v.ticket.no, title, events: v.events, rows: facts(v), link: v.link, action, why });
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
};

export function renderCategoryAdminEmail(v: CategoryAdminEmailView): RenderedEmail {
  const added = v.change === "added";
  const title = added ? "คุณได้รับมอบหมายให้ดูแลหมวดนี้" : "คุณไม่ได้ดูแลหมวดนี้แล้ว";
  const detail = added ? "ต่อจากนี้คุณจะได้รับอีเมลงานแจ้งซ่อมหมวดนี้ ยกเว้นงานที่มี Admin ผู้ดูแลรับไปแล้ว"
    : "ต่อจากนี้คุณจะไม่ได้รับอีเมลงานหมวดนี้ ยกเว้นงานที่คุณเป็น Admin ผู้ดูแล";
  return layout({
    subject: `[BAMBAM] หมวดงาน ${v.category} · ${title}`, eyebrow: `หมวดงาน ${v.category}`, title,
    events: [{ type: "category_admins_changed", title: added ? "เพิ่มคุณเป็น Admin ผู้ดูแล" : "นำคุณออกจาก Admin ผู้ดูแล", detail, by: `เปลี่ยนโดย ${v.by}`, at: v.at }],
    rows: [["หมวดงาน", v.category], ["Admin ผู้ดูแลตอนนี้", v.admins.length ? v.admins.join(", ") : "ไม่มี · อีเมลงานหมวดนี้ส่งถึง Admin ทุกคน"]],
    link: v.link, action: "ดูงานหมวดนี้ใน BAMBAM",
    why: "คุณได้รับอีเมลนี้เพราะหมวดงานที่คุณดูแลมีการเปลี่ยนแปลง · ส่งอัตโนมัติจาก BAMBAM โปรดอย่าตอบกลับ",
  });
}

type Layout = { subject: string; eyebrow: string; title: string; events: EmailEvent[]; rows: [string, string][]; link: string; action: string; why: string };

/** The one layout every BAMBAM e-mail uses (owner 2026-12-01). `by` is shown as given when it already reads "…โดย …". */
function layout({ subject, eyebrow, title, events: list, rows, link, action, why }: Layout): RenderedEmail {
  const byLine = (by: string) => (by && !by.includes("โดย") ? `โดย ${by}` : by);
  const events = list.map((l) => `<tr><td style="padding:16px 0;border-top:1px solid ${C.line}">
<div style="font-size:18px;line-height:1.5;font-weight:700;color:${C.ink}">${esc(l.title)}</div>
${l.detail ? `<div style="margin-top:6px;font-size:18px;line-height:1.6;color:${C.ink};white-space:pre-wrap">${esc(l.detail)}</div>` : ""}
<div style="margin-top:6px;font-size:15px;line-height:1.5;color:${C.muted}">${esc(join(byLine(l.by), l.at))}</div></td></tr>`).join("");
  const table = rows.map(([k, val]) => `<tr><td style="padding:6px 16px 6px 0;font-size:16px;line-height:1.5;color:${C.muted};white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;font-size:17px;line-height:1.5;color:${C.ink}">${esc(val)}</td></tr>`).join("");
  const html = `<!doctype html><html lang="th" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title>
<!--[if !mso]><!--><link href="${FONT_LINK}" rel="stylesheet"><!--<![endif]-->
<!--[if mso]><style>body,table,td,div,p,a,span,h1{font-family:Tahoma,Arial,sans-serif !important}</style><![endif]--></head>
<body style="margin:0;padding:0;background:${C.soft};color:${C.ink};font-family:${FONT};font-size:17px;line-height:1.6;-webkit-text-size-adjust:100%;overflow-wrap:anywhere">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all" aria-hidden="true">${esc(join(title, list[0]?.detail))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.soft}" style="background:${C.soft}"><tr><td align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.white}" style="max-width:600px;background:${C.white};border:1px solid ${C.line};border-radius:20px;border-collapse:separate;overflow:hidden;font-family:${FONT}">
<tr><td bgcolor="${C.brand}" style="padding:16px 24px;background:${C.brand};border-radius:19px 19px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle" style="padding-right:14px"><img src="${emailImage("bam-logo-white.png")}" width="100" height="32" alt="BAM" style="display:block;border:0;color:${C.white};font-family:${FONT};font-size:20px;font-weight:700"></td>
<td valign="middle" style="padding-left:14px;border-left:1px solid #8C9BFC;color:${C.white};font-size:18px;line-height:1.4;font-weight:700">ระบบแจ้งซ่อม</td>
</tr></table></td></tr>
<tr><td style="padding:24px 24px 8px">
<div style="font-size:15px;line-height:1.4;color:${C.muted}">${esc(eyebrow)}</div>
<h1 style="margin:6px 0 0;font-size:26px;line-height:1.4;font-weight:700;color:${C.ink}">${esc(title)}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px">${events}</table>
</td></tr>
<tr><td style="padding:8px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.soft}" style="background:${C.soft};border-radius:10px"><tr><td style="padding:14px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${table}</table></td></tr></table></td></tr>
<tr><td style="padding:24px 24px 28px">${button(link, action)}</td></tr>
<tr><td style="padding:18px 24px;border-top:1px solid ${C.line};font-size:14px;line-height:1.5;color:${C.muted}">${esc(why)}</td></tr>
</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
  const text = [title, eyebrow, "",
    ...list.flatMap((l) => [l.title, ...(l.detail ? [l.detail] : []), join(byLine(l.by), l.at), ""]),
    ...rows.map(([k, val]) => `${k}: ${val}`), "", `${action}: ${link}`, "", why].join("\n");
  return { subject, html, text };
}
