"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CalendarDays, CalendarHeart, ChevronLeft, ChevronRight, Info, List, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, ForbiddenState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormDialog } from "@/components/shared/form-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { bangkokDay, isWeekend } from "@/lib/working-calendar";
import { createHoliday, deleteHoliday, getHolidays, updateHoliday } from "../../api";
import type { Holiday, HolidayYear } from "../../types";
import { ConfirmDialog, type Confirm } from "../confirm-dialog";
import { ConflictAlert, conflictText, FieldLabel, FormError } from "../places/place-dialogs";
import { SettingsHeading } from "../settings-heading";
import { HolidayCalendar, longDay } from "./holiday-calendar";
import { errorCode, errorFields, GENERIC_ERROR, panelClass, sheetOnMobile } from "../settings-ui";

// repair CR-095 (owner 2026-12-23): ปฏิทินวันหยุด. A working day for SLA = Monday–Friday not listed here. One calendar
// year at a time, as a list or (icon toggle, remembered per browser) a calendar; Admin adds, edits and removes any
// holiday. Owner 2026-12-23: the page does not say where a holiday came from (`source` stays in the data).

type View = "list" | "calendar";
type Target = Holiday | { day: string } | null;
const VIEW_KEY = "bambam.settings.holidays.view";
const be = (year: number) => year + 543;
const isHoliday = (t: Target): t is Holiday => !!t && "id" in t;
// The chosen view lives in localStorage; read it as an external store (server render = list).
const viewListeners = new Set<() => void>();
const readView = (): View => (localStorage.getItem(VIEW_KEY) === "calendar" ? "calendar" : "list");
function subscribeView(onChange: () => void) {
  viewListeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => { viewListeners.delete(onChange); window.removeEventListener("storage", onChange); };
}

