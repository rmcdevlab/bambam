"use client";

import { forwardRef, useId, useState, type ComponentProps, type ReactNode } from "react";
import { Building2, Calendar, ChevronDown, ChevronLeft, ChevronRight, HardHat, Layers, LayoutGrid, UserCog, UsersRound, X, type LucideIcon } from "lucide-react";
import { OptionList, SEARCH_THRESHOLD, type PickerOption } from "@/components/shared/picker";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { useIsDesktop } from "@/components/shared/use-media-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { FIRST_YEAR, MONTHS_TH, PERIOD_PRESETS, periodLabel, rangeError, type PeriodQuery } from "@/lib/dashboard-period";
import { cn } from "@/lib/utils";
import type { DashboardQuery, DashboardSource, DashboardWorkBy, SlaDashboard } from "../../types";

// Owner 2026-12-11: the dashboard filters are no longer a row of dropdown pills. One filter bar:
// ช่วงเวลา + การแก้ไข on top · อาคาร / ชั้น / ประเภทงาน / ผู้รับผิดชอบ as labelled scope fields (label over value) that open
// the system option list — menu under the field on desktop, bottom sheet on phones, search when long. ชั้น stays in
// place, disabled until an อาคาร is picked.
// repair CR-091 (owner 2026-12-18): ช่วงเวลา is a field of the same kind (was a 5-choice segmented control). It opens
// ช่วงด่วน (the 5 presets) · รายเดือน (any month, year stepper) · กำหนดช่วงวันที่ (from – to, ≤ today, ≤ 366 days).
// CR-096 (owner 2026-12-24): ผู้รับผิดชอบ lists the Admins (the job's Admin ผู้ดูแล; was technicians + company / outside),
// and ประเภทช่าง is its own field (ช่างของบริษัท / ช่างภายนอก, contractor or CPO).

const SOURCES = [{ value: "all", label: "ทั้งหมด" }, { value: "technician", label: "ส่งช่าง" }, { value: "team", label: "ทีมแก้เอง" }];
const ALL = "all";
const WORK_BY = [{ value: ALL, label: "ทุกประเภท" }, { value: "in_house", label: "ช่างของบริษัท" }, { value: "outside", label: "ช่างภายนอก / CPO" }];

/** Bangkok today as YYYY-MM-DD. */
export const bangkokToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

export function DashboardFilters({ data, query, set }: { data: SlaDashboard | null; query: DashboardQuery; set: (p: Partial<DashboardQuery>) => void }) {
  const f = data?.filters;
  const floors = f?.floors.filter((x) => x.buildingId === query.buildingId) ?? [];
  return <section aria-label="ตัวกรองแดชบอร์ด" className="mb-5 rounded-2xl border bg-card shadow-card">
    <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b px-2.5 py-2.5 sm:px-3">
      <PeriodField value={query} today={data?.today ?? bangkokToday()} className="w-full sm:w-80"
        onChange={(p) => set({ period: p.period, month: p.month, from: p.from, to: p.to })} />
      <FilterGroup icon={UsersRound} label="การแก้ไข" className="max-sm:w-full max-sm:px-1 lg:ml-auto">
        <SegmentedControl label="การแก้ไข" value={query.source ?? ALL} options={SOURCES}
          onValueChange={(v) => set({ source: v === ALL ? undefined : (v as DashboardSource) })} className="max-sm:w-full" itemClassName="sm:flex-none sm:px-4" />
      </FilterGroup>
    </div>
    <div className="grid grid-cols-2 gap-2 p-2.5 sm:p-3 lg:grid-cols-5">
      <ScopeField icon={Building2} label="อาคาร" value={query.buildingId ?? ALL} defaultValue={ALL}
        options={[{ value: ALL, label: "ทุกอาคาร" }, ...(f?.buildings.map((b) => ({ value: b.id, label: b.name })) ?? [])]}
        onValueChange={(v) => set({ buildingId: v === ALL ? undefined : v, floorId: undefined })} searchPlaceholder="ค้นหาอาคาร" emptyText="ไม่พบอาคารที่ค้นหา" />
      <ScopeField icon={Layers} label="ชั้น" value={query.floorId ?? ALL} defaultValue={ALL}
        disabledText={!query.buildingId ? "เลือกอาคารก่อน" : floors.length === 0 ? "ไม่มีข้อมูลชั้น" : undefined}
        context={f?.buildings.find((b) => b.id === query.buildingId)?.name}
        options={[{ value: ALL, label: "ทุกชั้น" }, ...floors.map((x) => ({ value: x.id, label: `ชั้น ${x.name}` }))]}
        onValueChange={(v) => set({ floorId: v === ALL ? undefined : v })} searchPlaceholder="ค้นหาชั้น" emptyText="ไม่พบชั้นที่ค้นหา" />
      <ScopeField icon={LayoutGrid} label="ประเภทงาน" value={query.categoryId ?? ALL} defaultValue={ALL}
        options={[{ value: ALL, label: "ทุกประเภท" }, ...(f?.categories.map((c) => ({ value: c.id, label: c.name })) ?? [])]}
        onValueChange={(v) => set({ categoryId: v === ALL ? undefined : v })} searchPlaceholder="ค้นหาประเภทงาน" emptyText="ไม่พบประเภทงานที่ค้นหา" />
      <ScopeField icon={UserCog} label="ผู้รับผิดชอบ" value={query.adminId ?? ALL} defaultValue={ALL}
        options={[{ value: ALL, label: "Admin ทุกคน" }, ...(f?.admins.map((a) => ({ value: a.id, label: a.name })) ?? [])]}
        onValueChange={(v) => set({ adminId: v === ALL ? undefined : v })} searchPlaceholder="ค้นหาชื่อ Admin" emptyText="ไม่พบ Admin ที่ค้นหา" />
      <ScopeField icon={HardHat} label="ประเภทช่าง" value={query.workBy ?? ALL} defaultValue={ALL} options={WORK_BY} className="max-lg:col-span-2"
        onValueChange={(v) => set({ workBy: v === ALL ? undefined : (v as DashboardWorkBy) })} searchPlaceholder="ค้นหาประเภทช่าง" emptyText="ไม่พบประเภทช่างที่ค้นหา" />
    </div>
  </section>;
}

