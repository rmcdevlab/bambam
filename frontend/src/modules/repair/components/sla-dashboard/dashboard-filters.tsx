"use client";

import { useId, useState, type ReactNode } from "react";
import { Building2, Calendar, ChevronDown, Layers, LayoutGrid, UserRound, UsersRound, X, type LucideIcon } from "lucide-react";
import { OptionList, SEARCH_THRESHOLD, type PickerOption } from "@/components/shared/picker";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { useIsDesktop } from "@/components/shared/use-media-query";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { DashboardPeriod, DashboardQuery, DashboardSource, SlaDashboard } from "../../types";

// Owner 2026-12-11: the dashboard filters are no longer a row of dropdown pills. One filter bar:
// ช่วงเวลา + การแก้ไข as segmented controls (≤ 5 choices, always visible; ช่วงเวลา is 3 + 2 on phones) · อาคาร / ชั้น / ประเภทงาน / ผู้รับผิดชอบ as
// labelled scope fields (label over value) that open the system option list — menu under the field on desktop,
// bottom sheet on phones, search when long. ชั้น stays in place, disabled until an อาคาร is picked.

const PERIODS: { value: DashboardPeriod; label: string }[] = [
  { value: "30d", label: "30 วันล่าสุด" }, { value: "month", label: "เดือนนี้" }, { value: "prev", label: "เดือนก่อน" },
  { value: "quarter", label: "ไตรมาสนี้" }, { value: "year", label: "ปีนี้" },
];
const SOURCES = [{ value: "all", label: "ทั้งหมด" }, { value: "technician", label: "ส่งช่าง" }, { value: "team", label: "ทีมแก้เอง" }];
const ALL = "all";

export function DashboardFilters({ data, query, set }: { data: SlaDashboard | null; query: DashboardQuery; set: (p: Partial<DashboardQuery>) => void }) {
  const f = data?.filters;
  const floors = f?.floors.filter((x) => x.buildingId === query.buildingId) ?? [];
  return <section aria-label="ตัวกรองแดชบอร์ด" className="mb-5 rounded-2xl border bg-card shadow-card">
    <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b px-3.5 py-3 sm:px-4.5">
      <FilterGroup icon={Calendar} label="ช่วงเวลา" className="max-sm:w-full">
        <SegmentedControl label="ช่วงเวลา" value={query.period ?? "30d"} options={PERIODS} onValueChange={(v) => set({ period: v as DashboardPeriod })}
          className="max-sm:grid max-sm:grid-cols-6 max-sm:rounded-3xl" itemClassName="flex-none px-3.5 max-sm:col-span-2 max-sm:px-2 max-sm:nth-[n+4]:col-span-3" />
      </FilterGroup>
      <FilterGroup icon={UsersRound} label="การแก้ไข" className="max-sm:w-full lg:ml-auto">
        <SegmentedControl label="การแก้ไข" value={query.source ?? ALL} options={SOURCES}
          onValueChange={(v) => set({ source: v === ALL ? undefined : (v as DashboardSource) })} className="max-sm:w-full" itemClassName="sm:flex-none sm:px-4" />
      </FilterGroup>
    </div>
    <div className="grid grid-cols-2 gap-2 p-2.5 sm:p-3 lg:grid-cols-4">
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
      <ScopeField icon={UserRound} label="ผู้รับผิดชอบ" value={query.responsible ?? ALL} defaultValue={ALL}
        options={[{ value: ALL, label: "ทั้งหมด" }, { value: "in_house", label: "ช่างของบริษัท" }, { value: "outside", label: "ช่างภายนอก / CPO" },
          ...(f?.technicians.map((t) => ({ value: t.id, label: t.name })) ?? [])]}
        onValueChange={(v) => set({ responsible: v === ALL ? undefined : v })} searchPlaceholder="ค้นหาชื่อช่าง" emptyText="ไม่พบผู้รับผิดชอบที่ค้นหา" />
    </div>
  </section>;
}

