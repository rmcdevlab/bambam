// CR-063: renders sample ticket e-mails with `src/server/repair/email-template.ts` into `.email-preview/` — no database,
// no SMTP. `cid:<file>@bambam` images point at `public/email/<file>` so a browser shows them. Open
// `.email-preview/index.html`, or screenshot each file at 375 px and 640 px wide.
// Usage (frontend/): npm run email:preview
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderCategoryAdminEmail, renderTicketEmail, type RenderedEmail, type TicketEmailView } from "../src/server/repair/email-template";

const out = path.join(process.cwd(), ".email-preview");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const link = "https://rmc.cipcloud.net/bambam/repair/tickets/78794c3a-378e-4984-8d97-ff195d1848a1";
const ticket: TicketEmailView["ticket"] = {
  no: "RP-2569-000042", title: "แอร์ไม่เย็น · มีน้ำหยด", category: "ระบบปรับอากาศ", place: "อาคาร 1 · ชั้น 4 · อ.1 ห้อง 401 · ใกล้หน้าต่าง",
  step: "in_repair", expectedDoneOn: "3 ธ.ค. 2569", reporter: "วรรณา สุขประเสริฐ · ฝ่ายบัญชี", repairer: "ช่างของบริษัท", priority: null,
};
const staffTicket = { ...ticket, repairer: "ช่างของบริษัท (ธนากร พึ่งบุญ)", priority: "สูง" };
const at = "1 ธ.ค. 2569 13:45 น.";

