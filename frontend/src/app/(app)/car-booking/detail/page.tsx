"use client";

import Link from "next/link";
import { appPath } from "@/lib/app-path";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, Camera, MapPin, Navigation, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";

const DETAIL_PARKING_ZONES = [
  { id: "bldg2", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนอาคาร 2", short: "ที่จอดอาคาร 2", x: 32, y: 50 },
  { id: "canteen", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนหน้าโรงอาหาร", short: "ที่จอดหน้าโรงอาหาร", x: 34, y: 32 },
  { id: "bldg1", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนหน้าอาคาร 1", short: "ที่จอดหน้าอาคาร 1", x: 46, y: 46 },
  { id: "nurse", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนห้องพยาบาล", short: "ที่จอดโซนห้องพยาบาล", x: 38, y: 50 },
  { id: "extra", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนเพิ่มเติม", short: "ที่จอดโซนเพิ่มเติม", x: 50, y: 28 },
  { id: "slot5", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 5", short: "ที่จอดโซนช่อง 5", x: 58, y: 32 },
  { id: "slot4", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 4", short: "ที่จอดโซนช่อง 4", x: 60, y: 40 },
  { id: "slot3", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 3", short: "ที่จอดโซนช่อง 3", x: 62, y: 48 },
  { id: "slot2", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 2", short: "ที่จอดโซนช่อง 2", x: 62, y: 56 },
  { id: "slot1", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 1", short: "ที่จอดโซนช่อง 1", x: 64, y: 62 },
  { id: "bldg3", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนอาคาร 3", short: "ที่จอดโซนอาคาร 3", x: 52, y: 66 },
  { id: "bldg4", label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนอาคาร 4", short: "ที่จอดโซนอาคาร 4", x: 68, y: 48 },
];

const getDetailParkingZone = (id: string) => {
  const idx = Math.abs(id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0)) % DETAIL_PARKING_ZONES.length;
  return DETAIL_PARKING_ZONES[idx];
};

const THAI_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const formatThaiDateText = (raw?: string) => {
  if (!raw) return "—";
  return raw.replace(/(\d{2})[-/](\d{2})[-/](\d{4})/g, (_, d, m, y) => {
    const mIdx = Number(m) - 1;
    return `${d} ${THAI_MONTHS_SHORT[mIdx] || m} ${y}`;
  });
};

const STATUS_LABELS: Record<string, string> = {
  pendingApproval: "รออนุมัติ",
  waitingPickup: "รอรับรถ",
  approved: "ยืนยันแล้ว",
  inUse: "กำลังใช้งาน",
  returned: "คืนรถแล้ว",
  notApproved: "ไม่อนุมัติ/ไม่อนุมัติ",
  cancelled: "ยกเลิกแล้ว",
};

const STATUS_BADGE_CLASSES: Record<string, string> = {
  pendingApproval: "bg-amber-50 text-amber-700",
  waitingPickup: "bg-amber-50 text-amber-700",
  approved: "bg-emerald-50 text-emerald-700",
  inUse: "bg-blue-50 text-blue-700",
  returned: "bg-emerald-50 text-emerald-700",
  notApproved: "bg-rose-50 text-rose-700",
  cancelled: "bg-muted text-muted-foreground",
};

const HISTORY_MAP: Record<string, Record<string, string>> = {
  "booking-002": {
    id: "booking-002",
    bookingNumber: "CB-2569-000102",
    vehicle: "Toyota Corolla Altis 1.6 G",
    plate: "กข 1234",
    vehicleProvince: "กรุงเทพฯ",
    period: "รับ 09-12-2569 08:00 · คืน 10-12-2569 17:00",
    state: "waitingPickup",
    requesterName: "กมล",
    requesterEmail: "kamon@scg.com",
    phone: "081-234-5678",
    costCenter: "CC-1020",
    province: "ชลบุรี",
    destination: "นิคมอุตสาหกรรมอมตะซิตี้",
    approverName: "สมชาย ก.",
    approver: "somchai.k@scg.com",
    pickupOdometer: "31420",
    returnOdometer: "",
    pickupAt: "",
    pickupRecipient: "",
  },
  "booking-004": {
    id: "booking-004",
    bookingNumber: "CB-2569-000044",
    vehicle: "Toyota Hilux Revo 2.4 Entry",
    plate: "ฉช 1357",
    vehicleProvince: "กรุงเทพฯ",
    period: "รับ 20/11/2569 08:00 · คืน 21/11/2569 17:00",
    state: "returned",
    requesterName: "กมล",
    requesterEmail: "kamon@scg.com",
    phone: "081-234-5678",
    costCenter: "CC-1020",
    province: "กรุงเทพมหานคร",
    destination: "สำนักงานใหญ่บางซื่อ",
    approverName: "สมชาย ก.",
    approver: "somchai.k@scg.com",
    pickupOdometer: "45210",
    returnOdometer: "45340",
    pickupAt: "20/11/2569 08:05",
    pickupRecipient: "กมล",
  },
  "booking-005": {
    id: "booking-005",
    bookingNumber: "CB-2569-000045",
    vehicle: "Toyota Yaris 1.2",
    plate: "ทธ 9876",
    vehicleProvince: "กรุงเทพฯ",
    period: "รับ 10/11/2569 08:00 · คืน 11/11/2569 17:00",
    state: "cancelled",
    requesterName: "กมล",
    requesterEmail: "kamon@scg.com",
    phone: "081-234-5678",
    costCenter: "CC-1020",
    province: "นนทบุรี",
    destination: "ศูนย์กระจายสินค้า",
    approverName: "สมชาย ก.",
    approver: "somchai.k@scg.com",
    pickupOdometer: "",
    returnOdometer: "",
    pickupAt: "",
    pickupRecipient: "",
  },
};

function DetailInner() {
  const params = useSearchParams();
  const id = params.get("id") || "booking-002";
  return <BookingDetail key={id} id={id} />;
}

function BookingDetail({ id }: { id: string }) {
  const router = useRouter();
  const [booking, setBooking] = useState<Record<string, string>>({
    id,
    bookingNumber: "—",
    vehicle: "—",
    plate: "—",
    vehicleProvince: "",
    period: "",
    state: "pendingApproval",
    requesterName: "กมล",
    requesterEmail: "kamon@scg.com",
    phone: "—",
    costCenter: "—",
    province: "—",
    destination: "—",
    approverName: "ผู้อนุมัติ",
    approver: "—",
    pickupOdometer: "",
    returnOdometer: "",
    pickupAt: "",
    pickupRecipient: "",
  });
  const [returnOdometer, setReturnOdometer] = useState("");
  const [odometerError, setOdometerError] = useState("");
  const [returnPhotos, setReturnPhotos] = useState<Record<string, string>>({});
  const [returnSuccess, setReturnSuccess] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [pickupConfirm, setPickupConfirm] = useState(false);
  const [pickupSuccess, setPickupSuccess] = useState(false);
  const [mapZoom, setMapZoom] = useState(1);
  const [mapOffset, setMapOffset] = useState({ x: 0, y: 0 });
  const [mapDragging, setMapDragging] = useState(false);
  const [mapDragStart, setMapDragStart] = useState({ x: 0, y: 0 });
  const [navigating, setNavigating] = useState(false);

  useEffect(() => {
    const load = () => {
      try {
        const raw = JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]");
        const found = raw.find((x: Record<string, string>) => x.id === id) || HISTORY_MAP[id];
        if (found) setBooking(found);
      } catch {
        if (HISTORY_MAP[id]) setBooking(HISTORY_MAP[id]);
      }
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, [id]);

  const [pickupPart, returnPart] = (booking.period || "").split(/\s*[·–]\s*/);
  const startMile = Number(booking.pickupOdometer);
  const endMile = Number(booking.returnOdometer);
  const distanceKm = booking.pickupOdometer && booking.returnOdometer && !Number.isNaN(endMile - startMile)
    ? `${Math.max(0, endMile - startMile)} กม.`
    : "—";

  const showPickupEvidence = booking.state === "inUse" || booking.state === "returned";

  function handleCancelBooking() {
    try {
      const raw = JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]");
      const updated = raw.map((x: Record<string, string>) => (x.id === id ? { ...x, state: "cancelled" } : x));
      localStorage.setItem("bambam.carBooking.bookings", JSON.stringify(updated));
      sessionStorage.setItem("bambam.carBooking.bookings", JSON.stringify(updated));
    } catch {
      // ignore
    }
    setBooking((b) => ({ ...b, state: "cancelled" }));
    setCancelConfirm(false);
    router.push("/car-booking");
  }

  return (
    <div className="w-full space-y-4 py-3 pb-24 px-4 lg:py-4 lg:pb-10 lg:px-1">
      <Link href="/car-booking" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
        <ArrowLeft className="size-4" />
        กลับหน้ารายการจองรถ
      </Link>

      {/* กล่อง 1: ข้อมูลการจองและรถ */}
      <section className="rounded-2xl border bg-card p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-bold">ข้อมูลการจองรถ</h1>
          <span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${STATUS_BADGE_CLASSES[booking.state] || "bg-muted text-muted-foreground"}`}>
            {booking.state === "notApproved" && booking.notApprovedReason === "expired"
              ? "ไม่อนุมัติ/หมดเวลา"
              : STATUS_LABELS[booking.state] || booking.state}
          </span>
        </div>
        <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted-foreground">รหัสการจอง</dt><dd className="font-semibold">{booking.bookingNumber}</dd></div>
          <div><dt className="text-xs text-muted-foreground">รุ่นรถ</dt><dd className="font-semibold">{booking.vehicle}</dd></div>
          <div><dt className="text-xs text-muted-foreground">ทะเบียนรถ</dt><dd className="font-semibold">{booking.plate} {booking.vehicleProvince}</dd></div>
          <div><dt className="text-xs text-muted-foreground">จุดหมายปลายทาง / จังหวัด</dt><dd className="font-semibold">{booking.destination} ({booking.province})</dd></div>
          <div>
            <dt className="text-xs text-muted-foreground">จุดจอดรถ</dt>
            <dd className="flex items-center gap-1.5 font-semibold">
              <MapPin className="size-3.5 shrink-0 text-forebackground" />
              <span>{booking.parkingSpot || "จอดฝั่งอาคารสำนักงานใหญ่ โซน A"}</span>
            </dd>
          </div>
          <div><dt className="text-xs text-muted-foreground">เวลารับรถ</dt><dd className="font-semibold">{formatThaiDateText(pickupPart?.replace(/^รับ\s*/, ""))}</dd></div>
          <div><dt className="text-xs text-muted-foreground">เวลาคืนรถ</dt><dd className="font-semibold">{formatThaiDateText(returnPart?.replace(/^คืน\s*/, ""))}</dd></div>
          <div><dt className="text-xs text-muted-foreground">ไมล์เริ่ม</dt><dd className="font-semibold">{booking.pickupOdometer || "—"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">ไมล์คืน</dt><dd className="font-semibold">{booking.returnOdometer || "—"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">ระยะทาง</dt><dd className="font-semibold">{distanceKm}</dd></div>
          {/* <div><dt className="text-vs text-muted-foreground">จุดจอดรถ</dt><dd className="font-semibold">{booking.pickupAt}</dd></div> */}
        </dl>
      </section>

      {/* กล่อง 2: ข้อมูลผู้จอง */}
      <section className="rounded-2xl border bg-card p-5 shadow-xs">
        <h2 className="mb-3 text-base font-bold">ข้อมูลผู้จอง</h2>
        <dl className="grid gap-2.5 text-sm">
          <div><dt className="text-xs text-muted-foreground">ชื่อ-สกุล</dt><dd className="font-semibold">{booking.requesterName}</dd></div>
          <div><dt className="text-xs text-muted-foreground">อีเมล</dt><dd className="font-semibold">{booking.requesterEmail}</dd></div>
          <div><dt className="text-xs text-muted-foreground">เบอร์โทร</dt><dd className="font-semibold">{booking.phone}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Cost Center</dt><dd className="font-semibold">{booking.costCenter}</dd></div>
        </dl>
      </section>

      {/* กล่อง 3: ผู้อนุมัติ */}
      <section className="rounded-2xl border bg-card p-5 shadow-xs">
        <h2 className="mb-3 text-base font-bold">ผู้อนุมัติ</h2>
        <dl className="grid gap-2.5 text-sm">
          <div><dt className="text-xs text-muted-foreground">ผู้อนุมัติ</dt><dd className="font-semibold">{booking.approverName || "ผู้อนุมัติ"}</dd></div>
          <div><dt className="text-xs text-muted-foreground">อีเมล</dt><dd className="font-semibold">{booking.approver}</dd></div>
        </dl>
      </section>

      {/* กล่อง 4: หลักฐานการรับรถ (แสดงเมื่อกำลังใช้งานหรือคืนรถแล้ว) */}
      {showPickupEvidence && (
        <section className="rounded-2xl border bg-card p-5 shadow-xs">
          <h2 className="mb-3 text-base font-bold">หลักฐานการรับรถ</h2>
          <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-muted-foreground">เวลารับรถจริง</dt><dd className="font-semibold">{booking.pickupAt || "—"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">ผู้รับรถ</dt><dd className="font-semibold">{booking.pickupRecipient || booking.requesterName}</dd></div>
          </dl>
        </section>
      )}

      {/* สถานะรอรับรถ: แผนที่จุดจอดแบบฝังในหน้า */}
      {booking.state === "waitingPickup" && (() => {
        const zone = getDetailParkingZone(booking.id || id);
        const startX = 45 * 1.8;
        const startY = 32;
        const endX = zone.x * 1.8;
        const endY = zone.y;
        const ctrlX = (startX + endX) / 2;
        const ctrlY = (startY + endY) / 2 - 6;
        const routePath = `M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`;
        return (
          <section className="rounded-2xl border bg-card p-5 shadow-xs">
            <h2 className="text-base font-bold">สถานที่จอดรถ (จุดรับรถ)</h2>
            <p className="mt-1 text-sm text-muted-foreground">{zone.label} · ทะเบียน {booking.plate}</p>

            <div
              className="relative my-3 h-72 w-full touch-none cursor-grab overflow-hidden rounded-xl border bg-white select-none active:cursor-grabbing sm:h-80"
              onPointerDown={(e) => {
                setMapDragging(true);
                setMapDragStart({ x: e.clientX - mapOffset.x, y: e.clientY - mapOffset.y });
              }}
              onPointerMove={(e) => {
                if (!mapDragging) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const contentW = Math.max(rect.width, window.innerWidth < 640 ? 680 : rect.width);
                const extraX = (contentW * (mapZoom - 1)) / 2;
                const maxX = extraX;
                const minX = Math.min(0, rect.width - contentW - extraX);
                const maxY = Math.max(0, (rect.height * (mapZoom - 1)) / 2);
                const nextX = Math.min(maxX, Math.max(minX, e.clientX - mapDragStart.x));
                const nextY = Math.min(maxY, Math.max(-maxY, e.clientY - mapDragStart.y));
                setMapOffset({ x: nextX, y: nextY });
              }}
              onPointerUp={() => setMapDragging(false)}
              onPointerLeave={() => setMapDragging(false)}
              onWheel={(e) => {
                e.preventDefault();
                setMapZoom((z) => Math.min(3, Math.max(1, Number((z + (e.deltaY < 0 ? 0.2 : -0.2)).toFixed(2)))));
              }}
            >
              <div
                className="relative h-full w-[680px] max-w-none transition-transform duration-75 sm:w-full"
                style={{
                  transform: `translate(${mapOffset.x}px, ${mapOffset.y}px) scale(${mapZoom})`,
                  transformOrigin: "center center",
                }}
              >
                <img
                  src={appPath("/brand/map-cpac-maini.webp")}
                  alt="แผนที่มุมสูงจุดจอดรถ"
                  draggable={false}
                  className="h-full w-full object-cover"
                />

                <div className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2" style={{ left: "45%", top: "32%" }}>
                  <span className="absolute -inset-1.5 animate-ping rounded-full bg-[#2741fa] opacity-60" />
                  <span className="relative flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#2741fa] shadow-md" />
                  <span className="absolute top-full left-1/2 mt-1 block -translate-x-1/2 whitespace-nowrap rounded-md bg-[#2741fa] px-1.5 py-0.5 text-[9px] font-semibold text-white shadow">
                    ตำแหน่งของคุณ
                  </span>
                </div>

                <div className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2" style={{ left: `${zone.x}%`, top: `${zone.y}%` }}>
                  <span className="absolute -inset-1.5 animate-ping rounded-full bg-[#10b981] opacity-60" />
                  <span className="relative flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#10b981] shadow-md" />
                  <span className="absolute top-full left-1/2 mt-1 block -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                    {zone.short}
                  </span>
                </div>

                {navigating && (
                  <svg viewBox="0 0 180 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
                    <path d={routePath} fill="none" stroke="#ffffff" strokeWidth="6" vectorEffect="non-scaling-stroke" strokeLinecap="round" opacity="0.9" />
                    <path d={routePath} fill="none" stroke="#2741fa" strokeWidth="3.5" vectorEffect="non-scaling-stroke" strokeDasharray="8 6" strokeLinecap="round">
                      <animate attributeName="stroke-dashoffset" from="28" to="0" dur="1s" repeatCount="indefinite" />
                    </path>
                    <g>
                      <animateMotion dur="3.5s" repeatCount="indefinite" path={routePath} />
                      <circle r="4.5" fill="#2741fa" stroke="#ffffff" strokeWidth="0.9" />
                      <circle cx="0" cy="-1.8" r="0.8" fill="#ffffff" />
                      <path d="M 0 -1 L 0 0.8 M 0 -0.5 L -1.3 0.5 M 0 -0.5 L 1.3 0.4 M 0 0.8 L -1.1 2.6 M 0 0.8 L 1.1 2.6" stroke="#ffffff" strokeWidth="0.65" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </g>
                  </svg>
                )}
              </div>

              <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
                <button type="button" aria-label="ซูมเข้า" onClick={() => setMapZoom((z) => Math.min(3, Number((z + 0.3).toFixed(2))))} className="grid h-9 w-9 place-items-center rounded-lg border bg-white/95 text-slate-700 shadow-md hover:bg-white">
                  <ZoomIn className="size-4" />
                </button>
                <button type="button" aria-label="ซูมออก" onClick={() => setMapZoom((z) => Math.max(1, Number((z - 0.3).toFixed(2))))} className="grid h-9 w-9 place-items-center rounded-lg border bg-white/95 text-slate-700 shadow-md hover:bg-white">
                  <ZoomOut className="size-4" />
                </button>
                <button type="button" aria-label="รีเซ็ตมุมมอง" onClick={() => { setMapZoom(1); setMapOffset({ x: 0, y: 0 }); }} className="grid h-9 w-9 place-items-center rounded-lg border bg-white/95 text-slate-700 shadow-md hover:bg-white">
                  <RotateCcw className="size-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setNavigating((v) => !v)}
                className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${navigating ? "bg-emerald-600 text-white" : "border bg-white text-slate-700 hover:bg-slate-100"}`}
              >
                <Navigation className="size-4" />
                <span>{navigating ? "กำลังนำทางเดินไปหารถ..." : "นำทาง"}</span>
              </button>

            </div>
          </section>
        );
      })()}

      {/* สถานะกำลังใช้งาน: กรอกเลขไมล์คืนรถ */}
      {booking.state === "inUse" && (
        <section className="rounded-2xl border bg-card p-5 shadow-xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const startKm = Number(booking.pickupOdometer || 0);
              const endKm = Number(returnOdometer);
              if (!returnOdometer || Number.isNaN(endKm) || endKm <= startKm) {
                setOdometerError(`เลขไมล์คืนรถต้องมากกว่าไมล์เริ่มต้น (${startKm.toLocaleString()} กม.)`);
                return;
              }
              setOdometerError("");
              const updated = { ...booking, state: "returned", returnOdometer };
              setBooking(updated);
              try {
                const raw = JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]");
                const exists = raw.some((x: Record<string, string>) => x.id === id);
                const next = exists
                  ? raw.map((x: Record<string, string>) => (x.id === id ? { ...x, state: "returned", returnOdometer } : x))
                  : [updated, ...raw];
                localStorage.setItem("bambam.carBooking.bookings", JSON.stringify(next));
                sessionStorage.setItem("bambam.carBooking.bookings", JSON.stringify(next));
              } catch { }
              setReturnSuccess(true);
              setTimeout(() => {
                setReturnSuccess(false);
                router.push("/car-booking");
              }, 1200);
            }}
            className="grid gap-3"
          >
            <label className="grid gap-1 text-sm font-semibold">
              เลขไมล์ ณ วันคืนรถ (กม.) *
              <input
                required
                type="number"
                min={Number(booking.pickupOdometer || 0) + 1}
                value={returnOdometer}
                onChange={(e) => {
                  setReturnOdometer(e.target.value);
                  setOdometerError("");
                }}
                className="h-11 rounded-lg border px-3 font-normal"
              />
            </label>
            {odometerError && <p className="text-xs font-medium text-destructive">{odometerError}</p>}

            <div className="grid gap-2">
              <span className="text-sm font-semibold">รูปรถ 4 ด้าน (ไม่บังคับ)</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { key: "front", label: "ด้านหน้า" },
                  { key: "back", label: "ด้านหลัง" },
                  { key: "left", label: "ด้านซ้าย" },
                  { key: "right", label: "ด้านขวา" },
                ].map((side) => (
                  <label
                    key={side.key}
                    className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed bg-muted/30 p-3 text-center text-xs text-muted-foreground hover:border-primary hover:bg-muted/50"
                  >
                    <Camera className="size-4 text-primary" />
                    <span className="font-medium text-foreground">{side.label}</span>
                    <span className="max-w-full truncate text-[11px]">
                      {returnPhotos[side.key] || "เลือกรูปภาพ"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setReturnPhotos((prev) => ({ ...prev, [side.key]: file.name }));
                        }
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>

            <button type="submit" className="h-11 rounded-lg bg-primary text-sm font-semibold text-white">บันทึกการคืนรถ</button>
          </form>
        </section>
      )}

      {/* ปุ่มรับรถ / ยกเลิกการจองสำหรับสถานะรออนุมัติ / รอรับรถ */}
      {(booking.state === "pendingApproval" || booking.state === "waitingPickup") && (
        <div className="flex justify-end gap-2">
          {booking.state === "waitingPickup" && (
            <button
              type="button"
              onClick={() => setPickupConfirm(true)}
              className="h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-primary/90"
            >
              รับรถ
            </button>
          )}
          <button
            type="button"
            onClick={() => setCancelConfirm(true)}
            className="h-11 rounded-lg border border-destructive px-5 text-sm font-semibold text-destructive hover:bg-rose-50"
          >
            ยกเลิกการจอง
          </button>
        </div>
      )}

      {pickupConfirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-2xl border bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold">ยืนยันการรับรถ</h3>
            <p className="mt-1 text-sm text-muted-foreground">ต้องการยืนยันการรับรถรายการนี้ใช่หรือไม่?</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setPickupConfirm(false)} className="h-10 rounded-lg border px-4 text-sm font-semibold">ยกเลิก</button>
              <button
                type="button"
                onClick={() => {
                  const pickupAt = new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
                  const updated = {
                    ...booking,
                    state: "inUse",
                    pickupAt,
                    pickupRecipient: booking.requesterName,
                  };
                  setBooking(updated);
                  try {
                    const raw = JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]");
                    const exists = raw.some((x: Record<string, string>) => x.id === id);
                    const next = exists
                      ? raw.map((x: Record<string, string>) => (x.id === id ? { ...x, state: "inUse", pickupAt, pickupRecipient: booking.requesterName } : x))
                      : [updated, ...raw];
                    localStorage.setItem("bambam.carBooking.bookings", JSON.stringify(next));
                    sessionStorage.setItem("bambam.carBooking.bookings", JSON.stringify(next));
                  } catch { }
                  setPickupConfirm(false);
                  setPickupSuccess(true);
                  setTimeout(() => router.push("/car-booking"), 1200);
                }}
                className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-white"
              >
                ยืนยัน
              </button>
            </div>
          </div>
        </div>
      )}

      {pickupSuccess && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-2xl border bg-white p-6 text-center shadow-xl">
            <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-4 ring-emerald-100 animate-in zoom-in-75 duration-300">
              <svg className="h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </div>
            <p className="text-base font-bold text-foreground">ยืนยันการรับรถแล้ว</p>
            <p className="mt-1 text-sm text-muted-foreground">กำลังพาคุณกลับหน้ารายการจอง...</p>
          </div>
        </div>
      )}

      {returnSuccess && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-2xl border bg-white p-6 text-center shadow-xl">
            <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-4 ring-emerald-100 animate-in zoom-in-75 duration-300">
              <svg className="h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </div>
            <p className="text-base font-bold text-foreground">ยืนยันการคืนรถแล้ว</p>
            <p className="mt-1 text-sm text-muted-foreground">กำลังพากลับสู่หน้ารายการจอง...</p>
          </div>
        </div>
      )}

      {cancelConfirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-2xl border bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold">ยืนยันการยกเลิก</h3>
            <p className="mt-1 text-sm text-muted-foreground">ต้องการยกเลิกการจองรถรายการนี้ใช่หรือไม่?</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setCancelConfirm(false)} className="h-10 rounded-lg border px-4 text-sm font-semibold">ไม่ยกเลิก</button>
              <button type="button" onClick={handleCancelBooking} className="h-10 rounded-lg bg-destructive px-4 text-sm font-semibold text-white">ยืนยันยกเลิก</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CarBookingDetailPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">กำลังโหลด...</div>}>
      <DetailInner />
    </Suspense>
  );
}