function FilterGroup({ icon: Icon, label, className, children }: { icon: LucideIcon; label: string; className?: string; children: ReactNode }) {
  return <div className={cn("flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3", className)}>
    <span aria-hidden className="flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-muted-foreground"><Icon className="size-4" />{label}</span>
    {children}
  </div>;
}

type TriggerProps = ComponentProps<"button"> & { icon: LucideIcon; label: string; text: string; active: boolean; muted?: boolean };

/** The field look shared by the scope fields and ช่วงเวลา: icon tile · label over the value. Active = tinted (+ room for a clear button). */
const FieldTrigger = forwardRef<HTMLButtonElement, TriggerProps>(function FieldTrigger({ icon: Icon, label, text, active, muted, className, ...props }, ref) {
  return <button ref={ref} type="button" {...props}
    className={cn("group flex h-14 w-full min-w-0 items-center gap-2.5 rounded-xl border pl-2 text-left outline-none transition-colors",
      "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 aria-expanded:border-ring aria-expanded:ring-3 aria-expanded:ring-ring/20",
      "disabled:cursor-not-allowed disabled:border-dashed disabled:bg-transparent",
      active ? "border-primary/35 bg-secondary pr-3" : "border-input bg-card pr-3 hover:border-foreground/30 hover:bg-muted/40", className)}>
    <span aria-hidden className={cn("grid size-9.5 shrink-0 place-items-center rounded-lg transition-colors max-sm:size-8.5",
      active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground group-hover:text-foreground group-disabled:bg-muted/60 group-disabled:group-hover:text-muted-foreground")}>
      <Icon className="size-4.5" />
    </span>
    <span className="min-w-0 flex-1">
      <span className={cn("block text-xs leading-4", active ? "text-secondary-foreground/75" : "text-muted-foreground")}>{label}</span>
      <span className={cn("block truncate text-sm leading-5", muted ? "text-muted-foreground" : "font-semibold", active && "text-secondary-foreground")}>{text}</span>
    </span>
    <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-180 group-aria-expanded:text-primary", props.disabled && "hidden")} />
  </button>;
});

/** Popover under the field on desktop, bottom sheet with a title on phones. */
function FieldPopup({ desktop, open, setOpen, trigger, title, description, showDescription, wide, children }: {
  desktop: boolean; open: boolean; setOpen: (v: boolean) => void; trigger: ReactNode; title: string; description: string; showDescription?: boolean; wide?: boolean; children: ReactNode;
}) {
  return desktop ? <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>{trigger}</PopoverTrigger>
    <PopoverContent align="start" side="bottom" sideOffset={6} collisionPadding={12} aria-label={title}
      className={cn("w-(--radix-popover-trigger-width) min-w-72 gap-0 rounded-md border p-1.5 shadow-float ring-0",
        wide ? "max-h-(--radix-popover-content-available-height) w-92 overflow-y-auto p-3" : "max-h-[min(30rem,var(--radix-popover-content-available-height))] overflow-hidden")}>{children}</PopoverContent>
  </Popover> : <>
    {trigger}
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" showCloseButton={false} className="max-h-5/6 gap-0 overflow-y-auto rounded-t-3xl px-4 pt-2 pb-8">
        <span aria-hidden className="mx-auto mb-2 h-1.5 w-10 shrink-0 rounded-full bg-input" />
        <div className="mb-3 flex shrink-0 items-center gap-2">
          <div className="min-w-0 flex-1"><SheetTitle className="font-heading text-lg font-semibold">{title}</SheetTitle>
            <SheetDescription className={cn("text-xs text-muted-foreground", !showDescription && "sr-only")}>{description}</SheetDescription></div>
          <SheetClose asChild><Button type="button" variant="secondary" size="icon" aria-label="ปิด" className="bg-muted text-foreground"><X /></Button></SheetClose>
        </div>
        {children}
      </SheetContent>
    </Sheet>
  </>;
}

/** A scope filter: opens the option list (popover / bottom sheet). Active = tinted + clear. */
function ScopeField({ icon, label, value, defaultValue, options, onValueChange, disabledText, context, searchPlaceholder, emptyText, className }: {
  icon: LucideIcon; label: string; value: string; defaultValue: string; options: PickerOption[]; onValueChange: (v: string) => void; className?: string;
  /** Set = the field is disabled and shows this instead of a value. */
  disabledText?: string; context?: string; searchPlaceholder: string; emptyText: string;
}) {
  const desktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const current = options.find((o) => o.value === value) ?? options[0];
  const disabled = disabledText !== undefined;
  const active = !disabled && value !== defaultValue;
  const searchable = options.length > SEARCH_THRESHOLD;
  const pick = (v: string) => { onValueChange(v); setOpen(false); };

  const trigger = <FieldTrigger icon={icon} label={label} text={disabledText ?? current?.label ?? ""} active={active} muted={disabled} disabled={disabled}
    aria-haspopup={desktop ? "listbox" : "dialog"} aria-expanded={open} aria-controls={listId} aria-label={`${label}: ${disabledText ?? current?.label ?? ""}`}
    onClick={desktop ? undefined : () => setOpen(true)} className={cn(active && "pr-11 [&>svg:last-child]:hidden")} />;

  return <div className={cn("relative min-w-0", className)}>
    <FieldPopup desktop={desktop} open={open} setOpen={setOpen} trigger={trigger} title={label} description={context ?? `กรองแดชบอร์ดตาม${label}`} showDescription={!!context}>
      <OptionList listId={listId} options={options} value={value} onPick={pick} searchable={searchable} size={desktop ? "menu" : "sheet"}
        label={label} searchPlaceholder={searchPlaceholder} emptyText={emptyText} />
    </FieldPopup>
    {active && <button type="button" onClick={() => onValueChange(defaultValue)} aria-label={`ล้างตัวกรอง${label}`}
      className="group/clear absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-full outline-none">
      <span aria-hidden className="grid size-7 place-items-center rounded-full text-secondary-foreground transition-colors group-hover/clear:bg-primary/15 group-focus-visible/clear:ring-3 group-focus-visible/clear:ring-ring/30">
        <X className="size-4" />
      </span>
    </button>}
  </div>;
}

/** CR-091 ช่วงเวลา: the picked period (label from `periodLabel`), opens the period panel. */
export function PeriodField({ value, today, onChange, className }: { value: PeriodQuery; today: string; onChange: (p: PeriodQuery) => void; className?: string }) {
  const desktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  const text = periodLabel(value, today);
  const trigger = <FieldTrigger icon={Calendar} label="ช่วงเวลา" text={text} active={(value.period ?? "30d") !== "30d"} aria-haspopup="dialog" aria-expanded={open}
    aria-label={`ช่วงเวลา: ${text}`} data-testid="period-field" onClick={desktop ? undefined : () => setOpen(true)} />;
  return <div className={cn("min-w-0", className)}>
    <FieldPopup desktop={desktop} open={open} setOpen={setOpen} trigger={trigger} title="ช่วงเวลา" description="เลือกช่วงเวลาของแดชบอร์ด" wide>
      {/* key: the panel starts from the current value each time it opens */}
      {open && <PeriodPanel value={value} today={today} onPick={(p) => { onChange(p); setOpen(false); }} />}
    </FieldPopup>
  </div>;
}

function PeriodPanel({ value, today, onPick }: { value: PeriodQuery; today: string; onPick: (p: PeriodQuery) => void }) {
  const thisMonth = today.slice(0, 7), thisYear = Number(today.slice(0, 4));
  const picked = value.period ?? "30d";
  const pickedMonth = picked === "month" ? (value.month ?? thisMonth) : null;
  const [year, setYear] = useState(pickedMonth ? Number(pickedMonth.slice(0, 4)) : thisYear);
  const [from, setFrom] = useState(value.period === "custom" ? value.from ?? "" : "");
  const [to, setTo] = useState(value.period === "custom" ? value.to ?? "" : today);
  const [tried, setTried] = useState(false);
  const error = rangeError(from, to, today);
  const fromId = useId(), toId = useId(), errorId = useId();

  const chip = (on: boolean) => cn("flex h-11 min-w-0 items-center justify-center rounded-lg border px-2 text-sm font-medium outline-none transition-colors",
    "focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:border-dashed disabled:text-muted-foreground/60",
    on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:border-foreground/30 hover:bg-muted/40");
  const heading = "mb-2 text-[13px] font-semibold text-muted-foreground";

  return <div className="grid gap-4" data-testid="period-panel">
    <section aria-labelledby={`${fromId}-quick`}>
      <h3 id={`${fromId}-quick`} className={heading}>ช่วงด่วน</h3>
      <div className="grid grid-cols-3 gap-1.5">
        {PERIOD_PRESETS.map((p) => {
          const on = picked === p.value && (p.value !== "month" || pickedMonth === thisMonth);
          return <button key={p.value} type="button" aria-pressed={on} className={chip(on)} onClick={() => onPick({ period: p.value })}>{p.label}</button>;
        })}
      </div>
    </section>

    <section aria-labelledby={`${fromId}-month`} className="border-t pt-3.5">
      <div className="mb-2 flex items-center gap-2">
        <h3 id={`${fromId}-month`} className={cn(heading, "mb-0 flex-1")}>รายเดือน</h3>
        <Button type="button" variant="ghost" size="icon" aria-label="ปีก่อนหน้า" disabled={year <= FIRST_YEAR} onClick={() => setYear((y) => y - 1)}><ChevronLeft /></Button>
        <span className="w-12 text-center text-sm font-semibold tabular-nums" aria-live="polite">{year + 543}</span>
        <Button type="button" variant="ghost" size="icon" aria-label="ปีถัดไป" disabled={year >= thisYear} onClick={() => setYear((y) => y + 1)}><ChevronRight /></Button>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {MONTHS_TH.map((name, i) => {
          const month = `${year}-${String(i + 1).padStart(2, "0")}`;
          const on = pickedMonth === month;
          return <button key={month} type="button" aria-pressed={on} aria-label={`${name} ${year + 543}`} disabled={month > thisMonth} className={chip(on)}
            onClick={() => onPick(month === thisMonth ? { period: "month" } : { period: "month", month })}>{name}</button>;
        })}
      </div>
    </section>

    <section aria-labelledby={`${fromId}-range`} className="border-t pt-3.5">
      <h3 id={`${fromId}-range`} className={heading}>กำหนดช่วงวันที่</h3>
      <form noValidate className="grid gap-2.5" onSubmit={(e) => { e.preventDefault(); setTried(true); if (!error) onPick({ period: "custom", from, to }); }}>
        <div className="grid grid-cols-2 gap-2">
          <div className="grid min-w-0 gap-1"><Label htmlFor={fromId} className="text-xs text-muted-foreground">ตั้งแต่วันที่</Label>
            <Input id={fromId} type="date" value={from} min={`${FIRST_YEAR}-01-01`} max={today} onChange={(e) => setFrom(e.target.value)}
              aria-invalid={tried && !!error} aria-describedby={tried && error ? errorId : undefined} className="h-11" /></div>
          <div className="grid min-w-0 gap-1"><Label htmlFor={toId} className="text-xs text-muted-foreground">ถึงวันที่</Label>
            <Input id={toId} type="date" value={to} min={`${FIRST_YEAR}-01-01`} max={today} onChange={(e) => setTo(e.target.value)}
              aria-invalid={tried && !!error} aria-describedby={tried && error ? errorId : undefined} className="h-11" /></div>
        </div>
        {tried && error && <p id={errorId} role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="h-11">ใช้ช่วงวันที่นี้</Button>
      </form>
    </section>
  </div>;
}