export function HolidaysScreen() {
  const thisYear = Number(bangkokDay(new Date()).slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [data, setData] = useState<HolidayYear>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<Target>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const view = useSyncExternalStore(subscribeView, readView, (): View => "list");
  const [fresh, setFresh] = useState<string | null>(null);

  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => setFresh(null), 1200);
    return () => clearTimeout(t);
  }, [fresh]);
  function pickView(v: string) {
    if (v !== "list" && v !== "calendar") return;
    localStorage.setItem(VIEW_KEY, v);
    viewListeners.forEach((f) => f());
  }

  useEffect(() => {
    let active = true;
    getHolidays(year).then(
      (d) => { if (active) { setData(d); setError(undefined); } },
      (err: unknown) => { if (active) setError(err); },
    );
    return () => { active = false; };
  }, [year, revision]);

  const reload = () => setRevision((r) => r + 1);
  const today = bangkokDay(new Date());
  const shown = data?.year === year ? data : undefined;

  function remove(h: Holiday) {
    setConfirm({
      title: `ลบ "${h.name}"?`, body: `${longDay(h.day)} จะกลับเป็นวันทำการ และนับใน SLA`, confirm: "ลบวันหยุด", destructive: true,
      run: async () => {
        try {
          await deleteHoliday(h.id);
          toast.success(`ลบ "${h.name}" แล้ว`);
        } catch (err) {
          toast.error(errorCode(err) === "HOLIDAY_NOT_FOUND" ? "วันหยุดนี้ถูกลบไปแล้ว" : GENERIC_ERROR);
        }
        reload();
      },
    });
  }

  const heading = (
    <SettingsHeading
      title="ปฏิทินวันหยุด"
      subtitle="วันหยุดที่ไม่นับเป็นวันทำการของ SLA · เสาร์–อาทิตย์ไม่นับอยู่แล้ว"
      action={data ? <Button className="h-11 px-4" onClick={() => setDialog({ day: "" })}><Plus aria-hidden />เพิ่มวันหยุด</Button> : undefined}
    />
  );

  if (error !== undefined) {
    return (
      <>
        {heading}
        <section className={panelClass}>
          {errorCode(error) === "FORBIDDEN" ? (
            <ForbiddenState title="คุณไม่มีสิทธิ์เข้าถึงหน้านี้" reason="บัญชีนี้ไม่มีสิทธิ์จัดการข้อมูลในส่วนนี้ กรุณาติดต่อผู้ดูแลระบบ" />
          ) : (
            <ErrorState hint="ตรวจสอบการเชื่อมต่อ แล้วลองอีกครั้ง" onRetry={() => { setError(undefined); reload(); }} />
          )}
        </section>
      </>
    );
  }

  return (
    <>
      {heading}
      <p className="mb-4 flex gap-2.5 rounded-lg border bg-card px-4 py-3 text-sm leading-6 text-muted-foreground">
        <Info className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
        <span>SLA นับเฉพาะ<b className="font-semibold text-foreground">วันจันทร์–ศุกร์ที่ไม่อยู่ในปฏิทินนี้</b> ทั้งขั้นรับเคส (24 ชม. ทำการ) และวันที่คาดว่าจะเสร็จ · ไม่ส่งอีเมลแจ้งเตือน SLA ในวันหยุด</span>
      </p>
      <section className={cn(panelClass, "overflow-hidden")} aria-label={`วันหยุดปี ${be(year)}`}>
        <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3 lg:px-5">
          <div className="flex items-center gap-1" role="group" aria-label="เลือกปี">
            <Button variant="ghost" size="icon" className="size-11" aria-label={`ปี ${be(year - 1)}`} onClick={() => setYear((y) => y - 1)}><ChevronLeft aria-hidden /></Button>
            <h2 className="min-w-24 text-center font-heading text-base font-semibold tabular-nums" aria-live="polite">ปี {be(year)}</h2>
            <Button variant="ghost" size="icon" className="size-11" aria-label={`ปี ${be(year + 1)}`} onClick={() => setYear((y) => y + 1)}><ChevronRight aria-hidden /></Button>
          </div>
          {year !== thisYear && <Button variant="outline" className="h-9" onClick={() => setYear(thisYear)}>ปีนี้</Button>}
          <ToggleGroup type="single" variant="outline" value={view} onValueChange={pickView} aria-label="รูปแบบการแสดง" className="ml-auto">
            <ToggleGroupItem value="list" aria-label="แบบรายการ" title="แบบรายการ" className="size-11 data-[state=on]:border-primary data-[state=on]:bg-secondary data-[state=on]:text-primary"><List className="size-5" aria-hidden /></ToggleGroupItem>
            <ToggleGroupItem value="calendar" aria-label="แบบปฏิทิน" title="แบบปฏิทิน" className="size-11 data-[state=on]:border-primary data-[state=on]:bg-secondary data-[state=on]:text-primary"><CalendarDays className="size-5" aria-hidden /></ToggleGroupItem>
          </ToggleGroup>
          {shown && <Summary items={shown.items} today={today} />}
        </div>

        {!shown ? (
          <div className="space-y-4 p-5" aria-busy="true" aria-label="กำลังโหลด">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-5 w-full" />)}</div>
        ) : view === "calendar" ? (
          <HolidayCalendar year={year} items={shown.items} today={today} fresh={fresh}
            onAdd={(day) => setDialog({ day })} onEdit={setDialog} onRemove={remove} />
        ) : shown.items.length === 0 ? (
          <div className="p-4"><EmptyState title={`ยังไม่มีวันหยุดปี ${be(year)}`} hint="ปีนี้นับทุกวันจันทร์–ศุกร์เป็นวันทำการ เพิ่มวันหยุดของบริษัทได้ที่นี่"
            action={<Button onClick={() => setDialog({ day: "" })}>เพิ่มวันหยุด</Button>} /></div>
        ) : (
          <table className="w-full text-sm">
            <thead className="hidden sm:table-header-group">
              <tr className="bg-muted/50 text-left text-[13px] text-muted-foreground">
                <th scope="col" className="w-56 px-4 py-3 font-medium lg:px-5">วันที่</th>
                <th scope="col" className="px-3 py-3 font-medium">ชื่อวันหยุด</th>
                <th scope="col" className="w-14 px-3 py-3"><span className="sr-only">ตัวเลือก</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.items.map((h) => {
                const past = h.day < today;
                return (
                  <tr key={h.id} className={cn("border-t align-top sm:align-middle", past && "text-muted-foreground")}>
                    <td className="px-4 py-3 lg:px-5">
                      <span className="block font-medium tabular-nums">{longDay(h.day)}</span>
                      {h.weekend && <span className="text-xs text-muted-foreground">ตรงกับเสาร์–อาทิตย์ (ไม่ใช่วันทำการอยู่แล้ว)</span>}
                      <span className="mt-1 block sm:hidden">{h.name}</span>
                    </td>
                    <th scope="row" className="hidden px-3 py-3 text-left font-normal sm:table-cell">{h.name}</th>
                    <td className="px-3 py-2 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button type="button" aria-label={`ตัวเลือกของ ${h.name} ${longDay(h.day)}`}
                            className="grid size-11 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/30">
                            <MoreHorizontal className="size-5" aria-hidden />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-44">
                          <DropdownMenuItem className="min-h-10" onSelect={() => setDialog(h)}><Pencil aria-hidden />แก้ไข</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="min-h-10" variant="destructive" onSelect={() => remove(h)}><Trash2 aria-hidden />ลบ</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <HolidayDialog target={dialog} onOpenChange={(o) => !o && setDialog(null)}
        onSaved={(day) => { setDialog(null); setFresh(day); const y = Number(day.slice(0, 4)); if (y !== year) setYear(y); else reload(); }}
        fetchFresh={async (id) => (await getHolidays(year)).items.find((h) => h.id === id) ?? null} />
      <ConfirmDialog value={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

function HolidayDialog({ target, onOpenChange, onSaved, fetchFresh }: {
  target: Target; onOpenChange: (open: boolean) => void; onSaved: (day: string) => void; fetchFresh: (id: string) => Promise<Holiday | null>;
}) {
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const [version, setVersion] = useState("");
  const [errors, setErrors] = useState<{ day?: string; name?: string; form?: string }>({});
  const [conflict, setConflict] = useState<{ text: string; updatedAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState<typeof target>(null);
  if (target !== seen) {
    setSeen(target);
    if (target) {
      setDay(target.day);
      setName(isHoliday(target) ? target.name : "");
      setVersion(isHoliday(target) ? target.updatedAt : "");
      setErrors({});
      setConflict(null);
    }
  }
  const editing = isHoliday(target) ? target : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim(), local: typeof errors = {};
    if (!day) local.day = "เลือกวันที่";
    if (!n) local.name = "กรุณากรอกชื่อวันหยุด";
    else if ([...n].length > 200) local.name = "ชื่อยาวได้ไม่เกิน 200 ตัวอักษร";
    if (Object.keys(local).length) return setErrors(local);
    setBusy(true);
    setErrors({});
    try {
      if (editing) await updateHoliday(editing.id, { day, name: n, updatedAt: version });
      else await createHoliday({ day, name: n });
      toast.success(editing ? "บันทึกแล้ว" : "เพิ่มวันหยุดแล้ว");
      onSaved(day);
    } catch (err) {
      const code = errorCode(err);
      if (code === "HOLIDAY_DAY_TAKEN") setErrors({ day: "วันนี้มีในปฏิทินแล้ว แก้ไขรายการเดิมแทน" });
      else if (code === "VALIDATION_FAILED") { const f = errorFields(err); setErrors({ day: f.day ? "วันที่ไม่ถูกต้อง" : undefined, name: f.name ? "กรุณากรอกชื่อวันหยุด (ไม่เกิน 200 ตัวอักษร)" : undefined }); }
      else if (editing && code === "VERSION_CONFLICT") {
        const fresh = await fetchFresh(editing.id).catch(() => null);
        if (fresh) setConflict({ text: conflictText(fresh.updatedBy, fresh.updatedAt), updatedAt: fresh.updatedAt });
        else setErrors({ form: GENERIC_ERROR });
      } else if (code === "HOLIDAY_NOT_FOUND") setErrors({ form: "วันหยุดนี้ถูกลบไปแล้ว" });
      else setErrors({ form: GENERIC_ERROR });
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormDialog open={!!target} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className={sheetOnMobile}>
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-semibold">{editing ? "แก้ไขวันหยุด" : "เพิ่มวันหยุด"}</DialogTitle>
          <DialogDescription className="text-[13.5px]">วันนี้จะไม่นับเป็นวันทำการของ SLA และไม่มีอีเมลแจ้งเตือน SLA</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {conflict && <ConflictAlert text={conflict.text} onReload={() => { setVersion(conflict.updatedAt); setConflict(null); }} />}
          <FormError message={errors.form ?? null} />
          <div className="space-y-1.5">
            <FieldLabel htmlFor="holiday-day" required>วันที่</FieldLabel>
            <Input id="holiday-day" type="date" value={day} min="2020-01-01" max="2100-12-31" onChange={(e) => { setDay(e.target.value); setErrors((x) => ({ ...x, day: undefined })); }}
              aria-invalid={!!errors.day} aria-describedby="holiday-day-hint holiday-day-error" className="h-11" />
            {errors.day ? <p id="holiday-day-error" className="text-sm text-destructive">{errors.day}</p>
              : <p id="holiday-day-hint" className="text-xs text-muted-foreground">{day ? `${longDay(day)}${isWeekend(day) ? " · ตรงกับเสาร์–อาทิตย์ ซึ่งไม่นับเป็นวันทำการอยู่แล้ว" : ""}` : "วันละ 1 รายการ"}</p>}
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="holiday-name" required>ชื่อวันหยุด</FieldLabel>
            <Input id="holiday-name" value={name} onChange={(e) => { setName(e.target.value); setErrors((x) => ({ ...x, name: undefined })); }} placeholder="เช่น วันหยุดประจำปีของบริษัท"
              maxLength={200} aria-invalid={!!errors.name} aria-describedby="holiday-name-error" className="h-11" />
            {errors.name && <p id="holiday-name-error" className="text-sm text-destructive">{errors.name}</p>}
          </div>
          <DialogFooter className="-mx-5 -mb-5 px-5">
            <DialogClose asChild><Button type="button" variant="outline" disabled={busy}>ยกเลิก</Button></DialogClose>
            <Button type="submit" disabled={busy || !!conflict}>
              {busy && <Loader2 className="animate-spin" aria-hidden />}
              {editing ? "บันทึก" : "เพิ่มวันหยุด"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </FormDialog>
  );
}

/** "หยุด n วัน" and, in the current year, a countdown to the next holiday. */
function Summary({ items, today }: { items: Holiday[]; today: string }) {
  const next = items.find((h) => h.day >= today);
  const days = next ? Math.round((Date.parse(next.day) - Date.parse(today)) / 86_400_000) : 0;
  return (
    <p className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span className="tabular-nums">หยุด {items.length} วัน · ตรงวันทำการ {items.filter((h) => !h.weekend).length} วัน</span>
      {next && next.day.slice(0, 4) === today.slice(0, 4) && (
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <CalendarHeart className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="truncate">วันหยุดถัดไป <b className="font-medium text-foreground">{next.name}</b> · {days === 0 ? "วันนี้" : days === 1 ? "พรุ่งนี้" : `อีก ${days} วัน`}</span>
        </span>
      )}
    </p>
  );
}
