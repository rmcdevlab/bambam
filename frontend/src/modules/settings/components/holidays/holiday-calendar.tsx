"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Pencil, Plus, Trash2, TreePalm } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatLongDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isWeekend, shiftDay, weekday } from "@/lib/working-calendar";
import type { Holiday } from "../../types";

// repair CR-095 (owner 2026-12-23): the calendar view of ปฏิทินวันหยุด — the year as 12 desk-calendar months, weeks
// from Monday so Saturday / Sunday sit together. Patterns carry meaning (globals.css `hc-*`): stripes = holiday on a
// working day, dashed = holiday on a weekend, dots = weekend. Consecutive holidays join into one ribbon; a run of
// three or more days off with a holiday in it gets "หยุดยาว n วัน". A free day adds, a holiday opens แก้ไข / ลบ.

const MONTH = new Intl.DateTimeFormat("th-TH", { month: "long", timeZone: "UTC" });
// CR-099 (owner 2026-12-24): weeks start on Sunday, like the car-booking calendars.
const WEEK = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const isWeekendColumn = (i: number) => i === 0 || i === 6;
const pad = (n: number) => String(n).padStart(2, "0");
export const longDay = (day: string) => formatLongDate(`${day}T00:00:00+07:00`);

type Props = {
  year: number;
  items: Holiday[];
  today: string;
  /** The day just added or moved: it stamps in once. */
  fresh: string | null;
  onAdd: (day: string) => void;
  onEdit: (h: Holiday) => void;
  onRemove: (h: Holiday) => void;
};

