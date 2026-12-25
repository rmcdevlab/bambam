"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  MapPin,
  RotateCw,
  Search,
  User,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { INITIAL_ADMIN_VEHICLES, resolveVehicleImage, type AdminVehicle } from "../vehicles/storage";

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];
const WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const VEHICLE_GROUPS = ["รถทั้งหมด", "CPAC", "SSB"] as const;
const DEPARTMENTS = ["ทั่วไป", "Smart Structure Business"] as const;

type DayStat = {
  day: number;
  failedSearches: number;
  available: number;
  unavailable: number;
};

function formatMonthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${THAI_MONTHS[m - 1] || m} ${y + 543}`;
}

function formatMonthShortLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${THAI_MONTHS_SHORT[m - 1] || m} ${y + 543}`;
}

function buildDayStats(ym: string, group: string, dept: string): DayStat[] {
  const [y, m] = ym.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const groupFactor = group === "CPAC" ? 0.65 : group === "SSB" ? 0.35 : 1;
  const deptFactor = dept === "Smart Structure Business" ? 0.5 : 1;

  // Deterministic seed pattern modeled on the reference heatmap
  const baseFailed: Record<number, number> = {
    1: 3, 2: 6, 3: 4, 4: 3, 15: 1, 17: 7, 18: 10, 21: 5, 22: 4,
  };
  const baseAvailable: Record<number, number> = {
    1: 1, 2: 2, 3: 0, 4: 0, 5: 8, 6: 10, 7: 9, 8: 4, 9: 0, 10: 2,
    11: 2, 12: 9, 13: 10, 14: 4, 15: 4, 16: 8, 17: 0, 18: 0, 19: 3, 20: 8,
    21: 0, 22: 0, 23: 0, 24: 4, 25: 4, 26: 7, 27: 7, 28: 5, 29: 6, 30: 3, 31: 2,
  };

  return Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const rawFailed = baseFailed[day] || 0;
    const failedSearches = Math.round(rawFailed * groupFactor * deptFactor);
    const totalCars = 10;
    const avail = Math.min(totalCars, Math.max(0, baseAvailable[day] ?? ((day * 3 + m) % 10)));
    return {
      day,
      failedSearches,
      available: avail,
      unavailable: totalCars - avail,
    };
  });
}

function getHeatBadgeClass(count: number, maxCount: number) {
  if (count <= 0 || maxCount <= 0) return "";
  const pct = (count / maxCount) * 100;
  if (pct > 80) return "border-rose-500 bg-rose-500 text-white shadow-sm";
  if (pct > 40) return "border-orange-400 bg-orange-400 text-white shadow-2xs";
  if (pct > 20) return "border-orange-300 bg-orange-100 text-orange-900";
  return "border-rose-200 bg-rose-50 text-rose-800";
}

type SearchDetailRow = {
  id: string;
  searchedAt: string;
  userName: string;
  userId: string;
  department: string;
  pickupText: string;
  returnText: string;
  duration: string;
};

const SAMPLE_SEARCH_USERS = [
  { name: "พรรัศมี สีสัมพันธ", uid: "pornrase" },
  { name: "กฤตยา ศิริเจริญศรี", uid: "kritayar" },
  { name: "เอกรินทร์ สุวรรณวงษ์", uid: "ekkarins" },
  { name: "ตระกูล จึง", uid: "trakoolg" },
  { name: "ณัฐธิดา ศรีสุข", uid: "natthida" },
  { name: "ธนกร พัฒนากูล", uid: "thanakorn" },
];

