"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, Lock, Mail, Minus } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/shared/states";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { useIsDesktop } from "@/components/shared/use-media-query";
import { useUnsavedGuard } from "@/components/shared/use-unsaved-guard";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { appPath } from "@/lib/app-path";
import { formatDateTime } from "@/lib/format";
import {
  EMAIL_GROUP_SPEC, EMAIL_GROUPS, EMAIL_RELATIONSHIPS, OPTION_CELLS, RELATIONSHIP_TEXT, cellKey, defaultEmailRules,
  type EmailCell, type EmailGroup, type EmailRelationship, type NoOwnerFallback,
} from "@/lib/repair-email-rules";
import { cn } from "@/lib/utils";
import { getEmailPreview, getEmailRules, saveEmailRules } from "../../api";
import type { EmailPreview, EmailRules } from "../../types";
import { ConfirmDialog, type Confirm } from "../confirm-dialog";
import { errorCode, GENERIC_ERROR, panelClass } from "../settings-ui";

// repair CR-067: อีเมลแจ้งเตือน (CR-072: its own settings page, settings/email). Rows = action groups, columns = the person's relationship to the job.
// Option cells toggle; locked cells (the person has to act) always send; "—" never sends. One save bar for the whole
// table (CR-057 unsaved guard). Desktop: a table; phone: one card per row. Every row can open a sample mail.

type Draft = { cells: Record<string, boolean>; noOwnerFallback: NoOwnerFallback };
const same = (a: Draft, b: Draft) => a.noOwnerFallback === b.noOwnerFallback && OPTION_CELLS.every((k) => a.cells[k] === b.cells[k]);
const recipientsOf = (g: EmailGroup) => EMAIL_RELATIONSHIPS.filter((r) => EMAIL_GROUP_SPEC[g].cells[r].kind !== "na");

