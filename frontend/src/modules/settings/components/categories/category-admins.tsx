"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2, Pencil, UserRound } from "lucide-react";
import { toast } from "sonner";
import { FormDialog } from "@/components/shared/form-dialog";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { getCategoryAdmins, saveCategoryAdmins } from "../../api";
import type { CategoryAdmin, CategoryAdmins, PersonRef } from "../../types";
import { errorCode, GENERIC_ERROR } from "../settings-ui";

// repair CR-065 (S22, settings BR-F27-3 / BR-F27-4): the Admins who look after a category decide who gets that
// category's ticket e-mail (none = every Admin). Saving mails the Admins who were added or removed.

const initials = (name: string) => name.trim().slice(0, 1);

export function CategoryAdminsSection({ category, onSaved }: { category: CategoryAdmin; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const admins = category.admins ?? [];
  return <div className="mt-4 rounded-lg border bg-muted/30 px-3.5 py-3" data-testid="category-admins">
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-semibold">Admin ผู้ดูแล</h3>
        <p className="text-[13px] leading-5 text-muted-foreground">อีเมลงานแจ้งซ่อมหมวดนี้ส่งถึง Admin เหล่านี้</p>
      </div>
      <Button type="button" variant="outline" size="sm" className="h-10 shrink-0" onClick={() => setEditing(true)}><Pencil aria-hidden />แก้ไข</Button>
    </div>
    {admins.length ? <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Admin ผู้ดูแล">
      {admins.map((a) => <li key={a.id} className="flex items-center gap-1.5 rounded-full border bg-card py-0.5 pr-3 pl-0.5 text-sm">
        <span aria-hidden className="grid size-6 place-items-center rounded-full bg-secondary text-xs font-semibold text-primary">{initials(a.name)}</span>{a.name}</li>)}
    </ul> : <p className="mt-2 text-[13px] text-muted-foreground">ยังไม่มี Admin ผู้ดูแล · อีเมลงานหมวดนี้ส่งถึง Admin ทุกคน</p>}
    {editing && <AdminsDialog category={category} onOpenChange={(o) => { if (!o) setEditing(false); }} onSaved={() => { setEditing(false); onSaved(); }} />}
  </div>;
}

function AdminsDialog({ category, onOpenChange, onSaved }: { category: CategoryAdmin; onOpenChange: (o: boolean) => void; onSaved: () => void }) {
  const [data, setData] = useState<CategoryAdmins>();
  const [error, setError] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    getCategoryAdmins(category.id).then((d) => { if (live) { setData(d); setPicked(d.admins.map((a) => a.id)); setError(false); } }, () => { if (live) setError(true); });
    return () => { live = false; };
  }, [category.id, revision]);
  const before = new Set(data?.admins.map((a) => a.id) ?? []);
  const changed = !!data && (picked.length !== before.size || picked.some((id) => !before.has(id)));

  async function save() {
    setBusy(true);
    try { await saveCategoryAdmins(category.id, picked); toast.success("บันทึก Admin ผู้ดูแลแล้ว"); onSaved(); }
    catch (err) {
      if (errorCode(err) === "ADMIN_INVALID") { toast.error("มีผู้ใช้ที่ไม่มีสิทธิ์โยกงานแล้ว โหลดรายชื่อใหม่"); setData(undefined); setRevision((r) => r + 1); }
      else toast.error(GENERIC_ERROR);
    } finally { setBusy(false); }
  }
  const toggle = (p: PersonRef) => setPicked((list) => (list.includes(p.id) ? list.filter((id) => id !== p.id) : [...list, p.id]));

  return <FormDialog open onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
    <DialogContent className="top-auto bottom-0 max-h-[92dvh] w-full max-w-none translate-y-0 overflow-y-auto rounded-b-none rounded-t-xl sm:top-1/2 sm:bottom-auto sm:max-w-lg sm:-translate-y-1/2 sm:rounded-xl">
      <DialogHeader><DialogTitle className="text-lg">Admin ผู้ดูแลหมวด {category.name}</DialogTitle>
        <DialogDescription>Admin ที่ถูกเพิ่มหรือนำออกจะได้รับอีเมลแจ้ง</DialogDescription></DialogHeader>
      {error ? <div className="space-y-3 py-2"><p className="text-sm text-destructive">โหลด Admin ผู้ดูแลไม่สำเร็จ</p>
          <Button variant="outline" onClick={() => setRevision((r) => r + 1)}>ลองอีกครั้ง</Button></div>
        : !data ? <div className="space-y-2" aria-busy>{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />)}</div>
        : !data.candidates.length ? <p className="rounded-lg border border-dashed px-3.5 py-3 text-sm text-muted-foreground">ยังไม่มีผู้ใช้ที่มีสิทธิ์โยกงาน · <Link href="/settings/roles" className="font-medium text-primary underline-offset-4 hover:underline">ไปหน้าผู้ใช้</Link></p>
        : <ul className="max-h-80 space-y-2 overflow-y-auto" aria-label="Admin">
          {data.candidates.map((p) => {
            const on = picked.includes(p.id);
            return <li key={p.id}><label className={cn("flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring", on ? "border-primary bg-secondary" : "hover:border-primary/40")}>
              <input type="checkbox" checked={on} onChange={() => toggle(p)} className="size-4 accent-primary" />
              <UserRound className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0">
                <span className="block text-[15px] font-medium">{p.name}</span>
                <span className="block text-[13px] leading-5 text-muted-foreground">{[p.department, p.categoryCount ? `ดูแล ${p.categoryCount} หมวด` : "ยังไม่ได้ดูแลหมวดใด"].filter(Boolean).join(" · ")}</span>
              </span>
            </label></li>;
          })}
        </ul>}
      <DialogFooter className="gap-2"><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
        <Button type="button" disabled={busy || !changed} onClick={save}>{busy && <Loader2 className="animate-spin" aria-hidden />}บันทึก</Button></DialogFooter>
    </DialogContent>
  </FormDialog>;
}