export function HolidayCalendar({ year, items, today, fresh, onAdd, onEdit, onRemove }: Props) {
  const byDay = new Map(items.map((h) => [h.day, h]));
  const long = longBreaks(items, byDay);
  const thisMonth = today.startsWith(`${year}-`) ? Number(today.slice(5, 7)) : 0;
  const current = useRef<HTMLElement>(null);

  // Phones stack the months: open on this month instead of January.
  useEffect(() => {
    if (current.current && window.matchMedia("(max-width: 639px)").matches) current.current.scrollIntoView({ block: "start" });
  }, [year]);

  return (
    <div className="p-3 sm:p-4 lg:p-5">
      <Legend />
      <div className="mt-4 grid grid-cols-1 gap-x-3 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
          const prefix = `${year}-${pad(m)}-`, list = items.filter((h) => h.day.startsWith(prefix));
          const isNow = m === thisMonth;
          return (
            <section key={m} ref={isNow ? current : undefined} aria-label={`${MONTH.format(Date.UTC(year, m - 1, 1))} ${year + 543}`}
              className={cn("relative min-w-0 scroll-mt-24 rounded-lg border bg-card px-2.5 pt-4 pb-3", isNow && "border-primary/45 shadow-card")}>
              <Rings />
              <header className="flex items-baseline gap-2 px-1 pb-2">
                <h3 className={cn("font-heading text-base font-semibold", isNow && "text-primary")}>{MONTH.format(Date.UTC(year, m - 1, 1))}</h3>
                {isNow && <span className="rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-medium text-secondary-foreground">เดือนนี้</span>}
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">{list.length ? `หยุด ${list.length} วัน` : ""}</span>
              </header>
              <MonthGrid year={year} month={m} byDay={byDay} today={today} fresh={fresh} onAdd={onAdd} onEdit={onEdit} onRemove={onRemove} />
              {list.length === 0 ? (
                <p className="mt-2 border-t px-1 pt-2.5 text-xs text-muted-foreground">ไม่มีวันหยุด · ทำงานครบทุกวันจันทร์–ศุกร์</p>
              ) : (
                <ul className="mt-2 space-y-0.5 border-t pt-2">
                  {list.map((h) => (
                    <li key={h.id}>
                      <HolidayMenu h={h} onEdit={onEdit} onRemove={onRemove}>
                        <button type="button" aria-label={`ตัวเลือกของ ${h.name} ${longDay(h.day)}`}
                          className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-1 py-1 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/30">
                          <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-md text-xs font-semibold tabular-nums",
                            h.weekend ? "hc-holiday-weekend" : "hc-holiday", h.day < today && "hc-past")}>{Number(h.day.slice(8))}</span>
                          <span className={cn("min-w-0 flex-1 truncate", h.day < today && "text-muted-foreground")}>{h.name}</span>
                          {long.get(h.day) && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-medium text-secondary-foreground">
                              <TreePalm className="size-3.5" aria-hidden />หยุดยาว {long.get(h.day)} วัน
                            </span>
                          )}
                        </button>
                      </HolidayMenu>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function MonthGrid({ year, month, byDay, today, fresh, onAdd, onEdit, onRemove }: Omit<Props, "items"> & { month: number; byDay: Map<string, Holiday> }) {
  const first = `${year}-${pad(month)}-01`, lead = weekday(first), count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));

  return (
    <table className="w-full table-fixed border-separate border-spacing-y-1 text-sm">
      <thead>
        <tr>{WEEK.map((d, i) => <th key={d} scope="col" className={cn("pb-1 text-xs font-medium", isWeekendColumn(i) ? "text-muted-foreground" : "text-foreground")}><abbr title={`วัน${FULL_WEEK[i]}`} className="no-underline">{d}</abbr></th>)}</tr>
      </thead>
      <tbody>
        {weeks.map((week, w) => (
          <tr key={w}>
            {week.map((day, i) => {
              if (!day) return <td key={i} />;
              const h = byDay.get(day), weekend = isWeekendColumn(i), past = day < today, isToday = day === today;
              // A ribbon: neighbouring holidays in the same week join (no gap, no inner corners).
              const joinL = !!h && i > 0 && byDay.has(shiftDay(day, -1)), joinR = !!h && i < 6 && byDay.has(shiftDay(day, 1));
              const face = (
                <span className={cn("hc-day relative grid h-10 place-items-center rounded-md tabular-nums",
                  joinL ? "ml-0 rounded-l-none" : "ml-0.5", joinR ? "mr-0 rounded-r-none" : "mr-0.5",
                  h ? cn(weekend ? "hc-holiday-weekend" : "hc-holiday", "font-semibold", past && "hc-past")
                    : cn(weekend ? "hc-weekend text-muted-foreground" : "group-hover:bg-secondary", past && !weekend && "text-muted-foreground"),
                  isToday && (h ? "ring-2 ring-inset ring-primary-foreground/85" : "font-semibold text-primary ring-2 ring-inset ring-primary"),
                  fresh === day && "hc-stamp")}>
                  {Number(day.slice(8))}
                  {!h && <Plus className="absolute top-0.5 right-0.5 size-3 text-primary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />}
                </span>
              );
              return (
                <td key={i} className="p-0">
                  {h ? (
                    <HolidayMenu h={h} onEdit={onEdit} onRemove={onRemove}>
                      <button type="button" aria-label={`${longDay(day)} · วันหยุด ${h.name}`} title={h.name}
                        className="group block w-full rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/40">{face}</button>
                    </HolidayMenu>
                  ) : (
                    <button type="button" aria-label={`เพิ่มวันหยุด ${longDay(day)}${isToday ? " (วันนี้)" : ""}`} onClick={() => onAdd(day)}
                      className="group block w-full rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/40">{face}</button>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const FULL_WEEK = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];

function HolidayMenu({ h, onEdit, onRemove, children }: { h: Holiday; onEdit: (h: Holiday) => void; onRemove: (h: Holiday) => void; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56 max-w-72">
        <DropdownMenuLabel className="font-normal">
          <span className="block font-medium text-foreground">{h.name}</span>
          <span className="block text-xs text-muted-foreground">{longDay(h.day)}{h.weekend ? " · ตรงกับเสาร์–อาทิตย์" : ""}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="min-h-10" onSelect={() => onEdit(h)}><Pencil aria-hidden />แก้ไข</DropdownMenuItem>
        <DropdownMenuItem className="min-h-10" variant="destructive" onSelect={() => onRemove(h)}><Trash2 aria-hidden />ลบ</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Two binder rings: the months read as pages of a desk calendar. */
function Rings() {
  return (
    <>
      {["left-1/4", "right-1/4"].map((side) => (
        <span key={side} aria-hidden className={cn("absolute -top-2 h-4 w-2 rounded-full border-2 border-muted-foreground/45 bg-card", side)} />
      ))}
    </>
  );
}

function Legend() {
  const swatch = "inline-block size-4 shrink-0 rounded-sm";
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn(swatch, "hc-holiday")} />วันหยุด (ไม่นับใน SLA)</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn(swatch, "hc-holiday-weekend")} />วันหยุดตรงเสาร์–อาทิตย์</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn(swatch, "hc-weekend border")} />เสาร์–อาทิตย์</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn(swatch, "ring-2 ring-inset ring-primary")} />วันนี้</span>
      <span className="inline-flex items-center gap-1.5 sm:ml-auto"><Plus className="size-4 text-primary" aria-hidden />เลือกวันที่ว่างเพื่อเพิ่มวันหยุด</span>
    </div>
  );
}

/** Holiday → length of its run of days off (weekends + holidays), on the run's first holiday only, when ≥ 3 days. */
function longBreaks(items: Holiday[], byDay: Map<string, Holiday>) {
  const off = (d: string) => isWeekend(d) || byDay.has(d), out = new Map<string, number>();
  for (const h of items) {
    let start = h.day, end = h.day;
    while (off(shiftDay(start, -1))) start = shiftDay(start, -1);
    while (off(shiftDay(end, 1))) end = shiftDay(end, 1);
    const firstHoliday = items.find((x) => x.day >= start && x.day <= end);
    const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
    if (days >= 3 && firstHoliday?.day === h.day) out.set(h.day, days);
  }
  return out;
}