function buildSearchDetails(day: DayStat, monthYm: string, dept: string): SearchDetailRow[] {
  const [, m] = monthYm.split("-").map(Number);
  const mLabel = THAI_MONTHS_SHORT[(m || 1) - 1] || "";
  const yLabel = Number(monthYm.split("-")[0]) + 543;
  return Array.from({ length: Math.max(day.failedSearches, 12) }, (_, i) => {
    const u = SAMPLE_SEARCH_USERS[(day.day + i) % SAMPLE_SEARCH_USERS.length];
    const hour = String(8 + ((i * 2) % 9)).padStart(2, "0");
    const min = String((i * 17) % 60).padStart(2, "0");
    const isMulti = i % 2 === 1;
    const retDay = isMulti ? day.day + 1 : day.day;
    return {
      id: `sr-${day.day}-${i}`,
      searchedAt: `${String(Math.max(1, day.day - (i % 2))).padStart(2, "0")} ${mLabel} ${yLabel} ${hour}:${min}`,
      userName: u.name,
      userId: u.uid,
      department: dept,
      pickupText: `${String(day.day).padStart(2, "0")} ${mLabel} ${yLabel} ${isMulti ? "08:00" : "11:00"}`,
      returnText: `${String(retDay).padStart(2, "0")} ${mLabel} ${yLabel} 17:00`,
      duration: isMulti ? "1 วัน 9 ชม." : "6 ชม.",
    };
  });
}

