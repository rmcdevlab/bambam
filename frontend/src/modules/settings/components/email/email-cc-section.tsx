"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Copy, Plus, X } from "lucide-react";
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
// transfer mails never. One save bar for the whole list (CR-057 unsaved guard), like the recipients table above.

const MAX_CC = 10;
const EMAIL = /^[^\s@,;<>()"']+@[^\s@,;<>()"']+\.[^\s@,;<>()"']+$/;
type Draft = Record<string, string[]>;
const listOf = (cc: EmailCc): Draft => Object.fromEntries(cc.categories.map((c) => [c.id, [...c.emails]]));
const sameList = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((x, i) => x === b[i]);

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

  const changed = cc ? cc.categories.filter((c) => !sameList(draft[c.id], c.emails)).map((c) => c.id) : [];
  const dirty = changed.length > 0;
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
    try {
      const out = await saveEmailCc({ byCategory: Object.fromEntries(changed.map((id) => [id, draft[id] ?? []])), updatedAt: cc.updatedAt });
      setCc(out); setDraft(listOf(out));
      toast.success("บันทึกสำเนาอีเมลแล้ว");
    } catch (err) {
      toast.error(errorCode(err) === "VERSION_CONFLICT" ? "ข้อมูลนี้ถูกแก้โดยผู้ใช้อื่น โหลดข้อมูลล่าสุดแล้ว" : GENERIC_ERROR);
      if (errorCode(err) === "VERSION_CONFLICT") setRevision((r) => r + 1);
    } finally { setSaving(false); }
  }

  const total = Object.values(draft).reduce((n, l) => n + l.length, 0);
  return (
    <section className={panelClass} aria-labelledby="email-cc-title">
      <div className="flex items-start gap-4 p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Copy className="size-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 id="email-cc-title" className="text-base font-semibold">สำเนาอีเมล (CC) ตามหมวดงาน</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            อีเมลของงานในหมวดนั้นจะส่งสำเนาถึงที่อยู่เหล่านี้ด้วย ครั้งละหนึ่งฉบับต่อรายการ (แนบไปกับฉบับของ Admin ผู้ดูแล) · ใส่อีเมลนอกระบบได้ · ไม่ส่งสำเนาเรื่องโยกงาน · หมวดละไม่เกิน {MAX_CC} ที่อยู่
          </p>
          {cc.updatedBy && cc.updatedAt && (
            <p className="mt-2 text-xs text-muted-foreground">เปลี่ยนล่าสุดโดย {cc.updatedBy.name} · {formatDateTime(cc.updatedAt)}</p>
          )}
        </div>
      </div>

      {cc.categories.length === 0
        ? <p className="border-t p-5 text-sm text-muted-foreground">ยังไม่มีหมวดงาน เพิ่มหมวดงานได้ที่หน้าหมวดงานและอาการ</p>
        : <ul className="divide-y border-t" aria-label="สำเนาอีเมลแต่ละหมวดงาน">
          {cc.categories.map((c) => (
            <CategoryRow key={c.id} name={c.name} inactive={!c.isActive} emails={draft[c.id] ?? []} edited={changed.includes(c.id)}
              onChange={(emails) => setDraft((d) => ({ ...d, [c.id]: emails }))} />
          ))}
        </ul>}

      <div className="flex flex-col-reverse gap-2 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground" aria-live="polite">{total ? `สำเนารวม ${total} ที่อยู่` : "ยังไม่มีหมวดไหนส่งสำเนา"}{dirty && ` · แก้ไข ${changed.length} หมวด ยังไม่บันทึก`}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" className="h-11" disabled={!dirty || saving} onClick={() => setDraft(listOf(cc))}>ยกเลิก</Button>
          <Button type="button" className="h-11" disabled={!dirty || saving} onClick={save}>{saving ? "กำลังบันทึก…" : "บันทึก"}</Button>
        </div>
      </div>
    </section>
  );
}

function CategoryRow({ name, inactive, emails, edited, onChange }: { name: string; inactive: boolean; emails: string[]; edited: boolean; onChange: (emails: string[]) => void }) {
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState("");
  const id = `cc-${name.replace(/\s+/g, "-")}`;
  function add() {
    const parts = value.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const bad = parts.find((p) => !EMAIL.test(p));
    if (bad) { setProblem(`“${bad}” ไม่ใช่อีเมลที่ถูกต้อง`); return; }
    const next = [...emails];
    for (const p of parts) if (!next.some((e) => e.toLowerCase() === p.toLowerCase())) next.push(p);
    if (next.length > MAX_CC) { setProblem(`ใส่ได้ไม่เกิน ${MAX_CC} ที่อยู่ต่อหมวด`); return; }
    onChange(next); setValue(""); setProblem("");
  }
  return (
    <li className="grid gap-3 px-5 py-4 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6" data-category={name}>
      <div className="min-w-0">
        <p id={`${id}-label`} className={cn("font-semibold wrap-break-word", inactive && "text-muted-foreground")}>{name}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {inactive ? "ปิดใช้งานอยู่ · " : ""}{emails.length ? `สำเนา ${emails.length} ที่อยู่` : "ไม่ส่งสำเนา"}{edited && <span className="font-medium text-primary"> · แก้ไขแล้ว</span>}
        </p>
      </div>
      <div className="min-w-0 space-y-2">
        {emails.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label={`สำเนาของ ${name}`}>
            {emails.map((e) => (
              <li key={e} className="inline-flex max-w-full items-center gap-1 rounded-md border bg-secondary/50 py-0.5 pr-0.5 pl-2.5 text-sm">
                <span className="truncate">{e}</span>
                <button type="button" onClick={() => onChange(emails.filter((x) => x !== e))} aria-label={`นำ ${e} ออกจากสำเนาของ ${name}`}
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
          <Button type="button" variant="outline" className="h-11 shrink-0" onClick={add} disabled={!value.trim()} aria-label={`เพิ่มสำเนาให้ ${name}`}>
            <Plus aria-hidden />เพิ่ม
          </Button>
        </div>
        {problem && <p id={`${id}-error`} role="alert" className="flex items-start gap-1 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{problem}</p>}
      </div>
    </li>
  );
}
