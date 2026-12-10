"use client";

import { useEffect, useState } from "react";
import { AlertCircle, AlarmClock, Copy, Mail, Plus, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/shared/states";
import { useUnsavedGuard } from "@/components/shared/use-unsaved-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getEmailCc, saveEmailCc } from "../../api";
import type { EmailCc } from "../../types";
import { errorCode, GENERIC_ERROR, panelClass } from "../settings-ui";

// repair CR-072 (3): สำเนาอีเมล (CC) ตามหมวดงาน. Each category has 0–10 copy addresses (anyone, also outside BAMBAM).
// Every ticket e-mail of that category carries them once per action (on the Admin's message), the 24 h reminder too;
// transfer mails never. CR-084 (owner 2026-12-10): a second list per category for the SLA reminder from T + 1 / T + n
// (เกินกำหนด) — separate from the ticket-mail CC. One save bar for both lists (CR-057 unsaved guard).

const MAX_CC = 10;
const EMAIL = /^[^\s@,;<>()"']+@[^\s@,;<>()"']+\.[^\s@,;<>()"']+$/;
type List = "ticket" | "sla";
type Draft = Record<string, Record<List, string[]>>;
const LISTS: { key: List; title: string; hint: string; icon: LucideIcon }[] = [
  { key: "ticket", title: "CC ทุกอีเมลของงาน", hint: "ทุกครั้งที่งานมีความเคลื่อนไหว", icon: Mail },
  { key: "sla", title: "CC แจ้งเตือนเกินกำหนด SLA", hint: "สรุป 09.00 น. ตั้งแต่ T+1 ทุกวันจนซ่อมเสร็จ", icon: AlarmClock },
];
const listOf = (cc: EmailCc): Draft => Object.fromEntries(cc.categories.map((c) => [c.id, { ticket: [...c.emails], sla: [...c.slaEmails] }]));
const sameList = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((x, i) => x === b[i]);
const saved = (c: EmailCc["categories"][number], list: List) => (list === "ticket" ? c.emails : c.slaEmails);

export function EmailCcSection() {
  const [cc, setCc] = useState<EmailCc>();
  const [draft, setDraft] = useState<Draft>({});
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getEmailCc().then(
      (r) => { if (active) { setCc(r); setDraft(listOf(r)); setError(undefined); } },
      (err: unknown) => { if (active) setError(err); },
    );
    return () => { active = false; };
  }, [revision]);

  const changedIn = (list: List) => (cc ? cc.categories.filter((c) => !sameList(draft[c.id]?.[list], saved(c, list))).map((c) => c.id) : []);
  const changed = { ticket: changedIn("ticket"), sla: changedIn("sla") };
  const edited = new Set([...changed.ticket, ...changed.sla]);
  const dirty = edited.size > 0;
  useUnsavedGuard(dirty);

  if (error) return <section className={panelClass}><ErrorState onRetry={() => setRevision((r) => r + 1)} /></section>;
  if (!cc) return (
    <section className={cn(panelClass, "space-y-3 p-5")} aria-busy="true" aria-label="กำลังโหลดสำเนาอีเมล">
      <Skeleton className="h-6 w-1/3" /><Skeleton className="h-5 w-2/3" /><Skeleton className="h-28 w-full" />
    </section>
  );

  async function save() {
    if (!cc) return;
    setSaving(true);
    const pick = (list: List) => (changed[list].length ? Object.fromEntries(changed[list].map((id) => [id, draft[id]?.[list] ?? []])) : undefined);
    try {
      const out = await saveEmailCc({ byCategory: pick("ticket"), slaByCategory: pick("sla"), updatedAt: cc.updatedAt });
      setCc(out); setDraft(listOf(out));
      toast.success("บันทึกสำเนาอีเมลแล้ว");
    } catch (err) {
      toast.error(errorCode(err) === "VERSION_CONFLICT" ? "ข้อมูลนี้ถูกแก้โดยผู้ใช้อื่น โหลดข้อมูลล่าสุดแล้ว" : GENERIC_ERROR);
      if (errorCode(err) === "VERSION_CONFLICT") setRevision((r) => r + 1);
    } finally { setSaving(false); }
  }

  const count = (list: List) => Object.values(draft).reduce((n, l) => n + l[list].length, 0);
  const totals = [count("ticket") && `ทุกอีเมล ${count("ticket")} ที่อยู่`, count("sla") && `เกินกำหนด SLA ${count("sla")} ที่อยู่`].filter(Boolean).join(" · ");
  return (
    <section className={panelClass} aria-labelledby="email-cc-title">
      <div className="flex items-start gap-4 p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Copy className="size-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 id="email-cc-title" className="text-base font-semibold">สำเนาอีเมล (CC) ตามหมวดงาน</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            แต่ละหมวดตั้งสำเนาได้ 2 ชุดแยกกัน · ใส่อีเมลนอกระบบได้ · ชุดละไม่เกิน {MAX_CC} ที่อยู่
          </p>
          <ul className="mt-2.5 grid gap-1.5 text-sm text-muted-foreground sm:grid-cols-2 sm:gap-4">
            <li className="flex gap-2"><Mail className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <span><b className="font-semibold text-foreground">ทุกอีเมลของงาน</b> — ส่งสำเนาครั้งละหนึ่งฉบับต่อรายการ (แนบกับฉบับของ Admin ผู้ดูแล) ไม่รวมเรื่องโยกงาน</span></li>
            <li className="flex gap-2"><AlarmClock className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <span><b className="font-semibold text-foreground">เกินกำหนด SLA</b> — อีเมลสรุปงานที่เลยวันที่คาดว่าจะเสร็จ (T+1, T+n) ทุกวัน 09.00 น.</span></li>
          </ul>
          {cc.updatedBy && cc.updatedAt && (
            <p className="mt-2 text-xs text-muted-foreground">เปลี่ยนล่าสุดโดย {cc.updatedBy.name} · {formatDateTime(cc.updatedAt)}</p>
          )}
        </div>
      </div>

      {cc.categories.length === 0
        ? <p className="border-t p-5 text-sm text-muted-foreground">ยังไม่มีหมวดงาน เพิ่มหมวดงานได้ที่หน้าหมวดงานและอาการ</p>
        : <ul className="divide-y border-t" aria-label="สำเนาอีเมลแต่ละหมวดงาน">
          {cc.categories.map((c) => {
            const lists = draft[c.id] ?? { ticket: [], sla: [] };
            return <li key={c.id} className="grid gap-3 px-5 py-4 xl:grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)] xl:gap-6" data-category={c.name}>
              <div className="min-w-0">
                <p className={cn("font-semibold wrap-break-word", !c.isActive && "text-muted-foreground")}>{c.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {!c.isActive ? "ปิดใช้งานอยู่ · " : ""}{lists.ticket.length || lists.sla.length ? `สำเนา ${lists.ticket.length} + ${lists.sla.length} ที่อยู่` : "ไม่ส่งสำเนา"}
                  {edited.has(c.id) && <span className="font-medium text-primary"> · แก้ไขแล้ว</span>}
                </p>
              </div>
              {LISTS.map((l) => (
                <ListEditor key={l.key} list={l} category={c.name} emails={lists[l.key]}
                  onChange={(emails) => setDraft((d) => ({ ...d, [c.id]: { ...(d[c.id] ?? { ticket: [], sla: [] }), [l.key]: emails } }))} />
              ))}
            </li>;
          })}
        </ul>}

      <div className="flex flex-col-reverse gap-2 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground" aria-live="polite">{totals ? `สำเนารวม · ${totals}` : "ยังไม่มีหมวดไหนส่งสำเนา"}{dirty && ` · แก้ไข ${edited.size} หมวด ยังไม่บันทึก`}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" className="h-11" disabled={!dirty || saving} onClick={() => setDraft(listOf(cc))}>ยกเลิก</Button>
          <Button type="button" className="h-11" disabled={!dirty || saving} onClick={save}>{saving ? "กำลังบันทึก…" : "บันทึก"}</Button>
        </div>
      </div>
    </section>
  );
}

