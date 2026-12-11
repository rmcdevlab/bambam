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
  { when: "รับเรื่อง + 1 วัน", title: "ยังไม่เริ่มดำเนินการเกิน 1 วัน", who: "ผู้แจ้งส่งฟอร์มแล้ว 24 ชม. ยังไม่มีใครกดเริ่มดำเนินการ ส่งถึง Admin ผู้ดูแลเคส วันละครั้งจนกว่าจะกดเริ่มดำเนินการ", icon: Hourglass, tone: "bg-muted text-muted-foreground", chip: "bg-muted text-foreground", zone: "นับจากวันรับเรื่อง", line: "border-dashed border-border" },
  { when: "T − 1", title: "ก่อนวันที่คาดว่าจะเสร็จ 1 วัน", who: "ส่งถึงช่างผู้รับผิดชอบ", icon: CalendarClock, tone: "bg-secondary text-primary", chip: "bg-secondary text-secondary-foreground", zone: "อยู่ใน SLA", line: "border-primary/40" },
  { when: "T", title: "วันที่คาดว่าจะเสร็จ", who: "ส่งถึงช่างผู้รับผิดชอบ ให้เร่งดำเนินการ", icon: Megaphone, tone: "bg-primary/10 text-primary", chip: "bg-primary text-primary-foreground", zone: null, line: "border-warning/50" },
  { when: "T + 1", title: "เกินกำหนด 1 วัน", who: "แจ้งเตือนช่าง Admin ผู้ดูแล และ CC เกินกำหนด SLA ของหมวดงาน", icon: TriangleAlert, tone: "bg-gold/15 text-warning", chip: "bg-gold/15 text-warning", zone: "เกิน SLA", line: "border-dashed border-priority-critical/40" },
  { when: "T + n", title: "เกินกำหนดต่อเนื่อง", who: "แจ้งเตือนช่าง Admin ผู้ดูแล และ CC เกินกำหนด SLA ทุกวันจนกว่าจะซ่อมเสร็จ", icon: RefreshCw, tone: "bg-priority-critical/10 text-priority-critical", chip: "bg-priority-critical/10 text-priority-critical", zone: null, line: "" },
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
      {/* Owner 2026-12-11: one timeline instead of cards — vertical on phones / tablets, horizontal from lg. The
          line between two steps says what lies between them: dashed grey = a different clock (from รับเรื่อง), blue =
          still within SLA, amber / dashed red = overdue, repeating daily. Zone labels sit above the first step of each. */}
      <div className="border-t p-5">
        <div aria-hidden className="mb-4 hidden grid-cols-5 gap-4 text-xs font-semibold lg:grid">
          <span className="border-b-2 border-dashed border-border pb-1.5 text-muted-foreground">นับจากวันรับเรื่อง</span>
          <span className="col-span-2 border-b-2 border-primary/40 pb-1.5 text-primary">อยู่ใน SLA · ถึงวันที่คาดว่าจะเสร็จ</span>
          <span className="col-span-2 border-b-2 border-priority-critical/40 pb-1.5 text-priority-critical">เกิน SLA · ส่งทุกวันจนซ่อมเสร็จ</span>
        </div>
        <ol className="grid lg:grid-cols-5 lg:gap-4" aria-label="เงื่อนไขการส่งอีเมลแจ้งเตือน SLA">
          {STEPS.map((s, i) => (
            <li key={s.when} className="relative flex gap-4 pb-6 last:pb-0 lg:flex-col lg:gap-3 lg:pb-0">
              {i < STEPS.length - 1 && (
                <span aria-hidden className={cn("absolute top-11 bottom-1 left-5 border-l-2 lg:top-5 lg:bottom-auto lg:left-12 lg:w-[calc(100%-2.5rem)] lg:border-t-2 lg:border-l-0", s.line)} />
              )}
              <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-full ring-4 ring-card", s.tone)}><s.icon className="size-4.5" aria-hidden /></span>
              <div className="min-w-0 flex-1 pt-0.5 lg:pt-0">
                {s.zone && <p className="mb-1.5 text-xs font-semibold text-muted-foreground lg:hidden">{s.zone}</p>}
                <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap", s.chip)}>{s.when}</span>
                <p className="mt-2 font-semibold">{s.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{s.who}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