/** `sendBackEnabled`: the switch above on the same page (live), so the ส่งกลับให้แก้ note follows it without a reload. */
export function EmailRulesSection({ sendBackEnabled }: { sendBackEnabled?: boolean }) {
  const [rules, setRules] = useState<EmailRules>();
  const [draft, setDraft] = useState<Draft>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [preview, setPreview] = useState<EmailGroup | null>(null);
  const isDesktop = useIsDesktop();

  useEffect(() => {
    let active = true;
    getEmailRules().then(
      (r) => { if (active) { setRules(r); setDraft({ cells: { ...r.cells }, noOwnerFallback: r.noOwnerFallback }); setError(undefined); } },
      (err: unknown) => { if (active) setError(err); },
    );
    return () => { active = false; };
  }, [revision]);

  const dirty = !!rules && !!draft && !same(draft, rules);
  useUnsavedGuard(dirty);
  const isDefault = useMemo(() => !!draft && same(draft, defaultEmailRules()), [draft]);

  if (error) return <section className={panelClass}><ErrorState onRetry={() => setRevision((r) => r + 1)} /></section>;
  if (!rules || !draft) return (
    <section className={cn(panelClass, "space-y-3 p-5")} aria-busy="true" aria-label="กำลังโหลดอีเมลแจ้งเตือน">
      <Skeleton className="h-6 w-1/3" /><Skeleton className="h-5 w-2/3" /><Skeleton className="h-40 w-full" />
    </section>
  );

  const set = (key: string, on: boolean) => setDraft((d) => d && { ...d, cells: { ...d.cells, [key]: on } });

  async function save() {
    if (!draft || !rules) return;
    setSaving(true);
    try {
      const out = await saveEmailRules({ cells: draft.cells, noOwnerFallback: draft.noOwnerFallback, updatedAt: rules.updatedAt });
      setRules(out); setDraft({ cells: { ...out.cells }, noOwnerFallback: out.noOwnerFallback });
      toast.success("บันทึกการตั้งค่าอีเมลแล้ว");
    } catch (err) {
      toast.error(errorCode(err) === "VERSION_CONFLICT" ? "ข้อมูลนี้ถูกแก้โดยผู้ใช้อื่น โหลดข้อมูลล่าสุดแล้ว" : GENERIC_ERROR);
      if (errorCode(err) === "VERSION_CONFLICT") setRevision((r) => r + 1);
    } finally { setSaving(false); }
  }

  function reset() {
    setConfirm({
      title: "คืนค่าเริ่มต้น?", body: "ทุกช่องจะกลับเป็น “ส่ง” และหมวดที่ไม่มี Admin ผู้ดูแลจะส่งถึง Admin ทุกคน · ยังไม่บันทึกจนกว่าจะกดบันทึก",
      confirm: "คืนค่าเริ่มต้น", run: async () => setDraft(defaultEmailRules()),
    });
  }

  const note = (g: EmailGroup) => g === "sent_back" && !(sendBackEnabled ?? rules.sendBackEnabled) ? "ตอนนี้ปิดการส่งกลับให้แก้อยู่ จึงยังไม่มีอีเมลเรื่องนี้" : null;

  return (
    <section className={panelClass} aria-labelledby="email-rules-title">
      <div className="flex items-start gap-4 p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Mail className="size-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 id="email-rules-title" className="text-base font-semibold">ผู้รับอีเมลแต่ละประเภท</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            เลือกว่าอีเมลแต่ละประเภทจะส่งถึงใคร · ช่องที่มีกุญแจส่งเสมอ เพราะผู้รับต้องดำเนินการต่อ · คนที่ทำรายการเองไม่ได้รับอีเมล (ยกเว้นผู้แจ้งได้รับอีเมลยืนยันการแจ้ง)
          </p>
          {rules.updatedBy && rules.updatedAt && (
            <p className="mt-2 text-xs text-muted-foreground">เปลี่ยนล่าสุดโดย {rules.updatedBy.name} · {formatDateTime(rules.updatedAt)}</p>
          )}
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground" aria-label="คำอธิบายสัญลักษณ์">
            <li className="flex items-center gap-1.5"><Checkbox checked disabled aria-hidden tabIndex={-1} className="pointer-events-none" />ส่ง (เปลี่ยนได้)</li>
            <li className="flex items-center gap-1.5"><Lock className="size-4 text-foreground" aria-hidden />ส่งเสมอ</li>
            <li className="flex items-center gap-1.5"><Minus className="size-4" aria-hidden />ไม่ส่ง</li>
          </ul>
        </div>
      </div>

      {isDesktop ? (
        <div className="border-t">
          <table className="w-full text-sm" aria-label="ผู้รับอีเมลแต่ละเรื่อง">
            <thead className="bg-muted/60 text-left">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold">เรื่อง</th>
                {EMAIL_RELATIONSHIPS.map((r) => (
                  <th key={r} scope="col" className="w-32 px-2 py-3 text-center font-semibold">
                    <span className="block">{RELATIONSHIP_TEXT[r].label}</span>
                    <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{shortHint[r]}</span>
                  </th>
                ))}
                <th scope="col" className="w-36 px-5 py-3 text-right font-semibold"><span className="sr-only">ตัวอย่าง</span></th>
              </tr>
            </thead>
            <tbody>
              {EMAIL_GROUPS.map((g) => {
                const spec = EMAIL_GROUP_SPEC[g];
                return (
                  <tr key={g} className="border-t align-middle" data-group={g}>
                    <th scope="row" className="px-5 py-3 text-left font-normal">
                      <span className="block font-semibold">{spec.label}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{spec.hint}</span>
                      {note(g) && <span className="mt-1 block text-xs text-warning">{note(g)}</span>}
                    </th>
                    {EMAIL_RELATIONSHIPS.map((r) => (
                      <td key={r} className="px-2 py-3 text-center">
                        <CellControl group={g} relationship={r} cell={spec.cells[r]} on={draft.cells[cellKey(g, r)] !== false} onChange={(on) => set(cellKey(g, r), on)} variant="checkbox" />
                      </td>
                    ))}
                    <td className="px-5 py-3 text-right">
                      <Button type="button" variant="ghost" size="sm" className="h-11" onClick={() => setPreview(g)} aria-label={`ดูตัวอย่างอีเมล ${spec.label}`}>
                        <Eye aria-hidden />ดูตัวอย่าง
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="space-y-3 border-t p-4" aria-label="ผู้รับอีเมลแต่ละเรื่อง">
          {EMAIL_GROUPS.map((g) => {
            const spec = EMAIL_GROUP_SPEC[g];
            return (
              <li key={g} className="rounded-lg border p-4" data-group={g}>
                <p className="font-semibold">{spec.label}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{spec.hint}</p>
                {note(g) && <p className="mt-1 text-xs text-warning">{note(g)}</p>}
                <dl className="mt-3 divide-y">
                  {EMAIL_RELATIONSHIPS.map((r) => (
                    <div key={r} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
                      <dt className="text-sm">{RELATIONSHIP_TEXT[r].label}</dt>
                      <dd><CellControl group={g} relationship={r} cell={spec.cells[r]} on={draft.cells[cellKey(g, r)] !== false} onChange={(on) => set(cellKey(g, r), on)} variant="switch" /></dd>
                    </div>
                  ))}
                </dl>
                <Button type="button" variant="outline" className="mt-3 h-11 w-full" onClick={() => setPreview(g)} aria-label={`ดูตัวอย่างอีเมล ${spec.label}`}>
                  <Eye aria-hidden />ดูตัวอย่างอีเมล
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <fieldset className="border-t p-5">
        <legend className="sr-only">หมวดงานที่ไม่มี Admin ผู้ดูแล</legend>
        <p className="text-sm font-semibold" aria-hidden>หมวดงานที่ไม่มี Admin ผู้ดูแล</p>
        <p className="mt-1 text-xs text-muted-foreground">งานที่ยังไม่มี Admin รับงานโยก และหมวดงานยังไม่ได้กำหนด Admin ผู้ดูแล จะส่งอีเมลส่วนของ Admin ถึงใคร</p>
        <RadioGroup value={draft.noOwnerFallback} onValueChange={(v) => setDraft((d) => d && { ...d, noOwnerFallback: v as NoOwnerFallback })} className="mt-3 gap-1">
          {([["all_admins", "ส่งถึง Admin ทุกคน"], ["none", "ไม่ต้องส่ง"]] as const).map(([v, label]) => (
            <label key={v} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <RadioGroupItem value={v} aria-label={label} />{label}
            </label>
          ))}
        </RadioGroup>
        {draft.noOwnerFallback === "none" && (
          <p className="mt-2 rounded-md bg-warning/10 px-3 py-2 text-xs text-warning" role="note">
            งานในหมวดที่ไม่มี Admin ผู้ดูแลจะไม่มี Admin คนไหนได้รับอีเมลเลย รวมถึงงานแจ้งใหม่ · กำหนด Admin ผู้ดูแลได้ที่หน้าหมวดงาน
          </p>
        )}
      </fieldset>

      <div className="flex flex-col-reverse gap-2 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
        <Button type="button" variant="ghost" className="h-11" onClick={reset} disabled={saving || isDefault}>คืนค่าเริ่มต้น</Button>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" className="h-11" disabled={!dirty || saving}
            onClick={() => setDraft({ cells: { ...rules.cells }, noOwnerFallback: rules.noOwnerFallback })}>ยกเลิก</Button>
          <Button type="button" className="h-11" disabled={!dirty || saving} onClick={save}>{saving ? "กำลังบันทึก…" : "บันทึก"}</Button>
        </div>
      </div>

      <PreviewDialog group={preview} onClose={() => setPreview(null)} />
      <ConfirmDialog value={confirm} onClose={() => setConfirm(null)} />
    </section>
  );
}

const shortHint: Record<EmailRelationship, string> = { reporter: "คนแจ้งงาน", subscriber: "แจ้งซ้ำ + ติดตาม", technician: "ช่างที่ถืองาน", admin: "ผู้ดูแลงาน / หมวด" };

function CellControl({ group, relationship, cell, on, onChange, variant }: {
  group: EmailGroup; relationship: EmailRelationship; cell: EmailCell; on: boolean; onChange: (on: boolean) => void; variant: "checkbox" | "switch";
}) {
  const name = `${EMAIL_GROUP_SPEC[group].label} · ${RELATIONSHIP_TEXT[relationship].label}`;
  if (cell.kind === "option") {
    return variant === "checkbox"
      ? <span className="inline-grid size-11 place-items-center"><Checkbox checked={on} onCheckedChange={(v) => onChange(v === true)} aria-label={name} data-cell={cellKey(group, relationship)} /></span>
      : <span className="flex items-center gap-2.5"><span className="text-sm text-muted-foreground" aria-hidden>{on ? "ส่ง" : "ไม่ส่ง"}</span>
          <Switch checked={on} onCheckedChange={onChange} aria-label={name} data-cell={cellKey(group, relationship)} /></span>;
  }
  const locked = cell.kind === "locked";
  const icon = locked ? <Lock className="size-4" aria-hidden /> : <Minus className="size-4" aria-hidden />;
  const text = `${locked ? "ส่งเสมอ" : "ไม่ส่ง"}: ${cell.reason}`;
  if (variant === "switch") return (
    <span className={cn("flex items-center gap-1.5 text-sm", locked ? "font-medium" : "text-muted-foreground")} data-cell={cellKey(group, relationship)} data-kind={cell.kind}>
      {icon}{locked ? "ส่งเสมอ" : "ไม่ส่ง"}<span className="sr-only">: {cell.reason}</span>
    </span>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} role="img" aria-label={`${name} — ${text}`} data-cell={cellKey(group, relationship)} data-kind={cell.kind}
          className={cn("inline-grid size-11 place-items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring", locked ? "text-foreground" : "text-muted-foreground")}>
          {icon}
        </span>
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}

/** Sample mail of one row; a tab per column that can get it. Images come from `public/email/` (the mail attaches them inline). */
function PreviewDialog({ group, onClose }: { group: EmailGroup | null; onClose: () => void }) {
  const options = group ? recipientsOf(group) : [];
  const [relationship, setRelationship] = useState<EmailRelationship>("reporter");
  // The loaded sample (or failure) is kept with the request it answers, so a new tab shows loading without resetting state.
  const [loaded, setLoaded] = useState<{ key: string; mail: EmailPreview | null }>({ key: "", mail: null });
  const [attempt, setAttempt] = useState(0);
  const [shownFor, setShownFor] = useState<EmailGroup | null>(null);
  // A newly opened row starts at its first column (state adjusted during render, not in an effect).
  if (group !== shownFor) { setShownFor(group); if (group) setRelationship(recipientsOf(group)[0]); }
  const current = group && options.includes(relationship) ? relationship : options[0];

  const key = `${group}.${current}.${attempt}`;
  useEffect(() => {
    if (!group || !current) return;
    let active = true;
    getEmailPreview(group, current).then((m) => { if (active) setLoaded({ key, mail: m }); }, () => { if (active) setLoaded({ key, mail: null }); });
    return () => { active = false; };
  }, [group, current, key]);
  const mail = loaded.key === key ? loaded.mail : null, failed = loaded.key === key && !loaded.mail;

  const html = mail?.html.replace(/cid:([a-z0-9._-]+)@bambam/gi, (_, file: string) => appPath(`/email/${file}`));
  return (
    <Dialog open={!!group} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="flex max-h-[92dvh] flex-col gap-3 p-4 sm:max-w-2xl sm:p-5">
        <DialogHeader>
          <DialogTitle>ตัวอย่างอีเมล · {group ? EMAIL_GROUP_SPEC[group].label : ""}</DialogTitle>
          <DialogDescription>ข้อมูลในตัวอย่างเป็นข้อมูลสมมติ หน้าตาและข้อความเหมือนอีเมลจริง</DialogDescription>
        </DialogHeader>
        {options.length > 1 && current && (
          <SegmentedControl label="ผู้รับ" value={current} onValueChange={(v) => setRelationship(v as EmailRelationship)}
            options={options.map((r) => ({ value: r, label: RELATIONSHIP_TEXT[r].label }))} className="max-w-full self-start overflow-x-auto" />
        )}
        {failed ? <ErrorState onRetry={() => setAttempt((a) => a + 1)} />
          : !mail ? <Skeleton className="h-[60dvh] w-full" aria-label="กำลังโหลดตัวอย่าง" />
            : <>
              <p className="text-sm"><span className="text-muted-foreground">หัวเรื่อง </span><span className="font-semibold">{mail.subject}</span></p>
              <iframe title={`ตัวอย่างอีเมล ${mail.subject}`} srcDoc={html} sandbox="" className="h-[60dvh] w-full rounded-lg border bg-muted" />
            </>}
      </DialogContent>
    </Dialog>
  );
}