export default function VehicleDemandPage() {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(defaultMonth);
  const [pickerYear, setPickerYear] = useState(now.getFullYear());
  const [monthOpen, setMonthOpen] = useState(false);
  const [vehicleGroup, setVehicleGroup] = useState<string>("รถทั้งหมด");
  const [groupOpen, setGroupOpen] = useState(false);
  const [department, setDepartment] = useState<string>("ทั่วไป");
  const [deptOpen, setDeptOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  const [searchModalDay, setSearchModalDay] = useState<DayStat | null>(null);
  const [availModalDay, setAvailModalDay] = useState<DayStat | null>(null);
  const [availTab, setAvailTab] = useState<"all" | "available" | "unavailable">("all");

  const monthRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const deptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (monthRef.current && !monthRef.current.contains(target)) setMonthOpen(false);
      if (groupRef.current && !groupRef.current.contains(target)) setGroupOpen(false);
      if (deptRef.current && !deptRef.current.contains(target)) setDeptOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const dayStats = useMemo(
    () => buildDayStats(month, vehicleGroup, department),
    [month, vehicleGroup, department],
  );

  const summary = useMemo(() => {
    const totalFailed = dayStats.reduce((s, d) => s + d.failedSearches, 0);
    const activeDays = dayStats.filter((d) => d.failedSearches > 0).length;
    const avgPerDay = activeDays > 0 ? (totalFailed / activeDays).toFixed(1) : "0.0";
    const maxDay = [...dayStats].sort((a, b) => b.failedSearches - a.failedSearches)[0];
    return {
      totalFailed,
      activeDays,
      avgPerDay,
      maxDay: maxDay && maxDay.failedSearches > 0 ? maxDay : null,
      maxCount: maxDay?.failedSearches || 0,
    };
  }, [dayStats]);

  const calendarCells = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const firstWeekday = new Date(y, m - 1, 1).getDay();
    const cells: (DayStat | null)[] = Array.from({ length: firstWeekday }, () => null);
    for (const d of dayStats) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [month, dayStats]);

  const handleRefresh = () => {
    setRefreshing(true);
    setAnimKey((k) => k + 1);
    setTimeout(() => setRefreshing(false), 500);
  };

  const handleExport = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const row = (cells: unknown[]) => cells.map(esc).join(",");
    const todayIso = new Date().toISOString().slice(0, 10);
    const lines = [
      row(["ความต้องการใช้รถที่ไม่สำเร็จ", formatMonthLabel(month), vehicleGroup, department]),
      "",
      row(["วันที่", "ค้นหาไม่สำเร็จ (ครั้ง)", "รถว่าง (คัน)", "รถไม่ว่าง (คัน)"]),
      ...dayStats.map((d) => row([`${d.day} ${formatMonthLabel(month)}`, d.failedSearches, d.available, d.unavailable])),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vehicle-demand-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 pt-4 pb-12 lg:px-8 lg:pt-6">
      {/* Header */}
      <div className="space-y-1">
        <Link
          href="/dashboard/car"
          aria-label="กลับหน้าแดชบอร์ดจองรถ"
          className="size-11 shrink-0 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/30 motion-reduce:transition-none -ml-2.5 hidden lg:inline-grid"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-6 shrink-0 text-rose-500" />
              <h1 className="font-heading text-xl font-bold text-foreground sm:text-2xl">
                ความต้องการใช้รถที่ไม่สำเร็จ
              </h1>
            </div>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              แสดงสถิติการค้นหารถที่ไม่พบรถว่างในช่วงเวลาที่ต้องการ ใช้สำหรับวิเคราะห์ความต้องการใช้งานรถที่เกินกำลัง
            </p>
          </div>
          <div className="flex shrink-0 items-center justify-start gap-2 sm:justify-end">
            <Button variant="outline" className="h-10" onClick={handleRefresh} disabled={refreshing}>
              <RotateCw className={refreshing ? "animate-spin" : ""} aria-hidden />
              <span>รีเฟรช</span>
            </Button>
            <Button variant="outline" className="h-10" onClick={handleExport}>
              <Download aria-hidden />
              <span>ส่งออก</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <section className="flex flex-wrap items-center gap-2.5 rounded-2xl border bg-card p-3 shadow-card sm:p-4">
        <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-nowrap sm:items-center sm:gap-2.5">
          {/* Month Picker */}
          <div ref={monthRef} className="relative flex min-w-0 items-center gap-2">
            <span className="hidden text-xs font-semibold text-muted-foreground sm:inline">เลือกเดือน:</span>
            <button
              type="button"
              onClick={() => {
                const [y] = month.split("-").map(Number);
                if (y) setPickerYear(y);
                setMonthOpen((v) => !v);
              }}
              className="inline-flex h-10 w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold whitespace-nowrap text-foreground shadow-2xs transition hover:bg-slate-50 sm:w-auto sm:justify-start sm:gap-2 sm:px-3 sm:text-sm"
            >
              <Calendar className="size-3.5 shrink-0 text-muted-foreground sm:size-4" />
              <span className="truncate sm:hidden">{formatMonthShortLabel(month)}</span>
              <span className="hidden sm:inline">{formatMonthLabel(month)}</span>
            </button>
            {monthOpen && (
              <div className="absolute top-full left-0 z-40 mt-1.5 w-64 rounded-2xl border bg-white p-3 shadow-xl animate-in fade-in-0 zoom-in-95 duration-150">
                <div className="mb-2.5 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y - 1)}
                    className="grid size-8 place-items-center rounded-lg border bg-white text-slate-600 hover:bg-slate-50"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <span className="text-sm font-bold text-foreground">พ.ศ. {pickerYear + 543}</span>
                  <button
                    type="button"
                    onClick={() => setPickerYear((y) => y + 1)}
                    className="grid size-8 place-items-center rounded-lg border bg-white text-slate-600 hover:bg-slate-50"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {THAI_MONTHS_SHORT.map((label, idx) => {
                    const val = `${pickerYear}-${String(idx + 1).padStart(2, "0")}`;
                    const active = val === month;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          setMonth(val);
                          setAnimKey((k) => k + 1);
                          setMonthOpen(false);
                        }}
                        className={`rounded-xl px-2 py-2 text-xs font-semibold transition ${active
                            ? "bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] text-white shadow-sm"
                            : "text-slate-700 hover:bg-slate-100"
                          }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Vehicle Group Dropdown */}
          <div ref={groupRef} className="relative flex min-w-0 items-center gap-2">
            <span className="hidden text-xs font-semibold text-muted-foreground sm:inline">กลุ่มรถ:</span>
            <button
              type="button"
              onClick={() => setGroupOpen((v) => !v)}
              className="inline-flex h-10 w-full min-w-0 items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-foreground shadow-2xs transition hover:bg-slate-50 sm:w-auto sm:min-w-[120px] sm:gap-2 sm:px-3 sm:text-sm"
            >
              <span className="truncate">{vehicleGroup}</span>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground sm:size-4" />
            </button>
            {groupOpen && (
              <div className="absolute top-full left-0 z-40 mt-1.5 w-40 rounded-xl border bg-white p-1 shadow-xl">
                {VEHICLE_GROUPS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setVehicleGroup(g);
                      setAnimKey((k) => k + 1);
                      setGroupOpen(false);
                    }}
                    className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition ${vehicleGroup === g ? "bg-blue-50 font-semibold text-primary" : "text-slate-700 hover:bg-slate-50"
                      }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Department Dropdown */}
          <div ref={deptRef} className="relative flex min-w-0 items-center gap-2">
            <span className="hidden text-xs font-semibold text-muted-foreground sm:inline">สังกัดผู้จอง:</span>
            <button
              type="button"
              onClick={() => setDeptOpen((v) => !v)}
              className="inline-flex h-10 w-full min-w-0 items-center justify-between gap-1 rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-foreground shadow-2xs transition hover:bg-slate-50 sm:w-auto sm:min-w-[140px] sm:gap-2 sm:px-3 sm:text-sm"
            >
              <span className="truncate">{department}</span>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground sm:size-4" />
            </button>
            {deptOpen && (
              <div className="absolute top-full right-0 z-40 mt-1.5 w-56 rounded-xl border bg-white p-1 shadow-xl sm:right-auto sm:left-0">
                {DEPARTMENTS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setDepartment(d);
                      setAnimKey((k) => k + 1);
                      setDeptOpen(false);
                    }}
                    className={`block w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition ${department === d ? "bg-blue-50 font-semibold text-primary" : "text-slate-700 hover:bg-slate-50"
                      }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
          </div>

        </div>
      </section>

      {/* 4 KPI Cards */}
      <style jsx>{`
        @keyframes dashNumFade {
          from {
            opacity: 0;
            transform: translateY(6px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .dash-num {
          animation: dashNumFade 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
      `}</style>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <div className="text-xs font-medium text-muted-foreground">จำนวนการค้นหาที่ไม่สำเร็จ</div>
          <div
            key={`k1-${animKey}-${month}`}
            className="dash-num mt-2 flex items-center gap-1.5 text-2xl font-bold tabular-nums text-rose-600"
          >
            <AlertTriangle className="size-5 shrink-0" />
            <span>{summary.totalFailed} ครั้ง</span>
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <div className="text-xs font-medium text-muted-foreground">วันที่มีการค้นหา</div>
          <div
            key={`k2-${animKey}-${month}`}
            className="dash-num mt-2 text-2xl font-bold tabular-nums text-foreground"
            style={{ animationDelay: "40ms" }}
          >
            {summary.activeDays} วัน
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <div className="text-xs font-medium text-muted-foreground">เฉลี่ยต่อวัน</div>
          <div
            key={`k3-${animKey}-${month}`}
            className="dash-num mt-2 text-2xl font-bold tabular-nums text-foreground"
            style={{ animationDelay: "80ms" }}
          >
            {summary.avgPerDay} ครั้ง
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-card">
          <div className="text-xs font-medium text-muted-foreground">วันที่มีการค้นหาสูงสุด</div>
          <div
            key={`k4-${animKey}-${month}`}
            className="dash-num mt-2 text-2xl font-bold tabular-nums text-foreground"
            style={{ animationDelay: "120ms" }}
          >
            {summary.maxDay ? `${summary.maxDay.failedSearches} ครั้ง` : "0 ครั้ง"}
          </div>
          {summary.maxDay && (
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              วันที่ {summary.maxDay.day} {formatMonthLabel(month)}
            </div>
          )}
        </div>
      </section>

      {/* Calendar Heatmap */}
      <section className="rounded-2xl border bg-card p-3 shadow-card sm:p-4">
        <div className="mb-3">
          <div>
            <h2 className="text-base font-bold text-foreground sm:text-lg">{formatMonthLabel(month)}</h2>
            <p className="text-xs text-muted-foreground">แสดงจำนวนครั้งที่ค้นหารถแต่ไม่พบรถว่าง</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 border-b pb-2 text-center text-xs font-semibold text-muted-foreground">
              {WEEKDAYS.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 border-l">
              {calendarCells.map((cell, idx) => (
                <div
                  key={idx}
                  className={`min-h-[92px] border-r border-b p-2 transition ${cell ? "bg-white" : "bg-slate-50/50"
                    }`}
                >
                  {cell && (
                    <div className="flex h-full flex-col justify-between gap-1.5">
                      <div className="text-right text-xs font-semibold tabular-nums text-slate-600">
                        {String(cell.day).padStart(2, "0")}
                      </div>
                      {cell.failedSearches > 0 && (
                        <button
                          key={`f-${animKey}-${month}-${cell.day}`}
                          type="button"
                          onClick={() => setSearchModalDay(cell)}
                          className={`dash-num w-full rounded-md border px-2 py-1 text-center text-[11px] font-bold transition hover:brightness-95 active:scale-[0.98] ${getHeatBadgeClass(cell.failedSearches, summary.maxCount)}`}
                          style={{ animationDelay: `${Math.min(idx * 12, 260)}ms` }}
                        >
                          {cell.failedSearches} ครั้ง
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAvailTab("all");
                          setAvailModalDay(cell);
                        }}
                        className="grid w-full grid-cols-2 overflow-hidden rounded-md border border-slate-200 text-center text-[10px] transition hover:border-slate-300 hover:shadow-2xs active:scale-[0.98]"
                      >
                        <div className="bg-emerald-50/80 pt-1.5 pb-0.5 text-emerald-700">
                          <div className="text-[9px] leading-tight">ว่าง</div>
                          <div
                            key={`av-${animKey}-${month}-${cell.day}`}
                            className="dash-num font-bold tabular-nums"
                            style={{ animationDelay: `${Math.min(idx * 12, 260)}ms` }}
                          >
                            {cell.available}
                          </div>
                        </div>
                        <div className="border-l border-slate-200 bg-rose-50/80 pt-1.5 pb-0.5 text-rose-700">
                          <div className="text-[9px] leading-tight">ไม่ว่าง</div>
                          <div
                            key={`un-${animKey}-${month}-${cell.day}`}
                            className="dash-num font-bold tabular-nums"
                            style={{ animationDelay: `${Math.min(idx * 12, 260)}ms` }}
                          >
                            {cell.unavailable}
                          </div>
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Legend */}
      <section className="rounded-2xl border bg-card p-4 shadow-card">
        <h3 className="mb-3 text-sm font-bold text-foreground">คำอธิบายสี (ความถี่การค้นหา)</h3>
        <div className="flex flex-nowrap items-center gap-4 overflow-x-auto pb-1 text-xs sm:flex-wrap sm:overflow-visible sm:pb-0">
          <div className="flex shrink-0 items-center gap-2">
            <span className="size-6 rounded-md border bg-white" />
            <div>
              <div className="whitespace-nowrap font-semibold text-foreground">ไม่มีข้อมูล</div>
              <div className="whitespace-nowrap text-[11px] text-muted-foreground">ไม่มีการค้นหา</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="size-6 rounded-md border border-rose-200 bg-rose-50" />
            <div>
              <div className="whitespace-nowrap font-semibold text-foreground">น้อย</div>
              <div className="whitespace-nowrap text-[11px] text-muted-foreground">1–20% ของค่าสูงสุด</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="size-6 rounded-md border border-orange-300 bg-orange-100" />
            <div>
              <div className="whitespace-nowrap font-semibold text-foreground">ปานกลาง</div>
              <div className="whitespace-nowrap text-[11px] text-muted-foreground">21–40% ของค่าสูงสุด</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="size-6 rounded-md border border-orange-400 bg-orange-400" />
            <div>
              <div className="whitespace-nowrap font-semibold text-foreground">มาก</div>
              <div className="whitespace-nowrap text-[11px] text-muted-foreground">41–80% ของค่าสูงสุด</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="size-6 rounded-md border border-rose-500 bg-rose-500" />
            <div>
              <div className="whitespace-nowrap font-semibold text-foreground">มากที่สุด</div>
              <div className="whitespace-nowrap text-[11px] text-muted-foreground">80%+ ของค่าสูงสุด</div>
            </div>
          </div>
        </div>
      </section>

      {/* Modal 1: Failed Search Details (Image 1) */}
      {searchModalDay && (() => {
        const rows = buildSearchDetails(searchModalDay, month, department);
        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3 backdrop-blur-[2px] sm:p-4"
            onClick={() => setSearchModalDay(null)}
          >
            <div
              className="flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
                <div className="flex items-start gap-2 text-base font-bold text-foreground sm:items-center">
                  <Search className="mt-1 size-4.5 shrink-0 text-sky-600 sm:mt-0" />
                  <div className="leading-snug">
                    <span>รายละเอียดการค้นหา</span>
                    <span className="hidden sm:inline"> - </span>
                    <span className="block text-sm font-semibold text-muted-foreground sm:inline sm:text-base sm:font-bold sm:text-foreground">
                      วันที่ {String(searchModalDay.day).padStart(2, "0")} {formatMonthLabel(month)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="ปิด"
                  onClick={() => setSearchModalDay(null)}
                  className="grid size-8 place-items-center rounded-full border bg-slate-50 text-slate-600 hover:bg-slate-100"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 sm:text-sm">
                  <AlertTriangle className="size-4 shrink-0 text-amber-600" />
                  <span>
                    พบ {rows.length} รายการที่ค้นหาแต่ไม่พบรถว่าง (สังกัด: {department})
                  </span>
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto rounded-xl border sm:block">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="px-3.5 py-2.5">เวลาที่ค้นหา</th>
                        <th className="px-3.5 py-2.5">ผู้ใช้</th>
                        <th className="px-3.5 py-2.5">สังกัด</th>
                        <th className="px-3.5 py-2.5">ช่วงเวลาที่ต้องการ</th>
                        <th className="px-3.5 py-2.5 text-right">ระยะเวลา</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {rows.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-3 whitespace-nowrap font-medium text-slate-700">{r.searchedAt}</td>
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                              <User className="size-3.5 shrink-0 text-sky-600" />
                              <span>{r.userName}</span>
                            </div>
                            <div className="pl-5 text-[11px] text-muted-foreground">{r.userId}</div>
                          </td>
                          <td className="px-3.5 py-3">
                            <span className="text-[11px] font-semibold text-foreground">
                              {r.department}
                            </span>
                          </td>
                          <td className="px-3.5 py-3 whitespace-nowrap text-[11px] text-slate-700">
                            <div className="flex items-center gap-1 text-emerald-700">
                              <Clock className="size-3 shrink-0" />
                              <span>รับ: {r.pickupText}</span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1 text-rose-600">
                              <Clock className="size-3 shrink-0" />
                              <span>คืน: {r.returnText}</span>
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-right whitespace-nowrap">
                            <span className="text-[11px] font-semibold text-foreground">
                              {r.duration}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="space-y-2.5 sm:hidden">
                  {rows.map((r) => (
                    <div key={r.id} className="space-y-2 rounded-xl border bg-white p-3 text-xs shadow-2xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <User className="size-3.5 text-sky-600" />
                            <span>{r.userName}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">{r.userId} · {r.searchedAt}</div>
                        </div>
                        <span className="shrink-0 text-[11px] font-semibold text-foreground">
                          {r.duration}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[11px]">
                        <div className="space-y-0.5">
                          <div className="text-emerald-700">รับ: {r.pickupText}</div>
                          <div className="text-rose-600">คืน: {r.returnText}</div>
                        </div>
                        <span className="font-semibold text-foreground">
                          {r.department}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-slate-50/70 px-4 py-3 sm:px-5">
                <span className="text-xs text-muted-foreground">ทั้งหมด {rows.length} รายการ</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal 2: Vehicle Availability Details (real 10 vehicles) */}
      {availModalDay && (() => {
        const vehicles: (AdminVehicle & { isAvailable: boolean })[] = INITIAL_ADMIN_VEHICLES.map((v, idx) => ({
          ...v,
          isAvailable: idx < availModalDay.available,
        }));
        const filtered = vehicles.filter((v) =>
          availTab === "all" ? true : availTab === "available" ? v.isAvailable : !v.isAvailable,
        );
        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3 backdrop-blur-[2px] sm:p-4"
            onClick={() => setAvailModalDay(null)}
          >
            <div
              className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b px-4 py-3 sm:px-5">
                <div className="flex items-start gap-2 text-base font-bold text-foreground sm:items-center">
                  <Car className="mt-1 size-4.5 shrink-0 text-foreground sm:mt-0" />
                  <div className="leading-snug">
                    <span>สถานะรถว่าง / ไม่ว่าง</span>
                    <span className="hidden sm:inline"> - </span>
                    <span className="block text-sm font-semibold text-muted-foreground sm:inline sm:text-base sm:font-bold sm:text-foreground">
                      วันที่ {String(availModalDay.day).padStart(2, "0")} {formatMonthLabel(month)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="ปิด"
                  onClick={() => setAvailModalDay(null)}
                  className="grid size-8 place-items-center rounded-full border bg-slate-50 text-slate-600 hover:bg-slate-100"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 border-b bg-slate-50/70 px-4 py-2.5 sm:px-5">
                <button
                  type="button"
                  onClick={() => setAvailTab("all")}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${availTab === "all" ? "border-foreground bg-foreground text-background" : "bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                >
                  ทั้งหมด ({vehicles.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAvailTab("available")}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    availTab === "available"
                      ? "border-emerald-700 bg-gradient-to-b from-emerald-500 via-emerald-600 to-emerald-700 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_6px_rgba(5,150,105,0.25)]"
                      : "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)] hover:brightness-95"
                  }`}
                >
                  ว่าง ({availModalDay.available})
                </button>
                <button
                  type="button"
                  onClick={() => setAvailTab("unavailable")}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    availTab === "unavailable"
                      ? "border-rose-700 bg-gradient-to-b from-rose-500 via-rose-600 to-rose-700 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_6px_rgba(225,29,72,0.25)]"
                      : "border-rose-200/90 bg-gradient-to-t from-rose-100/90 via-rose-50 to-white text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(190,18,60,0.06)] hover:brightness-95"
                  }`}
                >
                  ไม่ว่าง ({availModalDay.unavailable})
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {filtered.map((v, idx) => {
                    const [, mNum] = month.split("-").map(Number);
                    const mLabel = THAI_MONTHS_SHORT[(mNum || 1) - 1] || "";
                    const yLabel = Number(month.split("-")[0]) + 543;
                    const dayStr = String(availModalDay.day).padStart(2, "0");
                    const retDayStr = String(availModalDay.day + (idx % 2 === 0 ? 0 : 1)).padStart(2, "0");
                    return (
                      <div
                        key={v.id}
                        className={`rounded-xl border p-3 ${v.isAvailable ? "border-emerald-200/80 bg-emerald-50/30" : "border-rose-200/80 bg-rose-50/30"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <img
                              src={resolveVehicleImage(v.imageUrl)}
                              alt={v.model}
                              className="h-10 w-16 shrink-0 object-contain"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-foreground">{v.model}</div>
                              <div className="text-[11px] font-semibold text-muted-foreground">{v.code}</div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${v.isAvailable
                                ? "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]"
                                : "border-rose-200/90 bg-gradient-to-t from-rose-100/90 via-rose-50 to-white text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(190,18,60,0.06)]"
                              }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <img
                                  src={v.imageUrl}
                                  alt={v.model}
                                  className="h-10 w-16 shrink-0 object-contain"
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-bold text-foreground">{v.model}</div>
                                  <div className="text-[11px] font-semibold text-muted-foreground">{v.code}</div>
                                </div>
                              </div>
                              <span
                                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${v.isAvailable
                                    ? "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]"
                                    : "border-rose-200/90 bg-gradient-to-t from-rose-100/90 via-rose-50 to-white text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(190,18,60,0.06)]"
                                  }`}
                              >
                                {v.isAvailable ? "ว่าง" : "ไม่ว่าง"}
                              </span>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-slate-200/70 pt-2 text-[11px] text-slate-600">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="size-3 shrink-0 text-emerald-600" />
                                <span>รับรถ: {(v.pickupLocation || "").split("/")[0]?.trim() || "—"}</span>
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="size-3 shrink-0 text-rose-500" />
                                <span>คืนรถ: {(v.pickupLocation || "").split("/")[0]?.trim() || "—"}</span>
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
              </div>

            </div>
          </div>
        );
      })()}
    </div>
  );
}
