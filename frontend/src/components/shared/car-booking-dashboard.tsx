"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CarFront,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  RotateCw,
  Timer,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { appPath } from "@/lib/app-path";

function getDashboardVehicleImage(vehicle?: string) {
  const v = (vehicle || "").toLowerCase();
  if (v.includes("camry")) return appPath("/brand/camry.png");
  if (v.includes("vios")) return appPath("/brand/Toyota%20Vios%201.5%20Entry%20AT.png");
  if (v.includes("yaris")) return appPath("/brand/Toyota%20Yaris%201.2%20.png");
  return appPath("/brand/Toyota%20Corolla%20Altis%201.6%20G.webp");
}

type BookingLike = {
  id: string;
  bookingNumber?: string;
  vehicle?: string;
  plate?: string;
  period?: string;
  state: string;
  requesterName?: string;
  destination?: string;
  province?: string;
  costCenter?: string;
  createdAt?: number;
};

const PALETTE = [
  "#2741fa",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#64748b",
];

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

const STATUS_META: { key: string; label: string; color: string; dot: string; badge: string }[] = [
  { key: "pendingApproval", label: "รออนุมัติ", color: "bg-amber-500", dot: "bg-amber-500", badge: "border-amber-200/90 bg-gradient-to-t from-amber-100/90 via-amber-50 to-white text-amber-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(202,138,4,0.06)]" },
  { key: "waitingPickup", label: "อนุมัติแล้ว (รอรับรถ)", color: "bg-emerald-500", dot: "bg-emerald-500", badge: "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]" },
  { key: "inUse", label: "รับรถแล้ว (กำลังใช้งาน)", color: "bg-blue-600", dot: "bg-blue-600", badge: "border-blue-200/90 bg-gradient-to-t from-blue-100/90 via-blue-50 to-white text-blue-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(37,99,235,0.06)]" },
  { key: "returned", label: "คืนรถแล้ว", color: "bg-emerald-600", dot: "bg-emerald-600", badge: "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]" },
  { key: "notApproved", label: "ไม่อนุมัติ", color: "bg-rose-500", dot: "bg-rose-500", badge: "border-rose-200/90 bg-gradient-to-t from-rose-100/90 via-rose-50 to-white text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(190,18,60,0.06)]" },
  { key: "cancelled", label: "ยกเลิกแล้ว", color: "bg-slate-400", dot: "bg-slate-400", badge: "border-slate-200/90 bg-gradient-to-t from-slate-200/80 via-slate-100/70 to-white text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.06)]" },
];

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

function monthKeyFromBooking(b: BookingLike): string | null {
  if (b.createdAt) {
    const d = new Date(b.createdAt);
    if (!Number.isNaN(d.getTime())) {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    }
  }
  return null;
}

function buildFallbackBookings(): BookingLike[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const prev = new Date(y, m - 1, 1);
  const py = prev.getFullYear();
  const pm = prev.getMonth();
  const ts = (yr: number, mo: number, day: number, hr = 9) =>
    new Date(yr, mo, day, hr, 0, 0).getTime();

  return [
    { id: "d1", bookingNumber: "CB-2569-001001", vehicle: "TOYOTA CAMRY 2.5 Sport 2WD A/T", plate: "3ขข-5504", state: "pendingApproval", requesterName: "กิตติพงศ์ ใจดี", destination: "โรงงานสระบุรี", province: "สระบุรี", costCenter: "CC-1010", createdAt: ts(y, m, 22, 9) },
    { id: "d2", bookingNumber: "CB-2569-001002", vehicle: "TOYOTA Altis 1.6G 2WD A/T", plate: "4ขย-5932", state: "waitingPickup", requesterName: "ณัฐธิดา ศรีสุข", destination: "บางซื่อ", province: "กรุงเทพฯ", costCenter: "CC-1020", createdAt: ts(y, m, 22, 11) },
    { id: "d3", bookingNumber: "CB-2569-001003", vehicle: "TOYOTA Yaris Ativ 1.2 Sport 2WD A/T", plate: "4ขต-5483", state: "inUse", requesterName: "ธนกร พัฒนากูล", destination: "อมตะซิตี้", province: "ชลบุรี", costCenter: "CC-1010", createdAt: ts(y, m, 18, 8) },
    { id: "d4", bookingNumber: "CB-2569-001004", vehicle: "TOYOTA VIOS Minor Change 2019 1.5 Entry A/T", plate: "2ขจ-409", state: "returned", requesterName: "ประวิทย์ มั่นคง", destination: "คลังระยอง", province: "ระยอง", costCenter: "CC-1030", createdAt: ts(y, m, 18, 10) },
    { id: "d5", bookingNumber: "CB-2569-001005", vehicle: "TOYOTA VIOS Minor Change 2019 1.5 Entry A/T", plate: "2ขณ-4582", state: "returned", requesterName: "ศิริพร วงศ์สวัสดิ์", destination: "อยุธยา", province: "พระนครศรีอยุธยา", costCenter: "CC-1020", createdAt: ts(y, m, 15, 9) },
    { id: "d6", bookingNumber: "CB-2569-001006", vehicle: "TOYOTA Vios 1.5 Entry A/T", plate: "2ขษ-2960", state: "cancelled", requesterName: "สมชาย ทดสอบ", destination: "พระราม 9", province: "กรุงเทพฯ", costCenter: "CC-1040", createdAt: ts(y, m, 12, 14) },
    { id: "d7", bookingNumber: "CB-2569-001007", vehicle: "TOYOTA Yaris", plate: "4ขฮ-580", state: "notApproved", requesterName: "อภิชาติ สุขเจริญ", destination: "เชียงใหม่", province: "เชียงใหม่", costCenter: "CC-1050", createdAt: ts(y, m, 9, 10) },
    { id: "d8", bookingNumber: "CB-2569-001008", vehicle: "TOYOTA CAMRY 2.5 Sport 2WD A/T", plate: "4ขจ-3848", state: "returned", requesterName: "วิภาดา แสงทอง", destination: "ปทุมธานี", province: "ปทุมธานี", costCenter: "CC-1010", createdAt: ts(y, m, 5, 8) },
    // Previous month sample so switching months shows real filtered differences
    { id: "p1", bookingNumber: "CB-2569-000801", vehicle: "TOYOTA CAMRY 2.5 Sport 2WD A/T", plate: "3ขข-5504", state: "returned", requesterName: "กมล", destination: "ชลบุรี", province: "ชลบุรี", costCenter: "CC-1020", createdAt: ts(py, pm, 10, 9) },
    { id: "p2", bookingNumber: "CB-2569-000802", vehicle: "TOYOTA Vios 1.5 Entry AT", plate: "2ขผ-6343", state: "returned", requesterName: "สมชาย", destination: "ระยอง", province: "ระยอง", costCenter: "CC-1010", createdAt: ts(py, pm, 14, 13) },
    { id: "p3", bookingNumber: "CB-2569-000803", vehicle: "TOYOTA Vios 1.5 Entry AT", plate: "2ขบ-2983", state: "cancelled", requesterName: "วิภาดา", destination: "อยุธยา", province: "พระนครศรีอยุธยา", costCenter: "CC-1030", createdAt: ts(py, pm, 20, 10) },
  ];
}

