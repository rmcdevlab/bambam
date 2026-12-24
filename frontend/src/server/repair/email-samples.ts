// repair CR-067: one sample e-mail per row × column of the settings matrix (ตั้งค่างานซ่อม → อีเมลแจ้งเตือน →
// ดูตัวอย่างอีเมล). Pure: rendered with the same template as the real mail, from made-up data (no database).
import type { EmailGroup, EmailRelationship, NoOwnerFallback } from "@/lib/repair-email-rules";
import { renderCategoryAdminEmail, renderDateReminderEmail, renderTicketEmail, type EmailEvent, type EmailRole, type RenderedEmail, type TicketEmailView } from "./email-template";

const link = "https://rmc.cipcloud.net/bambam/repair/tickets/00000000-0000-0000-0000-000000000000";
const at = "1 ธ.ค. 2569 13:45 น.";
const REPORTER = "วรรณา สุขประเสริฐ", TECH = "ธนากร พึ่งบุญ", ADMIN = "ปวีณา ศรีสุข", ADMIN2 = "ชไมพร รัตนพันธ์";

type Sample = { types: string[]; events: EmailEvent[]; step: TicketEmailView["ticket"]["step"]; expected: string | null; repairer: boolean };
const ev = (type: string, title: string, detail: string, by: string): EmailEvent => ({ type, title, detail, by, at });

const SAMPLES: Record<Exclude<EmailGroup, "category_admin" | "date_reminder">, Sample> = {
  created: { types: ["created"], step: "awaiting_assessment", expected: null, repairer: false,
    events: [ev("created", "แจ้งงาน", "น้ำหยดใส่โต๊ะประชุม เริ่มตั้งแต่เช้า แอร์เปิดแล้วลมไม่เย็น", REPORTER)] },
  assess_reminder: { types: ["assess_reminder"], step: "awaiting_assessment", expected: null, repairer: false, // CR-072
    events: [ev("assess_reminder", "ไม่ผ่าน SLA ขั้นรับเคส · ยังไม่มีผู้รับเคสภายใน 24 ชม. ทำการ", "แจ้งเมื่อ 30 พ.ย. 2569 13:40 น. · ครบกำหนดรับเคส 1 ธ.ค. 2569 13:40 น. · ยังไม่มีผู้กำหนดวันที่คาดว่าจะเสร็จและผู้ดำเนินการซ่อม", "ระบบ")] },
  subscribed: { types: ["subscribed"], step: "awaiting_assessment", expected: null, repairer: false,
    events: [ev("subscribed", "มีผู้ติดตามเพิ่ม", "กิตติพัฒน์ แสงทอง แจ้งเรื่องเดียวกันและติดตามงานนี้", "กิตติพัฒน์ แสงทอง")] },
  schedule: { types: ["assessed"], step: "in_repair", expected: "3 ธ.ค. 2569", repairer: true,
    events: [ev("assessed", "เริ่มดำเนินการ", "คาดว่าจะเสร็จ 3 ธ.ค. 2569 · ช่างของบริษัท", TECH)] },
  repairer: { types: ["repairer_changed"], step: "in_repair", expected: "8 ธ.ค. 2569", repairer: true,
    events: [ev("repairer_changed", "เปลี่ยนผู้ซ่อม", "จาก ช่างของบริษัท เป็น จัดหาผ่าน CPO · เหตุผล: ต้องสั่งอะไหล่", TECH)] },
  progress: { types: ["progress_updated"], step: "in_repair", expected: "3 ธ.ค. 2569", repairer: true,
    events: [ev("progress_updated", "อัปเดตความคืบหน้า", "สั่งอะไหล่คอมเพรสเซอร์แล้ว คาดว่าของถึงวันพฤหัส ระหว่างนี้เปิดพัดลมสำรองไว้ที่มุมห้อง", TECH)] },
  resolved: { types: ["resolved"], step: "awaiting_rating", expected: null, repairer: true,
    events: [ev("resolved", "ช่างบันทึกผลซ่อม", "ล้างแผงคอยล์เย็น เปลี่ยนท่อน้ำทิ้งที่อุดตัน ทดสอบเปิด 30 นาที เย็นปกติ", TECH)] },
  sent_back: { types: ["sent_back"], step: "reworking", expected: "3 ธ.ค. 2569", repairer: true,
    events: [ev("sent_back", "ผู้แจ้งส่งกลับให้แก้", "ยังมีน้ำหยดตอนเปิดแอร์เกิน 1 ชั่วโมง", REPORTER)] },
  closed: { types: ["confirmed"], step: "closed", expected: null, repairer: true,
    events: [ev("confirmed", "ประเมินความพึงพอใจและปิดงาน", "5/5 · ยอดเยี่ยม · ซ่อมเรียบร้อย ช่างอธิบายวิธีดูแลได้ชัดเจน", REPORTER)] },
  transfer: { types: ["transfer_requested"], step: "in_repair", expected: "3 ธ.ค. 2569", repairer: true,
    events: [ev("transfer_requested", "โยกงาน", `จาก ${ADMIN} ให้ ${ADMIN2} · เหตุผล: งานแอร์อยู่ในหมวดที่คุณดูแล`, ADMIN)] },
};

const RECIPIENT: Record<EmailRelationship, string> = { reporter: REPORTER, subscriber: "กิตติพัฒน์ แสงทอง", technician: TECH, admin: ADMIN2 };

export function sampleEmail(group: EmailGroup, relationship: EmailRelationship, noOwnerFallback: NoOwnerFallback = "all_admins"): RenderedEmail {
  if (group === "category_admin")
    return renderCategoryAdminEmail({ change: "added", category: "ระบบปรับอากาศ", by: ADMIN, at, admins: [ADMIN2, ADMIN], noOwnerFallback,
      link: "https://rmc.cipcloud.net/bambam/repair/admin/queue" });
  if (group === "date_reminder") // CR-093
    return renderDateReminderEmail({ dateLabel: "21 ธ.ค. 2569", recipientName: RECIPIENT[relationship], responsible: relationship === "technician", link: "https://rmc.cipcloud.net/bambam/",
      items: [{ id: "0", no: "RP-2569-000042", title: "แอร์ไม่เย็น · มีน้ำหยด", category: "ระบบปรับอากาศ", place: "อาคาร 1 · ชั้น 4 · อ.1 ห้อง 401", priority: "สูง",
        startedOn: "16 ธ.ค. 2569", status: "รอประเมินงาน 5 วัน", repairer: `ช่างของบริษัท (${TECH})`, link }] });
  const s = SAMPLES[group], staff = relationship === "technician" || relationship === "admin";
  const role: EmailRole = group === "transfer" ? "transfer" : relationship;
  return renderTicketEmail({
    role, staff, recipientName: RECIPIENT[relationship], types: s.types, events: s.events, link,
    ticket: {
      no: "RP-2569-000042", title: "แอร์ไม่เย็น · มีน้ำหยด", category: "ระบบปรับอากาศ", place: "อาคาร 1 · ชั้น 4 · อ.1 ห้อง 401 · ใกล้หน้าต่าง",
      step: s.step, expectedDoneOn: s.expected, reporter: `${REPORTER} · ฝ่ายบัญชี`,
      repairer: s.repairer ? (staff ? `ช่างของบริษัท (${TECH})` : "ช่างของบริษัท") : "", priority: staff ? "สูง" : null,
    },
  });
}
