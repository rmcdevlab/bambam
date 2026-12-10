import { CalendarClock, Hourglass, Megaphone, RefreshCw, Timer, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { panelClass } from "../settings-ui";

// repair CR-076 (owner 2026-12-09): the SLA reminder conditions, read-only (nothing to set). SLA = the expected date the
// technician sets on each job (T). Linked from แดชบอร์ด (`/settings/email#sla-reminder`). The rules live in
// `server/repair/sla.ts`; keep the two in step. The first card (owner 2026-12-09) is the CR-072 "not started in 24 h"
// reminder (`notifyAssessReminder`, settings row `assess_reminder` in the table below), shown here so the whole sequence
// reads in one place; CR-077: it repeats daily until started. The notes list under the cards was removed (owner 2026-12-09).

export const SLA_REMINDER_ID = "sla-reminder";

const STEPS = [
  { when: "รับเรื่อง + 1 วัน", title: "ยังไม่เริ่มดำเนินการเกิน 1 วัน", who: "ผู้แจ้งส่งฟอร์มแล้ว 24 ชม. ยังไม่มีใครกดเริ่มดำเนินการ ส่งถึง Admin ผู้ดูแลเคส วันละครั้งจนกว่าจะกดเริ่มดำเนินการ", icon: Hourglass, tone: "bg-muted text-muted-foreground", chip: "bg-muted text-foreground" },
  { when: "T − 1", title: "ก่อนวันที่คาดว่าจะเสร็จ 1 วัน", who: "ส่งถึงช่างผู้รับผิดชอบ", icon: CalendarClock, tone: "bg-secondary text-primary", chip: "bg-secondary text-secondary-foreground" },
  { when: "T", title: "วันที่คาดว่าจะเสร็จ", who: "ส่งถึงช่างผู้รับผิดชอบ ให้เร่งดำเนินการ", icon: Megaphone, tone: "bg-primary/10 text-primary", chip: "bg-primary text-primary-foreground" },
  { when: "T + 1", title: "เกินกำหนด 1 วัน", who: "แจ้งเตือนช่าง Admin ผู้ดูแล และ CC เกินกำหนด SLA ของหมวดงาน", icon: TriangleAlert, tone: "bg-gold/15 text-warning", chip: "bg-gold/15 text-warning" },
  { when: "T + n", title: "เกินกำหนดต่อเนื่อง", who: "แจ้งเตือนช่าง Admin ผู้ดูแล และ CC เกินกำหนด SLA ทุกวันจนกว่าจะซ่อมเสร็จ", icon: RefreshCw, tone: "bg-priority-critical/10 text-priority-critical", chip: "bg-priority-critical/10 text-priority-critical" },
] as const;

export function SlaReminderSection() {
  return (
    <section id={SLA_REMINDER_ID} className={cn(panelClass, "scroll-mt-24")} aria-labelledby="sla-reminder-title">
      <div className="flex items-start gap-4 p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Timer className="size-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 id="sla-reminder-title" className="text-base font-semibold">แจ้งเตือนตาม SLA (วันที่คาดว่าจะเสร็จ)</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            SLA = วันที่คาดว่าจะเสร็จที่ช่างกำหนดในแต่ละงาน (T) · ซ่อมเสร็จภายในวันนั้นถือว่าอยู่ใน SLA · ขั้น T − 1 ถึง T + n ส่งทุกวันเวลา 09.00 น.
          </p>
        </div>
      </div>
      <ol className="grid gap-3 border-t p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" aria-label="เงื่อนไขการส่งอีเมลแจ้งเตือน SLA">
        {STEPS.map((s) => (
          <li key={s.when} className="flex flex-col gap-2 rounded-xl border p-4">
            <div className="flex items-center gap-2">
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", s.tone)}><s.icon className="size-4.5" aria-hidden /></span>
              <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap", s.chip)}>{s.when}</span>
            </div>
            <p className="font-semibold">{s.title}</p>
            <p className="text-sm text-muted-foreground">{s.who}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
