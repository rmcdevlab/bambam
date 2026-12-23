import { CalendarClock, CalendarSearch, ChevronRight, Hourglass, Megaphone, RefreshCw, Timer, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { panelClass } from "../settings-ui";

// repair CR-076 (owner 2026-12-09): the SLA reminder conditions, read-only (nothing to set). SLA = the expected date the
// technician sets on each job (T). Linked from แดชบอร์ด (`/settings/email#sla-reminder`). The rules live in
// `server/repair/sla.ts`; keep the two in step. The first card (owner 2026-12-09) is the CR-072 "not started in 24 h"
// reminder (`notifyAssessReminder`, settings row `assess_reminder` in the table below), shown here so the whole sequence
// reads in one place; CR-077: it repeats daily until started. The notes list under the cards was removed (owner 2026-12-09).
// Owner 2026-12-21: the second step is the CR-093 รอประเมินงาน reminder (`server/repair/date-reminder.ts`, settings row
// `date_reminder`): started but no expected date yet → Monday / Thursday 09:00 until the technician sets T.
// repair CR-095 (owner 2026-12-23): SLA has two stages — รับเคส within 24 working hours (the first card is now that
// breach, to the technician + Admin ผู้ดูแล, CC the SLA list) and finished by T. Working days only (holiday calendar,
// settings ปฏิทินวันหยุด); no SLA mail on a non-working day.

export const SLA_REMINDER_ID = "sla-reminder";

// Owner 2026-12-21: the timeline reads as time around T, so past / present / future are clear at a glance.
// Before T (past): solid grey line, filled grey dots. T (present): the one filled blue dot, with a halo.
// After T (future): dashed line, outlined dots, and a tail with an arrow because it repeats until the job is done.
// Shape (solid / filled vs dashed / outlined) carries the meaning as well as colour.
type Phase = "past" | "present" | "future";

const PHASES: Record<Phase, { label: string; text: string; bar: string; span: string }> = {
  past: { label: "ก่อนถึงกำหนด", text: "text-muted-foreground", bar: "border-solid border-muted-foreground/40", span: "col-span-3" },
  present: { label: "ถึงกำหนด", text: "text-primary", bar: "border-solid border-primary", span: "" },
  future: { label: "เลยกำหนด · เกิน SLA", text: "text-priority-critical", bar: "border-dashed border-priority-critical/50", span: "col-span-2" },
};
const PHASE_ORDER: Phase[] = ["past", "present", "future"];

const PAST_DOT = "bg-muted text-muted-foreground";
const PAST_CHIP = "bg-muted text-foreground";
const PAST_LINE = "border-solid border-muted-foreground/30";

// `line` = the connector from this step to the next one (the last step's is its "continues" tail).
const STEPS: { phase: Phase; when: string; title: string; who: string; icon: typeof Timer; dot: string; chip: string; line: string }[] = [
  { phase: "past", when: "รับเคส + 24 ชม. ทำการ", title: "ไม่ผ่าน SLA ขั้นรับเคส", who: "แจ้งงานแล้ว 24 ชม. ทำการ ยังไม่มีใครกดเริ่มดำเนินการ ส่งถึง Admin ผู้ดูแลและช่างที่ได้รับมอบหมาย CC เกินกำหนด SLA ของหมวดงาน ทุก 24 ชม. ทำการจนกว่าจะกดเริ่มดำเนินการ", icon: Hourglass, dot: "border-2 border-dashed border-warning/70 bg-card text-warning", chip: "bg-gold/15 text-warning", line: PAST_LINE },
  { phase: "past", when: "ทุกจันทร์ · พฤหัส", title: "รอประเมินงาน", who: "เริ่มดำเนินการแล้วแต่ยังไม่ระบุวันที่คาดว่าจะเสร็จ ส่งถึงช่างผู้รับผิดชอบ CC Admin ผู้ดูแล (งานที่ไม่มีช่างในระบบส่งถึง Admin ผู้ดูแล) ทุกวันจันทร์และพฤหัสบดี (เว้นวันหยุด) จนกว่าจะระบุวัน", icon: CalendarSearch, dot: PAST_DOT, chip: PAST_CHIP, line: PAST_LINE },
  { phase: "past", when: "T − 1", title: "ก่อนวันที่คาดว่าจะเสร็จ 1 วันทำการ", who: "ส่งถึงช่างผู้รับผิดชอบ", icon: CalendarClock, dot: PAST_DOT, chip: PAST_CHIP, line: "border-solid border-primary/50" },
  { phase: "present", when: "T", title: "วันที่คาดว่าจะเสร็จ", who: "ส่งถึงช่างผู้รับผิดชอบ ให้เร่งดำเนินการ", icon: Megaphone, dot: "bg-primary text-primary-foreground outline-2 outline-offset-4 outline-primary/30", chip: "bg-primary text-primary-foreground", line: "border-dashed border-warning/60" },
  { phase: "future", when: "T + 1", title: "เกินกำหนด 1 วันทำการ", who: "แจ้งเตือนช่าง Admin ผู้ดูแล และ CC เกินกำหนด SLA ของหมวดงาน", icon: TriangleAlert, dot: "border-2 border-dashed border-warning/70 bg-card text-warning", chip: "bg-gold/15 text-warning", line: "border-dashed border-priority-critical/40" },
  { phase: "future", when: "T + n", title: "เกินกำหนดต่อเนื่อง", who: "แจ้งเตือนช่าง Admin ผู้ดูแล และ CC เกินกำหนด SLA ทุกวันทำการจนกว่าจะซ่อมเสร็จ", icon: RefreshCw, dot: "border-2 border-dashed border-priority-critical/50 bg-card text-priority-critical", chip: "bg-priority-critical/10 text-priority-critical", line: "border-dashed border-priority-critical/40" },
];

export function SlaReminderSection() {
  return (
    <section id={SLA_REMINDER_ID} className={cn(panelClass, "scroll-mt-24")} aria-labelledby="sla-reminder-title">
      <div className="flex items-start gap-4 p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Timer className="size-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 id="sla-reminder-title" className="text-base font-semibold">แจ้งเตือนตาม SLA (รับเคส และวันที่คาดว่าจะเสร็จ)</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            SLA มี 2 ขั้น: <b className="font-semibold text-foreground">รับเคส</b> = กดเริ่มดำเนินการภายใน 24 ชม. ทำการหลังแจ้ง ·{" "}
            <b className="font-semibold text-foreground">ซ่อมเสร็จ</b> ภายในวันที่คาดว่าจะเสร็จที่ช่างกำหนด (T) · ขั้น T − 1 ถึง T + n ส่งทุกวันทำการเวลา 09.00 น.
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            นับเฉพาะวันจันทร์–ศุกร์ที่ไม่ใช่วันหยุดใน <Link href="/settings/holidays" className="font-medium text-primary underline-offset-4 hover:underline">ปฏิทินวันหยุด</Link> · ไม่ส่งอีเมลแจ้งเตือน SLA ในวันหยุด
          </p>
        </div>
      </div>
      {/* Vertical below xl (time runs down), horizontal from xl (time runs right): six columns need the xl width.
          Phase labels: a header row on xl, above the first step of each phase below xl; screen readers get them from
          the sr-only text per step. */}
      <div className="border-t p-5">
        <div aria-hidden className="mb-4 hidden grid-cols-6 gap-4 text-xs font-semibold xl:grid">
          {PHASE_ORDER.map((p) => (
            <span key={p} className={cn("border-b-2 pb-1.5", PHASES[p].span, PHASES[p].text, PHASES[p].bar)}>{PHASES[p].label}</span>
          ))}
        </div>
        <ol className="grid xl:grid-cols-6 xl:gap-4" aria-label="เงื่อนไขการส่งอีเมลแจ้งเตือน SLA">
          {STEPS.map((s, i) => {
            const last = i === STEPS.length - 1;
            const firstOfPhase = i === 0 || STEPS[i - 1].phase !== s.phase;
            return (
              <li key={s.when} className="relative flex gap-4 pb-6 last:pb-0 xl:flex-col xl:gap-3 xl:pb-0">
                {last ? (
                  <>
                    <span aria-hidden className={cn("absolute top-11 left-5 h-5 border-l-2 xl:top-5 xl:left-12 xl:h-0 xl:w-10 xl:border-t-2 xl:border-l-0", s.line)} />
                    <ChevronRight aria-hidden className="absolute top-15 left-3 size-4 rotate-90 text-priority-critical/60 xl:top-3 xl:left-21 xl:rotate-0" />
                  </>
                ) : (
                  <span aria-hidden className={cn("absolute top-11 bottom-1 left-5 border-l-2 xl:top-5 xl:bottom-auto xl:left-12 xl:w-[calc(100%-2.5rem)] xl:border-t-2 xl:border-l-0", s.line)} />
                )}
                <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-full ring-4 ring-card", s.dot)}><s.icon className="size-4.5" aria-hidden /></span>
                <div className="min-w-0 flex-1 pt-0.5 xl:pt-0">
                  {firstOfPhase && <p aria-hidden className={cn("mb-1.5 text-xs font-semibold xl:hidden", PHASES[s.phase].text)}>{PHASES[s.phase].label}</p>}
                  <span className="sr-only">{PHASES[s.phase].label}: </span>
                  <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap", s.chip)}>{s.when}</span>
                  <p className="mt-2 font-semibold">{s.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{s.who}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