const samples: Record<string, TicketEmailView> = {
  "01-reporter-created": { role: "reporter", staff: false, recipientName: "วรรณา สุขประเสริฐ", types: ["created"], link,
    ticket: { ...ticket, step: "awaiting_assessment", expectedDoneOn: null, repairer: "" },
    events: [{ type: "created", title: "แจ้งงาน", detail: "น้ำหยดใส่โต๊ะประชุม เริ่มตั้งแต่เช้า แอร์เปิดแล้วลมไม่เย็น", by: "วรรณา สุขประเสริฐ", at }] },
  "02-admin-created": { role: "admin", staff: true, recipientName: "ปวีณา ศรีสุข", types: ["created"], link,
    ticket: { ...staffTicket, step: "awaiting_assessment", expectedDoneOn: null, repairer: "" },
    events: [{ type: "created", title: "แจ้งงาน", detail: "น้ำหยดใส่โต๊ะประชุม เริ่มตั้งแต่เช้า แอร์เปิดแล้วลมไม่เย็น", by: "วรรณา สุขประเสริฐ", at }] },
  "03-reporter-assessed": { role: "reporter", staff: false, recipientName: "วรรณา สุขประเสริฐ", types: ["assessed"], link, ticket,
    events: [{ type: "assessed", title: "เริ่มดำเนินการ", detail: "คาดว่าจะเสร็จ 3 ธ.ค. 2569 · ช่างของบริษัท", by: "ธนากร พึ่งบุญ", at }] },
  "04-reporter-progress-long": { role: "reporter", staff: false, recipientName: "วรรณา สุขประเสริฐ", types: ["progress_updated"], link, ticket,
    events: [{ type: "progress_updated", title: "อัปเดตความคืบหน้า", by: "ธนากร พึ่งบุญ", at,
      detail: "สั่งอะไหล่คอมเพรสเซอร์แล้ว <b>\"ด่วน\"</b> & คาดว่าของถึงวันพฤหัส\nจะเข้าเปลี่ยนให้ทันทีที่ของมาถึง ระหว่างนี้เปิดพัดลมสำรองไว้ที่มุมห้องก่อน ขออภัยในความไม่สะดวกครับ" }] },
  "05-reporter-resolved": { role: "reporter", staff: false, recipientName: "วรรณา สุขประเสริฐ", types: ["resolved"], link,
    ticket: { ...ticket, step: "awaiting_rating", expectedDoneOn: null },
    events: [{ type: "resolved", title: "ช่างบันทึกผลซ่อม", detail: "ล้างแผงคอยล์เย็น เปลี่ยนท่อน้ำทิ้งที่อุดตัน ทดสอบเปิด 30 นาที เย็นปกติ", by: "ธนากร พึ่งบุญ", at }] },
  "06-technician-confirmed": { role: "technician", staff: true, recipientName: "ธนากร พึ่งบุญ", types: ["confirmed"], link,
    ticket: { ...staffTicket, step: "closed", expectedDoneOn: null },
    events: [{ type: "confirmed", title: "ประเมินตรวจงานและปิดงาน", detail: "5/5 · ยอดเยี่ยม · ซ่อมเรียบร้อย ช่างอธิบายวิธีดูแลได้ชัดเจน", by: "วรรณา สุขประเสริฐ", at }] },
  "07-admin-date-and-cpo": { role: "admin", staff: true, recipientName: "ปวีณา ศรีสุข", types: ["assessment_changed", "repairer_changed"], link,
    ticket: { ...staffTicket, expectedDoneOn: "8 ธ.ค. 2569", repairer: "จัดหาผ่าน CPO" },
    events: [
      { type: "assessment_changed", title: "เลื่อนวันเสร็จ", detail: "จาก 3 ธ.ค. 2569 เป็น 8 ธ.ค. 2569 · เหตุผล: รออะไหล่จาก CPO", by: "ธนากร พึ่งบุญ", at },
      { type: "repairer_changed", title: "เปลี่ยนผู้ซ่อม", detail: "จาก ช่างของบริษัท (ธนากร พึ่งบุญ) เป็น จัดหาผ่าน CPO", by: "ธนากร พึ่งบุญ", at }] },
  // CR-072: started without a date (reporter) and the 24 h "not started" reminder (Admin ผู้ดูแล)
  "07b-reporter-assessed-undated": { role: "reporter", staff: false, recipientName: "วรรณา สุขประเสริฐ", types: ["assessed"], link,
    ticket: { ...ticket, expectedDoneOn: "ยังไม่ระบุวัน" },
    events: [{ type: "assessed", title: "เริ่มดำเนินการ", detail: "ยังไม่สามารถระบุวันที่เสร็จได้ · เหตุผล: รอช่างภายนอกเข้าสำรวจหน้างาน · ช่างของบริษัท", by: "ธนากร พึ่งบุญ", at }] },
  "07c-admin-assess-reminder": { role: "admin", staff: true, recipientName: "ปวีณา ศรีสุข", types: ["assess_reminder"], link,
    ticket: { ...staffTicket, step: "awaiting_assessment", expectedDoneOn: null, repairer: "" },
    events: [{ type: "assess_reminder", title: "ยังไม่มีผู้เริ่มดำเนินการเกิน 1 วัน", detail: "แจ้งเมื่อ 30 พ.ย. 2569 13:40 น. · ยังไม่มีผู้กำหนดวันที่คาดว่าจะเสร็จและผู้ดำเนินการซ่อม", by: "ระบบ", at }] },
  "08-subscriber-sent-back": { role: "subscriber", staff: false, recipientName: "กิตติพัฒน์ แสงทอง", types: ["sent_back"], link,
    ticket: { ...ticket, step: "reworking" },
    events: [{ type: "sent_back", title: "ผู้แจ้งส่งกลับให้แก้", detail: "ยังมีน้ำหยดตอนเปิดแอร์เกิน 1 ชั่วโมง", by: "วรรณา สุขประเสริฐ", at }] },
  "09-reporter-auto-closed": { role: "reporter", staff: false, recipientName: "วรรณา สุขประเสริฐ", types: ["auto_closed"], link,
    ticket: { ...ticket, step: "closed", expectedDoneOn: null },
    events: [{ type: "auto_closed", title: "ระบบปิดงานอัตโนมัติ", detail: "ผู้แจ้งไม่ได้ประเมินตรวจงานภายในเวลาที่กำหนด", by: "ระบบ", at }] },
  "10-admin-team-handled": { role: "admin", staff: true, recipientName: "ปวีณา ศรีสุข", types: ["created", "team_handled"], link,
    ticket: { ...staffTicket, step: "closed", expectedDoneOn: null, repairer: "" },
    events: [
      { type: "created", title: "แจ้งงาน", detail: "", by: "มาลี ทองดี", at },
      { type: "team_handled", title: "ทีมดำเนินการเอง", detail: "เช็ดน้ำที่พื้นและวางป้ายระวังลื่นแล้ว", by: "มาลี ทองดี", at }] },
  // CR-065: โยกงาน — the Admin on the other side only
  "11-transfer-requested": { role: "transfer", staff: true, recipientName: "ชไมพร รัตนพันธ์", types: ["transfer_requested"], link, ticket: staffTicket,
    events: [{ type: "transfer_requested", title: "โยกงาน", detail: "จาก ปวีณา ศรีสุข ให้ ชไมพร รัตนพันธ์ · เหตุผล: งานแอร์อยู่ในหมวดที่คุณดูแล", by: "ปวีณา ศรีสุข", at }] },
  "12-transfer-declined": { role: "transfer", staff: true, recipientName: "ปวีณา ศรีสุข", types: ["transfer_declined"], link, ticket: staffTicket,
    events: [{ type: "transfer_declined", title: "ไม่รับงาน", detail: "เหตุผล: หมวดนี้ไม่ได้อยู่ในความดูแลของฉัน", by: "ชไมพร รัตนพันธ์", at }] },
};
// CR-065 (settings BR-F27-4): Admin ผู้ดูแลหมวด added / removed
const categoryLink = "https://rmc.cipcloud.net/bambam/repair/admin/queue?category=6f1c2a90-4d1e-4b7a-9c55-0e2b7f3a1d01";
const extra: Record<string, RenderedEmail> = {
  "13-category-admin-added": renderCategoryAdminEmail({ change: "added", category: "ระบบปรับอากาศ", by: "ปวีณา ศรีสุข", at, admins: ["ชไมพร รัตนพันธ์", "ปวีณา ศรีสุข"], link: categoryLink }),
  "14-category-admin-removed": renderCategoryAdminEmail({ change: "removed", category: "ระบบปรับอากาศ", by: "ปวีณา ศรีสุข", at, admins: [], link: categoryLink }),
};

const preview = (html: string) => html.replace(/cid:([a-z0-9._-]+)@bambam/gi, (_, file) => `../public/email/${file}`);
const items: string[] = [];
for (const [name, mail] of [...Object.entries(samples).map(([n, v]) => [n, renderTicketEmail(v)] as const), ...Object.entries(extra)]) {
  writeFileSync(path.join(out, `${name}.html`), preview(mail.html));
  writeFileSync(path.join(out, `${name}.txt`), `Subject: ${mail.subject}\n\n${mail.text}\n`);
  items.push(`<li><a href="${name}.html">${name}</a> — ${mail.subject.replace(/</g, "&lt;")} · <a href="${name}.txt">text</a></li>`);
}
writeFileSync(path.join(out, "index.html"), `<!doctype html><meta charset="utf-8"><title>BAMBAM e-mail preview</title><h1>BAMBAM e-mail preview</h1><ul>${items.join("")}</ul>`);
console.log(`wrote ${items.length} samples to ${out}`);