export function CarBookingDashboard() {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [month, setMonth] = useState(defaultMonth);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(now.getFullYear());
  const monthPickerRef = useRef<HTMLDivElement>(null);
  const trendScrollRef = useRef<HTMLDivElement>(null);
  const [allBookings, setAllBookings] = useState<BookingLike[]>(() => buildFallbackBookings());
  const [updatedAt, setUpdatedAt] = useState("");
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [selectedCc, setSelectedCc] = useState<string | null>(null);
  const [animKey, setAnimKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = (replayAnim = false) => {
    try {
      const raw = JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]");
      if (Array.isArray(raw) && raw.length > 0) {
        const isDemo = (b: BookingLike) =>
          b.id.startsWith("admin-demo-") || b.id === "booking-wrong-side-demo";
        const cleaned = (raw as BookingLike[]).filter((b) => {
          const v = (b.vehicle || "").toLowerCase();
          return !v.includes("hilux") && !v.includes("revo");
        });
        const realOnly = cleaned.filter((b) => !isDemo(b));
        setAllBookings(
          realOnly.length > 0 ? realOnly : cleaned.length > 0 ? cleaned : buildFallbackBookings(),
        );
      } else {
        setAllBookings(buildFallbackBookings());
      }
    } catch {
      setAllBookings(buildFallbackBookings());
    }
    const t = new Date();
    setUpdatedAt(
      `${t.getDate()} ${THAI_MONTHS_SHORT[t.getMonth()]} ${t.getFullYear() + 543} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")} น.`,
    );
    if (replayAnim) {
      setRefreshing(true);
      setAnimKey((k) => k + 1);
      setTimeout(() => setRefreshing(false), 550);
    }
  };

  useEffect(() => {
    const onStorage = () => loadData(false);
    loadData(false);
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (monthPickerRef.current && !monthPickerRef.current.contains(e.target as Node)) {
        setMonthPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  useEffect(() => {
    const el = trendScrollRef.current;
    if (!el) return;
    const isCurrentMonth = month === defaultMonth;
    const targetDay = isCurrentMonth ? new Date().getDate() : 15;
    const ratio = (targetDay - 1) / 30;
    const scrollLeft = Math.max(0, ratio * el.scrollWidth - el.clientWidth / 2);
    el.scrollTo({ left: scrollLeft, behavior: "smooth" });
  }, [month, defaultMonth, animKey]);

  // Filter strictly by the selected YYYY-MM
  const monthBookings = useMemo(
    () => allBookings.filter((b) => monthKeyFromBooking(b) === month),
    [allBookings, month],
  );

  const stats = useMemo(() => {
    const total = monthBookings.length;
    const returned = monthBookings.filter((b) => b.state === "returned").length;
    const cancelled = monthBookings.filter((b) => b.state === "cancelled").length;
    const notApproved = monthBookings.filter((b) => b.state === "notApproved").length;
    const pendingApproval = monthBookings.filter((b) => b.state === "pendingApproval").length;
    const waitingPickup = monthBookings.filter((b) => b.state === "waitingPickup").length;
    const inUse = monthBookings.filter((b) => b.state === "inUse" || b.state === "approved").length;
    const active = pendingApproval + waitingPickup + inUse;

    const pct = (n: number) => (total > 0 ? ((n / total) * 100).toFixed(1) : "0.0");

    const ccMap = new Map<string, number>();
    for (const b of monthBookings) {
      const cc = (b.costCenter || "ไม่ระบุ").trim() || "ไม่ระบุ";
      ccMap.set(cc, (ccMap.get(cc) || 0) + 1);
    }
    const costCenters = [...ccMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count], idx) => ({
        name,
        count,
        pct: total > 0 ? (count / total) * 100 : 0,
        hours: count * 8,
        color: PALETTE[idx % PALETTE.length],
      }));

    const vehMap = new Map<string, { plate: string; vehicle: string; count: number }>();
    for (const b of monthBookings) {
      const plate = (b.plate || "ไม่ระบุ").trim();
      const cur = vehMap.get(plate) || { plate, vehicle: b.vehicle || "รถยนต์", count: 0 };
      cur.count += 1;
      vehMap.set(plate, cur);
    }
    const topVehicles = [...vehMap.values()].sort((a, b) => b.count - a.count).slice(0, 8);
    const maxVehicleCount = Math.max(1, ...topVehicles.map((v) => v.count));

    const days = Array.from({ length: 31 }, (_, i) => ({
      day: i + 1,
      total: 0,
      returned: 0,
      cancelled: 0,
      items: [] as BookingLike[],
    }));
    for (const b of monthBookings) {
      const d = b.createdAt ? new Date(b.createdAt).getDate() : 1;
      const slot = days[Math.min(30, Math.max(0, d - 1))];
      slot.total += 1;
      if (b.state === "returned") slot.returned += 1;
      if (b.state === "cancelled") slot.cancelled += 1;
      slot.items.push(b);
    }

    const peakDays = days
      .filter((d) => d.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
    const peakDay = peakDays[0] || null;
    const avgDaily = total / 31;

    const statusCounts: Record<string, number> = {
      pendingApproval,
      waitingPickup,
      inUse,
      returned,
      notApproved,
      cancelled,
    };

    return {
      total,
      returned,
      cancelled,
      active,
      pct,
      costCenters,
      topVehicles,
      maxVehicleCount,
      days,
      peakDay,
      peakRatio: peakDay && avgDaily > 0 ? (peakDay.total / avgDaily).toFixed(1) : "0.0",
      peakDays,
      statusCounts,
    };
  }, [monthBookings]);

  const selectedDayBookings = useMemo(() => {
    if (selectedDay === null) return [];
    return stats.days[selectedDay - 1]?.items || [];
  }, [selectedDay, stats.days]);

  const handleExportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const row = (cells: unknown[]) => cells.map(esc).join(",");
    const todayIso = new Date().toISOString().slice(0, 10);
    const lines: string[] = [
      row(["แดชบอร์ด BAMBAM (จองรถ)", `เดือน ${formatMonthLabel(month)}`, todayIso]),
      "",
      row(["ตัวชี้วัด", "ค่า"]),
      row(["การจองทั้งหมด", stats.total]),
      row(["เสร็จสิ้น", `${stats.pct(stats.returned)}% (${stats.returned})`]),
      row(["ยกเลิก", `${stats.pct(stats.cancelled)}% (${stats.cancelled})`]),
      row(["กำลังดำเนินการ", stats.active]),
      row(["รออนุมัติ", stats.statusCounts.pendingApproval || 0]),
      row(["อนุมัติแล้ว (รอรับรถ)", stats.statusCounts.waitingPickup || 0]),
      row(["รับรถแล้ว (กำลังใช้งาน)", stats.statusCounts.inUse || 0]),
      row(["ไม่อนุมัติ", stats.statusCounts.notApproved || 0]),
      row(["Lead Time เฉลี่ย (ชม.)", stats.total > 0 ? "2.4" : "0.0"]),
      row(["ระยะเวลาใช้งานเฉลี่ย (ชม.)", stats.total > 0 ? "8.0" : "0.0"]),
      "",
      row(["รายละเอียด Cost Center"]),
      row(["Cost Center", "จำนวนครั้ง", "สัดส่วน %", "ชั่วโมงใช้งาน"]),
      ...stats.costCenters.map((cc) => row([cc.name, cc.count, cc.pct.toFixed(1), cc.hours])),
      "",
      row(["การใช้งานรถ (Top 8)"]),
      row(["ทะเบียน", "รุ่นรถ", "จำนวนการจอง"]),
      ...stats.topVehicles.map((v) => row([v.plate, v.vehicle, v.count])),
      "",
      row(["วันที่มีการใช้งานสูงสุด (Top 10)"]),
      row(["วันที่", "จอง", "คืน", "ยกเลิก"]),
      ...stats.peakDays.map((d) => row([`วันที่ ${d.day} ${formatMonthLabel(month)}`, d.total, d.returned, d.cancelled])),
      "",
      row(["รายการจองรถทั้งหมด"]),
      row(["รหัสจอง", "รถ", "ทะเบียน", "ผู้จอง", "ปลายทาง", "Cost Center", "สถานะ", "วันที่สร้าง"]),
      ...monthBookings.map((b) =>
        row([
          b.bookingNumber || b.id,
          b.vehicle || "",
          b.plate || "",
          b.requesterName || "",
          [b.destination, b.province].filter(Boolean).join(" "),
          b.costCenter || "",
          STATUS_META.find((s) => s.key === b.state)?.label || b.state,
          b.createdAt ? new Date(b.createdAt).toLocaleString("th-TH") : "",
        ]),
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bambam-dashboard-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // SVG Area Chart dimensions
  const [yrNum, moNum] = month.split("-").map(Number);
  const daysInMonth = yrNum && moNum ? new Date(yrNum, moNum, 0).getDate() : 31;
  const chartW = 760;
  const chartH = 200;
  const padLeft = 34;
  const padRight = 14;
  const padY = 18;
  const maxY = Math.max(3, ...stats.days.map((d) => d.total));
  const yTicks = Array.from({ length: maxY <= 6 ? maxY + 1 : 5 }, (_, i) =>
    maxY <= 6 ? i : Math.round((i / 4) * maxY),
  );
  const dayCount = Math.max(1, daysInMonth - 1);
  const xAt = (i: number) => padLeft + (i / dayCount) * (chartW - padLeft - padRight);
  const yAt = (v: number) => chartH - padY - (v / maxY) * (chartH - padY * 2);
  const linePath = (vals: number[]) =>
    vals.slice(0, daysInMonth).map((v, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(" ");
  const areaPath = (vals: number[]) =>
    `${linePath(vals)} L${xAt(daysInMonth - 1).toFixed(1)},${(chartH - padY).toFixed(1)} L${xAt(0).toFixed(1)},${(chartH - padY).toFixed(1)} Z`;

  const donutRadius = 54;
  const donutCirc = 2 * Math.PI * donutRadius;
  let donutOffset = 0;

  return (
    <div className="space-y-3" data-testid="dashboard-car">
      {/* External Action Bar — Exact Repair Dashboard Style */}
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 ">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <p className="text-sm text-muted-foreground">ภาพรวมการใช้งานรถส่วนกลาง และการอนุมัติการจอง</p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Clock className="size-3.75 shrink-0" aria-hidden />
          <span>อัปเดตล่าสุด {updatedAt || "--:--"}</span>
        </span>
        <div className="flex gap-2">
          <Button variant="outline" className="h-11" onClick={() => loadData(true)} disabled={refreshing}>
            <RotateCw className={refreshing ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden />
            รีเฟรช
          </Button>
          <Button variant="outline" className="h-11" onClick={handleExportCsv}>
            <Download aria-hidden />
            ส่งออก
          </Button>
        </div>
      </div>

      {/* Main Dashboard Card */}
      <div className="min-w-0 space-y-4 overflow-hidden rounded-2xl border bg-card p-3 shadow-card sm:p-4">
        <style jsx>{`
          @keyframes dashNumFade {
            from {
              opacity: 0;
              transform: translateY(4px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
          @keyframes dashLineDraw {
            from {
              stroke-dashoffset: 1200;
            }
            to {
              stroke-dashoffset: 0;
            }
          }
          @keyframes dashAreaFade {
            from {
              opacity: 0;
            }
            to {
              opacity: 1;
            }
          }
          @keyframes dashBarGrow {
            from {
              transform: scaleX(0);
            }
            to {
              transform: scaleX(1);
            }
          }
          @keyframes dashDonutSweep {
            from {
              stroke-dasharray: 0 340;
            }
          }
          .dash-num {
            animation: dashNumFade 380ms cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          .dash-line {
            stroke-dasharray: 1200;
            animation: dashLineDraw 900ms cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          .dash-area {
            animation: dashAreaFade 950ms ease-out both;
          }
          .dash-bar {
            transform-origin: left center;
            animation: dashBarGrow 750ms cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          .dash-slice {
            animation: dashDonutSweep 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
          }
        `}</style>
        {/* Header inside card with larger Month Picker */}
        <div className="flex items-center justify-between gap-2 border-b pb-3 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
              <CarFront className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold leading-tight text-foreground sm:text-lg">
                แดชบอร์ดการใช้งานจองรถ
              </h2>
              <p className="truncate text-xs text-muted-foreground">ข้อมูลเดือน {formatMonthLabel(month)}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/car-booking/admin/demand"
              aria-label="ความต้องการรถ"
              title="ความต้องการรถ"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold whitespace-nowrap text-amber-800 shadow-2xs transition hover:bg-amber-100 sm:px-3.5 sm:text-sm"
            >
              <AlertTriangle className="size-4 shrink-0 text-amber-600" />
              <span className="hidden sm:inline">ความต้องการรถ</span>
            </Link>

            <div ref={monthPickerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  const [y] = month.split("-").map(Number);
                  if (y) setPickerYear(y);
                  setMonthPickerOpen((v) => !v);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-foreground shadow-2xs transition hover:bg-slate-50 sm:gap-2 sm:px-4 sm:text-sm"
              >
                <Calendar className="size-4 shrink-0 text-muted-foreground" />
                <span className="sm:hidden">{formatMonthShortLabel(month)}</span>
                <span className="hidden sm:inline">{formatMonthLabel(month)}</span>
              </button>
              {monthPickerOpen && (
                <div className="absolute top-full right-0 z-40 mt-1.5 w-64 origin-top-right rounded-2xl border bg-white p-3 shadow-xl animate-in fade-in-0 zoom-in-95 duration-150">
                  <div className="mb-2.5 flex items-center justify-between">
                    <button
                      type="button"
                      aria-label="ปีก่อนหน้า"
                      onClick={() => setPickerYear((y) => y - 1)}
                      className="grid size-8 place-items-center rounded-lg border bg-white text-slate-600 transition hover:bg-slate-50"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <span className="text-sm font-bold text-foreground">พ.ศ. {pickerYear + 543}</span>
                    <button
                      type="button"
                      aria-label="ปีถัดไป"
                      onClick={() => setPickerYear((y) => y + 1)}
                      className="grid size-8 place-items-center rounded-lg border bg-white text-slate-600 transition hover:bg-slate-50"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {THAI_MONTHS_SHORT.map((label, idx) => {
                      const value = `${pickerYear}-${String(idx + 1).padStart(2, "0")}`;
                      const active = month === value;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => {
                            setMonth(value);
                            setSelectedDay(null);
                            setAnimKey((k) => k + 1);
                            setMonthPickerOpen(false);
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
          </div>
        </div>

        {/* 6 KPI Cards — Flat Repair Dashboard Style (no gradients) */}
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
          <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
                <CarFront className="size-4" />
              </span>
              <span className="truncate text-xs font-semibold text-foreground">การจองทั้งหมด</span>
            </div>
            <div key={`k1-${animKey}-${month}`} className="dash-num mt-2.5 text-2xl font-bold tabular-nums text-foreground">
              {stats.total} <span className="text-xs font-normal text-muted-foreground">รายการ</span>
            </div>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="size-4" />
              </span>
              <span className="truncate text-xs font-semibold text-foreground">เสร็จสิ้น</span>
            </div>
            <div key={`k2-${animKey}-${month}`} className="dash-num mt-2.5 text-2xl font-bold tabular-nums text-emerald-600">
              {stats.pct(stats.returned)}%
            </div>
            <div className="text-[11px] text-muted-foreground">{stats.returned} รายการ</div>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-600">
                <XCircle className="size-4" />
              </span>
              <span className="truncate text-xs font-semibold text-foreground">ยกเลิก</span>
            </div>
            <div key={`k3-${animKey}-${month}`} className="dash-num mt-2.5 text-2xl font-bold tabular-nums text-rose-600">
              {stats.pct(stats.cancelled)}%
            </div>
            <div className="text-[11px] text-muted-foreground">{stats.cancelled} รายการ</div>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-50 text-violet-600">
                <Clock className="size-4" />
              </span>
              <span className="truncate text-xs font-semibold text-foreground">กำลังดำเนินการ</span>
            </div>
            <div key={`k4-${animKey}-${month}`} className="dash-num mt-2.5 text-2xl font-bold tabular-nums text-foreground">
              {stats.active} <span className="text-xs font-normal text-muted-foreground">รายการ</span>
            </div>
            <div className="truncate text-[11px] text-muted-foreground">รออนุมัติ + รอรับ + ใช้งาน</div>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-600">
                <Timer className="size-4" />
              </span>
              <span className="truncate text-xs font-semibold text-foreground">Lead Time เฉลี่ย</span>
            </div>
            <div key={`k5-${animKey}-${month}`} className="dash-num mt-2.5 text-2xl font-bold tabular-nums text-foreground">
              {stats.total > 0 ? "2.4" : "0.0"} <span className="text-xs font-normal text-muted-foreground">ชม.</span>
            </div>
            <div className="truncate text-[11px] text-muted-foreground">สร้างคำขอ → รับรถ</div>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-600">
                <TrendingUp className="size-4" />
              </span>
              <span className="truncate text-xs font-semibold text-foreground">ระยะเวลาใช้งาน</span>
            </div>
            <div key={`k6-${animKey}-${month}`} className="dash-num mt-2.5 text-2xl font-bold tabular-nums text-foreground">
              {stats.total > 0 ? "8.0" : "0.0"} <span className="text-xs font-normal text-muted-foreground">ชม.</span>
            </div>
            <div className="truncate text-[11px] text-muted-foreground">เฉลี่ยต่อการจอง</div>
          </div>
        </div>

        {/* Insights */}
        <div className="grid gap-2.5 rounded-xl border bg-slate-50/70 p-3 md:grid-cols-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-foreground">อัตราการยกเลิก</div>
              <p className="text-[11px] text-muted-foreground">
                ยกเลิก {stats.pct(stats.cancelled)}% ของการจองทั้งหมด ({stats.cancelled} รายการ)
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <CarFront className="mt-0.5 size-4 shrink-0 text-sky-600" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-foreground">การใช้งานรถ</div>
              <p className="text-[11px] text-muted-foreground">
                มีรถถูกจอง {stats.topVehicles.length} ทะเบียนในเดือนนี้
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <TrendingUp className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-foreground">วันพีคการจอง</div>
              <p className="text-[11px] text-muted-foreground">
                {stats.peakDay
                  ? `วันที่ ${stats.peakDay.day} มี ${stats.peakDay.total} รายการ (${stats.peakRatio}x)`
                  : "ไม่มีข้อมูลการจองในเดือนนี้"}
              </p>
            </div>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid min-w-0 gap-3 lg:grid-cols-3">
          <section className="min-w-0 rounded-xl border bg-white p-3.5 lg:col-span-2">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground">สถิติรายวันในเดือน</h3>
              <Link
                href="/car-booking"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <span>ดูรายการจอง</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div ref={trendScrollRef} className="w-full overflow-x-auto scroll-smooth">
              <svg key={`trend-${animKey}-${month}`} viewBox={`0 0 ${chartW} ${chartH}`} className="h-52 w-full min-w-[600px]">
                <defs>
                  <linearGradient id="carTotalGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2741fa" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#2741fa" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {yTicks.map((val) => {
                  const y = yAt(val);
                  return (
                    <g key={val}>
                      <line
                        x1={padLeft}
                        x2={chartW - padRight}
                        y1={y}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeDasharray={val === 0 ? undefined : "3 3"}
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-medium tabular-nums"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}
                <path d={areaPath(stats.days.map((d) => d.total))} fill="url(#carTotalGrad)" className="dash-area" />
                <path d={linePath(stats.days.map((d) => d.total))} fill="none" stroke="#2741fa" strokeWidth="2.2" className="dash-line" />
                <path d={linePath(stats.days.map((d) => d.returned))} fill="none" stroke="#10b981" strokeWidth="1.8" className="dash-line" style={{ animationDelay: "120ms" }} />
                <path d={linePath(stats.days.map((d) => d.cancelled))} fill="none" stroke="#ef4444" strokeWidth="1.8" className="dash-line" style={{ animationDelay: "220ms" }} />
                {stats.days.slice(0, daysInMonth).map((d, i) => (
                  <g key={`pt-${d.day}`}>
                    {d.total > 0 && (
                      <circle cx={xAt(i)} cy={yAt(d.total)} r="3.2" fill="#2741fa" stroke="#ffffff" strokeWidth="1.4" />
                    )}
                    {d.returned > 0 && (
                      <circle cx={xAt(i)} cy={yAt(d.returned)} r="2.8" fill="#10b981" stroke="#ffffff" strokeWidth="1.2" />
                    )}
                    {d.cancelled > 0 && (
                      <circle cx={xAt(i)} cy={yAt(d.cancelled)} r="2.8" fill="#ef4444" stroke="#ffffff" strokeWidth="1.2" />
                    )}
                  </g>
                ))}
                {Array.from({ length: daysInMonth }, (_, idx) => (
                  <text
                    key={idx}
                    x={xAt(idx)}
                    y={chartH - 3}
                    textAnchor="middle"
                    className="fill-slate-400 text-[9.5px] tabular-nums"
                  >
                    {idx + 1}
                  </text>
                ))}
              </svg>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-[11px] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#2741fa]" /> การจองทั้งหมด
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" /> คืนรถแล้ว
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-rose-500" /> ยกเลิก
              </span>
            </div>
          </section>

          <section className="rounded-xl border bg-white p-3.5">
            <h3 className="mb-2 text-sm font-bold text-foreground">Cost Center (Top 8)</h3>
            {stats.costCenters.length === 0 ? (
              <div className="grid h-36 place-items-center text-xs text-muted-foreground">ไม่มีข้อมูลในเดือนนี้</div>
            ) : (
              <div className="flex flex-col items-center gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <div className="relative size-40 shrink-0">
                  <svg key={`donut-${animKey}-${month}`} viewBox="0 0 156 156" className="size-full -rotate-90 overflow-visible">
                    {stats.costCenters.map((cc, idx) => {
                      const len = (cc.pct / 100) * donutCirc;
                      const startOffset = donutOffset;
                      const midAngle = ((startOffset + len / 2) / donutCirc) * Math.PI * 2;
                      const isActive = selectedCc === cc.name;
                      const shift = isActive ? 7 : 0;
                      const dx = Math.cos(midAngle) * shift;
                      const dy = Math.sin(midAngle) * shift;
                      donutOffset += len;
                      return (
                        <circle
                          key={cc.name}
                          cx="78"
                          cy="78"
                          r={donutRadius}
                          fill="none"
                          stroke={cc.color}
                          strokeLinecap="butt"
                          strokeWidth={isActive ? 20 : 18}
                          strokeDasharray={`${Math.max(0, len)} ${donutCirc}`}
                          strokeDashoffset={-startOffset}
                          onClick={() => setSelectedCc((cur) => (cur === cc.name ? null : cc.name))}
                          className="dash-slice cursor-pointer transition-[transform,opacity] duration-150 ease-out"
                          style={{
                            animationDelay: `${idx * 40}ms`,
                            transform: `translate3d(${dx}px, ${dy}px, 0)`,
                            opacity: selectedCc && !isActive ? 0.35 : 1,
                            willChange: "transform, opacity",
                          }}
                        />
                      );
                    })}
                  </svg>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                    {(() => {
                      const activeCc = stats.costCenters.find((c) => c.name === selectedCc);
                      if (!activeCc) {
                        return (
                          <>
                            <span className="text-lg font-extrabold tabular-nums text-foreground">{stats.total}</span>
                            <span className="text-[10px] font-medium text-muted-foreground">รายการ</span>
                          </>
                        );
                      }
                      return (
                        <div key={activeCc.name} className="dash-num flex flex-col items-center">
                          <span
                            className="max-w-[78px] truncate text-[10px] font-bold"
                            style={{ color: activeCc.color }}
                          >
                            {activeCc.name}
                          </span>
                          <span className="text-base font-extrabold leading-tight tabular-nums text-foreground">
                            {activeCc.pct.toFixed(1)}%
                          </span>
                          <span className="text-[9.5px] text-muted-foreground">{activeCc.count} ครั้ง</span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
                <ul className="w-full min-w-0 space-y-1.5 text-xs">
                  {stats.costCenters.slice(0, 6).map((cc) => {
                    const isActive = selectedCc === cc.name;
                    return (
                      <li key={cc.name}>
                        <button
                          type="button"
                          onClick={() => setSelectedCc((cur) => (cur === cc.name ? null : cc.name))}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 transition ${isActive ? "bg-slate-100 ring-1 ring-slate-200" : "hover:bg-slate-50"
                            }`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: cc.color }} />
                            <span className={`truncate ${isActive ? "font-bold text-foreground" : "font-medium text-foreground"}`}>
                              {cc.name}
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">
                            {cc.pct.toFixed(1)}%
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* Vehicle Utilization */}
        <section className="rounded-xl border bg-white p-3.5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-foreground">การใช้งานรถ (Top 8)</h3>
            <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">
              ใช้งาน {stats.topVehicles.length} คัน
            </span>
          </div>
          {stats.topVehicles.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">ไม่มีข้อมูลการใช้งานรถในเดือนนี้</div>
          ) : (
            <div key={`veh-${animKey}-${month}`} className="space-y-2.5">
              {stats.topVehicles.map((v) => (
                <div key={v.plate} className="grid grid-cols-[96px_1fr_52px] items-center gap-2.5 text-xs sm:grid-cols-[120px_1fr_56px]">
                  <div className="truncate font-semibold text-foreground">{v.plate}</div>
                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="dash-bar h-full rounded-full bg-[#2741fa]"
                      style={{ width: `${(v.count / stats.maxVehicleCount) * 100}%` }}
                    />
                  </div>
                  <div className="text-right font-bold tabular-nums text-slate-700">{v.count} ครั้ง</div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom Row: Status Summary + Clickable Peak Days Table */}
        <div className="grid gap-3 lg:grid-cols-2">
          <section className="rounded-xl border bg-white p-3.5">
            <h3 className="mb-3 text-sm font-bold text-foreground">สรุปตามสถานะ</h3>
            <ul key={`st-${animKey}-${month}`} className="space-y-2.5">
              {STATUS_META.map((s) => {
                const count = stats.statusCounts[s.key] || 0;
                const p = stats.total > 0 ? (count / stats.total) * 100 : 0;
                return (
                  <li key={s.key} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-medium text-foreground">
                        <span className={`size-2 rounded-full ${s.dot}`} />
                        {s.label}
                      </span>
                      <span className="tabular-nums font-semibold text-foreground">
                        {count} <span className="font-normal text-muted-foreground">({p.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className={`dash-bar h-full rounded-full ${s.color}`} style={{ width: `${p}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-xl border bg-white p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground">วันที่มีการใช้งานสูงสุด (Top 10)</h3>
              <span className="text-[11px] text-muted-foreground">คลิกเพื่อดูรายการ</span>
            </div>
            {stats.peakDays.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">ไม่มีข้อมูลในเดือนนี้</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-[11px] text-muted-foreground">
                      <th className="py-2 font-medium">วันที่</th>
                      <th className="py-2 text-right font-medium">จอง</th>
                      <th className="py-2 text-right font-medium">คืน</th>
                      <th className="py-2 text-right font-medium">ยกเลิก</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {stats.peakDays.map((d) => (
                      <tr
                        key={d.day}
                        onClick={() => setSelectedDay(d.day)}
                        className="cursor-pointer transition hover:bg-blue-50/60"
                      >
                        <td className="py-2 font-semibold text-foreground">
                          วันที่ {d.day} {THAI_MONTHS_SHORT[Number(month.split("-")[1]) - 1] || ""}
                        </td>
                        <td className="py-2 text-right font-bold tabular-nums text-[#2741fa]">{d.total}</td>
                        <td className="py-2 text-right tabular-nums text-emerald-600">{d.returned}</td>
                        <td className="py-2 text-right tabular-nums text-rose-600">{d.cancelled}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Cost Center Detail Grid */}
        <section className="rounded-xl border bg-white p-3.5">
          <h3 className="mb-3 text-sm font-bold text-foreground">รายละเอียด Cost Center</h3>
          {stats.costCenters.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">ไม่มีข้อมูลในเดือนนี้</div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {stats.costCenters.map((cc, idx) => (
                <div key={cc.name} className="flex items-center justify-between gap-3 rounded-xl border bg-slate-50/60 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: cc.color }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-foreground">{cc.name}</div>
                      <div className="text-[11px] text-muted-foreground">{cc.count} ครั้ง</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold tabular-nums text-foreground">{cc.pct.toFixed(1)}%</div>
                    <div className="text-[11px] text-muted-foreground">{cc.hours} ชม.</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Day Bookings Detail Popup */}
      {selectedDay !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3 backdrop-blur-[2px] sm:p-4"
          onClick={() => setSelectedDay(null)}
        >
          <div
            className="max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border bg-card p-4 shadow-xs lg:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3 border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  รายการจองรถ · วันที่ {selectedDay} {formatMonthLabel(month)}
                </h3>
                <p className="text-xs text-muted-foreground">ทั้งหมด {selectedDayBookings.length} รายการ</p>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setSelectedDay(null)}
                className="grid size-8 place-items-center rounded-full border bg-slate-50 text-slate-600 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-3">
              {selectedDayBookings.map((b) => {
                const st = STATUS_META.find((s) => s.key === b.state) || STATUS_META[0];
                const rawPlate = (b.plate || "").trim();
                const normalized = rawPlate
                  .replace(/\s*(กรุงเทพมหานคร|กรุงเทพฯ|กรุงเทพ)\s*$/, " $1")
                  .trim();
                const parts = normalized.split(/\s+/).filter(Boolean);
                const hasTrailingProv =
                  parts.length > 1 && /กรุงเทพ/.test(parts[parts.length - 1]);
                const plateNum = hasTrailingProv
                  ? parts.slice(0, -1).join(" ")
                  : normalized;
                const plateProv = hasTrailingProv
                  ? parts[parts.length - 1]
                  : "กรุงเทพฯ";
                return (
                  <Link
                    key={b.id}
                    href={`/car-booking/detail?id=${encodeURIComponent(b.id)}`}
                    className="block overflow-hidden rounded-2xl border border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)] transition hover:border-primary/40"
                  >
                    {/* Top: Enlarged Vehicle Image + Floating License Plate + Status Badge */}
                    <div className="relative px-3.5 pt-3 pb-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-slate-900 sm:text-[15px]">
                            {b.vehicle || "รถยนต์"}
                          </div>
                        </div>
                        <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}>
                          {st.label}
                        </span>
                      </div>

                      <div className="relative -mt-1 flex h-32 items-center justify-center gap-4 sm:h-48 sm:gap-8 lg:h-52">
                        {rawPlate && (
                          <span className="z-30 inline-flex min-w-[82px] shrink-0 translate-y-6 flex-col items-center justify-center rounded-[4px] border-[1.5px] border-[#343a40] bg-[linear-gradient(180deg,#ffffff_0%,#fdfdfd_20%,#f5f6f7_52%,#edf0f3_80%,#dce1e6_100%)] px-2.5 py-1 leading-none shadow-[0_2px_4px_rgba(0,0,0,0.20),0_5px_10px_rgba(0,0,0,0.10),inset_0_1px_1px_rgba(255,255,255,1),inset_0_-1px_2px_rgba(100,110,120,0.16)] sm:min-w-[104px] sm:px-3 sm:py-1.5">
                            <span className="text-xs font-extrabold tracking-wide text-[#111827] sm:text-base">
                              {plateNum}
                            </span>
                            <span className="mt-[1px] text-[8.5px] font-semibold text-[#374151] sm:text-[10px]">
                              {plateProv}
                            </span>
                          </span>
                        )}
                        <img
                          src={getDashboardVehicleImage(b.vehicle)}
                          alt={b.vehicle || "รถยนต์"}
                          className={`relative z-20 object-contain drop-shadow-md ${(b.vehicle || "").toLowerCase().includes("altis")
                            ? "h-full max-w-[68%] translate-y-3 sm:max-w-[65%] sm:translate-y-4"
                            : (b.vehicle || "").toLowerCase().includes("vios")
                              ? "h-[82%] max-w-[62%] sm:max-w-[58%]"
                              : "h-full max-w-[68%] translate-y-4 sm:max-w-[65%]"
                            }`}
                        />
                      </div>
                    </div>

                    {/* Bottom: Booking Meta + Code + Action */}
                    <div className="space-y-2 border-t border-white/80 px-3.5 py-2.5 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>ผู้จอง: <span className="font-medium text-foreground">{b.requesterName || "ผู้ใช้งาน"}</span></span>
                        <span>ปลายทาง: <span className="font-medium text-foreground">{b.destination || "—"}{b.province ? ` (${b.province})` : ""}</span></span>
                        {b.costCenter && (
                          <span>Cost Center: <span className="font-medium text-foreground">{b.costCenter}</span></span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="min-w-0 truncate text-[11px] text-slate-500">
                          รหัสจอง: <span className="text-xs font-bold text-slate-900">{b.bookingNumber || b.id}</span>
                        </div>
                        <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-gradient-to-b from-[#3b56ff] via-[#2741fa] to-[#1a31d6] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_14px_rgba(39,65,250,0.32)] transition hover:brightness-105 active:translate-y-[1px]">
                          <span>ดูรายละเอียด</span>
                          <ChevronRight className="size-3.5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