/** One CC list of one category: chips + add box. */
function ListEditor({ list, category, emails, onChange }: { list: (typeof LISTS)[number]; category: string; emails: string[]; onChange: (emails: string[]) => void }) {
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState("");
  const id = `cc-${list.key}-${category.replace(/\s+/g, "-")}`;
  const Icon = list.icon;
  const label = `${list.title} ของ ${category}`;
  function add() {
    const parts = value.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const bad = parts.find((p) => !EMAIL.test(p));
    if (bad) { setProblem(`“${bad}” ไม่ใช่อีเมลที่ถูกต้อง`); return; }
    const next = [...emails];
    for (const p of parts) if (!next.some((e) => e.toLowerCase() === p.toLowerCase())) next.push(p);
    if (next.length > MAX_CC) { setProblem(`ใส่ได้ไม่เกิน ${MAX_CC} ที่อยู่ต่อชุด`); return; }
    onChange(next); setValue(""); setProblem("");
  }
  return (
    <div className={cn("min-w-0 space-y-2 rounded-lg border p-3", list.key === "sla" ? "border-destructive/20 bg-destructive/3" : "bg-muted/25")} data-list={list.key}>
      <div className="flex items-start gap-2">
        <Icon className={cn("mt-0.5 size-4 shrink-0", list.key === "sla" ? "text-destructive" : "text-primary")} aria-hidden />
        <div className="min-w-0">
          <p id={`${id}-label`} className="text-sm leading-5 font-semibold">{list.title}<span className="sr-only"> ของ {category}</span></p>
          <p className="text-xs leading-4.5 text-muted-foreground">{list.hint}</p>
        </div>
      </div>
      {emails.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={label}>
          {emails.map((e) => (
            <li key={e} className="inline-flex max-w-full items-center gap-1 rounded-md border bg-card py-0.5 pr-0.5 pl-2.5 text-sm">
              <span className="truncate">{e}</span>
              <button type="button" onClick={() => onChange(emails.filter((x) => x !== e))} aria-label={`นำ ${e} ออกจาก${label}`}
                className="grid size-8 shrink-0 place-items-center rounded-sm text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input id={id} type="email" inputMode="email" autoComplete="off" value={value} placeholder="เพิ่มอีเมล เช่น manager@cpac.co.th"
          onChange={(e) => { setValue(e.target.value); setProblem(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          aria-labelledby={`${id}-label`} aria-invalid={!!problem} aria-describedby={problem ? `${id}-error` : undefined}
          disabled={emails.length >= MAX_CC} className="h-11 min-w-0 flex-1 rounded-sm bg-card text-base sm:text-sm" />
        <Button type="button" variant="outline" className="h-11 shrink-0" onClick={add} disabled={!value.trim()} aria-label={`เพิ่ม${label}`}>
          <Plus aria-hidden />เพิ่ม
        </Button>
      </div>
      {problem && <p id={`${id}-error`} role="alert" className="flex items-start gap-1 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{problem}</p>}
    </div>
  );
}