function FilterGroup({ icon: Icon, label, className, children }: { icon: LucideIcon; label: string; className?: string; children: ReactNode }) {
  return <div className={cn("flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3", className)}>
    <span aria-hidden className="flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-muted-foreground"><Icon className="size-4" />{label}</span>
    {children}
  </div>;
}

/** A scope filter: icon tile · label over the picked value; opens the option list (popover / bottom sheet). Active = tinted + clear. */
function ScopeField({ icon: Icon, label, value, defaultValue, options, onValueChange, disabledText, context, searchPlaceholder, emptyText }: {
  icon: LucideIcon; label: string; value: string; defaultValue: string; options: PickerOption[]; onValueChange: (v: string) => void;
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

  const trigger = <button type="button" disabled={disabled} aria-haspopup={desktop ? "listbox" : "dialog"} aria-expanded={open} aria-controls={listId}
    aria-label={`${label}: ${disabledText ?? current?.label ?? ""}`} onClick={desktop ? undefined : () => setOpen(true)}
    className={cn("group flex h-14 w-full min-w-0 items-center gap-2.5 rounded-xl border pl-2 text-left outline-none transition-colors",
      "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 aria-expanded:border-ring aria-expanded:ring-3 aria-expanded:ring-ring/20",
      "disabled:cursor-not-allowed disabled:border-dashed disabled:bg-transparent",
      active ? "border-primary/35 bg-secondary pr-11" : "border-input bg-card pr-3 hover:border-foreground/30 hover:bg-muted/40")}>
    <span aria-hidden className={cn("grid size-9.5 shrink-0 place-items-center rounded-lg transition-colors max-sm:size-8.5",
      active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground group-hover:text-foreground group-disabled:bg-muted/60 group-disabled:group-hover:text-muted-foreground")}>
      <Icon className="size-4.5" />
    </span>
    <span className="min-w-0 flex-1">
      <span className={cn("block text-xs leading-4", active ? "text-secondary-foreground/75" : "text-muted-foreground")}>{label}</span>
      <span className={cn("block truncate text-sm leading-5", disabled ? "text-muted-foreground" : "font-semibold", active && "text-secondary-foreground")}>{disabledText ?? current?.label}</span>
    </span>
    {!active && !disabled && <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded:rotate-180 group-aria-expanded:text-primary" />}
  </button>;

  const list = <OptionList listId={listId} options={options} value={value} onPick={pick} searchable={searchable} size={desktop ? "menu" : "sheet"}
    label={label} searchPlaceholder={searchPlaceholder} emptyText={emptyText} />;

  return <div className="relative min-w-0">
    {desktop ? <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" side="bottom" sideOffset={6} collisionPadding={12}
        className="max-h-[min(30rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) min-w-72 gap-0 overflow-hidden rounded-md border p-1.5 shadow-float ring-0">{list}</PopoverContent>
    </Popover> : <>
      {trigger}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" showCloseButton={false} className="max-h-5/6 gap-0 rounded-t-3xl px-4 pt-2 pb-8">
          <span aria-hidden className="mx-auto mb-2 h-1.5 w-10 shrink-0 rounded-full bg-input" />
          <div className="mb-3 flex shrink-0 items-center gap-2">
            <div className="min-w-0 flex-1"><SheetTitle className="font-heading text-lg font-semibold">{label}</SheetTitle>
              <SheetDescription className={cn("text-xs text-muted-foreground", !context && "sr-only")}>{context ?? `กรองแดชบอร์ดตาม${label}`}</SheetDescription></div>
            <SheetClose asChild><Button type="button" variant="secondary" size="icon" aria-label="ปิด" className="bg-muted text-foreground"><X /></Button></SheetClose>
          </div>
          {list}
        </SheetContent>
      </Sheet>
    </>}
    {active && <button type="button" onClick={() => onValueChange(defaultValue)} aria-label={`ล้างตัวกรอง${label}`}
      className="group/clear absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-full outline-none">
      <span aria-hidden className="grid size-7 place-items-center rounded-full text-secondary-foreground transition-colors group-hover/clear:bg-primary/15 group-focus-visible/clear:ring-3 group-focus-visible/clear:ring-ring/30">
        <X className="size-4" />
      </span>
    </button>}
  </div>;
}
