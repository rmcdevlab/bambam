"use client";

import Link from "next/link";
import { appPath } from "@/lib/app-path";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, AlertTriangle, Camera, MapPin, Maximize2, Navigation, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { useMe } from "@/components/shared/me-provider";
import { ParkingMap3D } from "../_components/parking-map-3d";

const getFallbackStartOdometer = (seed: string) => {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 54000;
  }
  return 14500 + Math.abs(hash);
};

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

const getVehicleImage = (vehicle: string) => {
  const v = (vehicle || "").toLowerCase();
  if (v.includes("camry")) return "/brand/camry.png";
  if (v.includes("vios")) return "/brand/Toyota%20Vios%201.5%20Entry%20AT.png";
  if (v.includes("yaris")) return "/brand/Toyota%20Yaris%201.2%20.png";
  return "/brand/Toyota%20Corolla%20Altis%201.6%20G.webp";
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
  pendingApproval:
    "border border-amber-200/90 bg-gradient-to-t from-amber-100/90 via-amber-50 to-white text-amber-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(202,138,4,0.06)]",
  waitingPickup:
    "border border-amber-200/90 bg-gradient-to-t from-amber-100/90 via-amber-50 to-white text-amber-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(202,138,4,0.06)]",
  approved:
    "border border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]",
  inUse:
    "border border-blue-200/90 bg-gradient-to-t from-blue-100/90 via-blue-50 to-white text-blue-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(37,99,235,0.06)]",
  returned:
    "border border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]",
  notApproved:
    "border border-rose-200/90 bg-gradient-to-t from-rose-100/90 via-rose-50 to-white text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(190,18,60,0.06)]",
  cancelled:
    "border border-slate-200/90 bg-gradient-to-t from-slate-200/80 via-slate-100/70 to-white text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.06)]",
};

const HISTORY_MAP: Record<string, Record<string, string>> = {
  "booking-002": {
    id: "booking-002",
    bookingNumber: "CB-2569-000102",
    vehicle: "TOYOTA Altis 1.6G 2WD A/T",
    plate: "4ขย-5932",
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
    vehicle: "TOYOTA CAMRY 2.5 Sport 2WD A/T",
    plate: "3ขข-5504",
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
    vehicle: "TOYOTA Yaris",
    plate: "4ขฮ-580",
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
  const [odometerScanning, setOdometerScanning] = useState(false);
  const [odometerPhotoName, setOdometerPhotoName] = useState("");
  const [returnPhotos, setReturnPhotos] = useState<Record<string, string>>({});
  const [returnSuccess, setReturnSuccess] = useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const meState = useMe();
  const isAdmin =
    meState.status === "ready" &&
    (meState.me.role === "admin" ||
      meState.me.role === "super_admin" ||
      (meState.me.roleName || "").includes("ผู้ดูแล") ||
      (meState.me.roleName || "").includes("แอดมิน"));
  const meEmail = meState.status === "ready" ? (meState.me.email || "").toLowerCase() : "";
  const isOwnBooking =
    Boolean(meEmail && booking.requesterEmail && booking.requesterEmail.toLowerCase() === meEmail);
  const [pickupConfirm, setPickupConfirm] = useState(false);
  const [pickupSuccess, setPickupSuccess] = useState(false);
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const [adminConfirmDecision, setAdminConfirmDecision] = useState<null | "approve" | "reject">(null);
  const [adminDecisionResult, setAdminDecisionResult] = useState<null | "approved" | "rejected">(null);

  const handleAdminDecision = (decision: "approve" | "reject") => {
    const nextState = decision === "approve" ? "waitingPickup" : "notApproved";
    const extra: Record<string, string> = decision === "reject" ? { notApprovedReason: "approver" } : {};
    const updated: Record<string, string> = { ...booking, state: nextState, ...extra };
    setBooking(updated);
    try {
      const raw = JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]");
      const exists = raw.some((x: Record<string, string>) => x.id === id);
      const next = exists
        ? raw.map((x: Record<string, string>) => (x.id === id ? { ...x, state: nextState, ...extra } : x))
        : [updated, ...raw];
      const json = JSON.stringify(next);
      localStorage.setItem("bambam.carBooking.bookings", json);
      sessionStorage.setItem("bambam.carBooking.bookings", json);
    } catch { }
    setAdminDecisionResult(decision === "approve" ? "approved" : "rejected");
    setTimeout(() => {
      setAdminDecisionResult(null);
      router.push("/car-booking");
    }, 1200);
  };
  const [mapZoom, setMapZoom] = useState(1);
  const [mapOffset, setMapOffset] = useState({ x: 0, y: 0 });
  const [mapDragging, setMapDragging] = useState(false);
  const [mapDragStart, setMapDragStart] = useState({ x: 0, y: 0 });
  const [navigating, setNavigating] = useState(false);

  useEffect(() => {
    setPickupSuccess(false);
    setReturnSuccess(false);
    setAdminDecisionResult(null);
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

      <style jsx>{`
        .license-plate {
          position: relative;
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          min-width: 96px;
          padding: 4px 10px 3px;
          background:
            linear-gradient(
              115deg,
              rgba(255, 255, 255, 0.95) 0%,
              rgba(255, 255, 255, 0.25) 18%,
              transparent 38%,
              rgba(180, 190, 200, 0.12) 65%,
              rgba(255, 255, 255, 0.85) 100%
            ),
            linear-gradient(
              180deg,
              #ffffff 0%,
              #fdfdfd 18%,
              #f5f6f7 48%,
              #edf0f3 78%,
              #dce1e6 100%
            );
          border: 2px solid #343a40;
          border-radius: 7px;
          box-shadow:
            0 2px 3px rgba(0, 0, 0, 0.22),
            0 5px 10px rgba(0, 0, 0, 0.14),
            0 8px 16px rgba(0, 0, 0, 0.07),
            inset 0 1px 2px rgba(255, 255, 255, 1),
            inset 0 -2px 3px rgba(100, 110, 120, 0.16);
          transform: perspective(300px) rotateY(-2deg);
          overflow: hidden;
          isolation: isolate;
        }
        .license-plate::before {
          content: "";
          position: absolute;
          inset: 0;
          z-index: 0;
          background:
            linear-gradient(
              125deg,
              transparent 12%,
              rgba(255, 255, 255, 0.75) 30%,
              rgba(255, 255, 255, 0.18) 43%,
              transparent 60%
            ),
            linear-gradient(
              180deg,
              rgba(255, 255, 255, 0.55) 0%,
              transparent 30%,
              transparent 82%,
              rgba(120, 130, 140, 0.12) 100%
            );
          pointer-events: none;
        }
        .license-plate::after {
          content: "";
          position: absolute;
          inset: 2px;
          z-index: 0;
          border-radius: 4px;
          border-top: 1px solid rgba(255, 255, 255, 0.9);
          border-left: 1px solid rgba(255, 255, 255, 0.65);
          pointer-events: none;
        }
        .plate-number {
          position: relative;
          z-index: 1;
          color: #111827;
          font-size: 16px;
          font-weight: 800;
          line-height: 1.15;
          letter-spacing: 0.4px;
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.9), 0 -1px 0 rgba(0, 0, 0, 0.08);
        }
        .plate-province {
          position: relative;
          z-index: 1;
          color: #343a40;
          font-size: 10px;
          font-weight: 600;
          line-height: 1.25;
          letter-spacing: 0.2px;
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8);
        }
      `}</style>

      {/* แถวบน: การ์ดทะเบียน + รูปรถ (ซ้าย กะทัดรัด) คู่กับ แผนที่ 3D หรือฟอร์มคืนรถ (ขวา กว้างกว่า) บน Desktop */}
      <div
        className={`grid gap-4 ${!isAdmin && (booking.state === "inUse" || booking.state === "returned" || booking.state === "pendingApproval" || booking.state === "cancelled")
          ? "lg:grid-cols-2 lg:items-stretch"
          : isAdmin || booking.state === "waitingPickup"
            ? "lg:grid-cols-[minmax(280px,0.68fr)_1.32fr] lg:items-stretch"
            : ""
          }`}
      >
        {/* การ์ดทะเบียน + รูปรถ */}
        <div className="mt-1.5 flex items-center overflow-hidden rounded-2xl border border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] p-3.5 text-sm shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)] sm:mt-0 lg:p-4">
          <div className="relative flex h-28 w-full items-center justify-between gap-3 sm:h-32 lg:h-64 lg:justify-center">
            <div className="z-30 mt-10 shrink-0 lg:absolute lg:top-3 lg:left-3 lg:mt-0">
              <div className="license-plate lg:scale-110 lg:origin-top-left">
                {(() => {
                  const normalized = (booking.plate || "")
                    .trim()
                    .replace(/\s*(กรุงเทพมหานคร|กรุงเทพฯ|กรุงเทพ)\s*$/, " $1")
                    .trim();
                  const parts = normalized.split(/\s+/).filter(Boolean);
                  const hasTrailingProv =
                    parts.length > 1 && /กรุงเทพ/.test(parts[parts.length - 1]);
                  const num = hasTrailingProv ? parts.slice(0, -1).join(" ") : normalized;
                  const prov =
                    booking.vehicleProvince?.trim() ||
                    (hasTrailingProv ? parts[parts.length - 1] : "กรุงเทพฯ");
                  return (
                    <>
                      <span className="plate-number">{num}</span>
                      <span className="plate-province">{prov}</span>
                    </>
                  );
                })()}
              </div>
            </div>
            <img
              src={appPath(getVehicleImage(booking.vehicle))}
              alt={booking.vehicle}
              className="relative z-20 mt-8 h-38 w-auto object-contain drop-shadow-sm sm:h-36 lg:mt-0 lg:h-48 lg:w-full lg:max-w-[92%]"
            />
          </div>
        </div>

        {/* แผนที่จุดจอดแบบฝังในหน้า (Admin เห็นทุกสถานะ, User เห็นเมื่อรอรับรถ) */}
        {(isAdmin || booking.state === "waitingPickup") && (() => {
          const zone = getDetailParkingZone(booking.id || id);
          const pickupSpotText = booking.parkingSpot || zone.label;
          const returnSpotText = booking.returnSpot || booking.parkingSpot || zone.label;
          const isPickupRiverside = pickupSpotText.toLowerCase().includes("riverside");
          const isReturnRiverside = returnSpotText.toLowerCase().includes("riverside");
          const isDifferentSide =
            booking.state === "returned" &&
            isPickupRiverside !== isReturnRiverside;
          return (
            <section className="flex flex-col rounded-2xl border bg-card p-5 shadow-xs">
              <h2 className="text-base font-bold">
                {isAdmin ? "จุดรับรถ - จุดคืนรถ" : "สถานที่จอดรถ (จุดรับรถ)"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {isAdmin ? (
                  <>
                    <span className="lg:block">จุดรับรถ: {pickupSpotText}</span>
                    <span className="lg:block">{" "}จุดคืนรถ: {returnSpotText}</span>
                  </>
                ) : (
                  `${zone.label} · ทะเบียน ${booking.plate}`
                )}
              </p>

              {isAdmin && isDifferentSide && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-3 rounded-xl border border-rose-300/90 bg-gradient-to-r from-rose-50 via-rose-50/90 to-amber-50/70 p-3 text-sm shadow-2xs"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-rose-100 text-rose-600 ring-1 ring-rose-200">
                    <AlertTriangle className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-rose-900">
                        แจ้งเตือน: จอดคืนรถคนละฝั่ง
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-rose-800/90">
                      รับรถฝั่ง{isPickupRiverside ? " Riverside" : "อาคารสำนักงานใหญ่"} แต่คืนรถฝั่ง
                      {isReturnRiverside ? " Riverside" : "อาคารสำนักงานใหญ่"} กรุณาตรวจสอบและแจ้งผู้ใช้งาน
                    </p>
                  </div>
                </div>
              )}

              <div className="relative my-3 h-72 w-full overflow-hidden rounded-xl border bg-white sm:h-80 lg:h-auto lg:min-h-[260px] lg:flex-1">
                <ParkingMap3D
                  initialSpotId={isPickupRiverside ? "rv-cctc" : zone.id}
                  navigating={navigating}
                  originLabel={isAdmin ? "จุดรับรถ" : "ตำแหน่งของคุณ"}
                  carLabel={isAdmin ? "จุดคืนรถ" : "รถจอดอยู่ตรงนี้"}
                  showCarPin={isAdmin ? booking.state === "returned" : true}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => setNavigating((v) => !v)}
                    className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${navigating ? "bg-emerald-600 text-white" : "border bg-white text-slate-700 hover:bg-slate-100"}`}
                  >
                    <Navigation className="size-4" />
                    <span>{navigating ? "กำลังนำทางเดินไปหารถ..." : "นำทาง"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setMapFullscreen(true)}
                  className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-lg border bg-white px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                >
                  <Maximize2 className="size-4" />
                  <span>เต็มจอ</span>
                </button>
              </div>

              {mapFullscreen && (
                <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4">
                  <div className="relative flex h-[calc(100dvh-2rem)] max-h-[820px] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl lg:h-[calc(100dvh-3rem)] lg:max-w-6xl">
                    <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-foreground">
                          แผนที่จุดจอดรถ
                          <span className="block text-sm font-semibold text-foreground/90">{booking.vehicle}</span>
                        </h3>
                        <p className="text-xs text-muted-foreground">{zone.label} · ทะเบียน {booking.plate}</p>
                      </div>
                      <button
                        type="button"
                        aria-label="ปิดแผนที่"
                        onClick={() => setMapFullscreen(false)}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full border bg-slate-50 text-slate-600 hover:bg-slate-100"
                      >
                        <X className="size-4" />
                      </button>
                    </div>

                    <div className="relative min-h-0 flex-1 overflow-hidden">
                      <ParkingMap3D
                        initialSpotId={isPickupRiverside ? "rv-cctc" : zone.id}
                        navigating={navigating}
                        originLabel={isAdmin ? "จุดรับรถ" : "ตำแหน่งของคุณ"}
                        carLabel={isAdmin ? "จุดคืนรถ" : "รถจอดอยู่ตรงนี้"}
                        showCarPin={isAdmin ? booking.state === "returned" : true}
                      />
                    </div>

                    {!isAdmin && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-slate-50 px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setNavigating((v) => !v)}
                          className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${navigating ? "bg-emerald-600 text-white" : "border bg-white text-slate-700 hover:bg-slate-100"}`}
                        >
                          <Navigation className="size-4" />
                          <span>{navigating ? "กำลังนำทางเดินไปหารถ..." : "นำทาง"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          );
        })()}

        {/* สถานะกำลังใช้งาน: กรอกเลขไมล์คืนรถ + แนบรูปรถ 4 ด้าน (User หรือ Admin ที่จองเอง) */}
        {(!isAdmin || isOwnBooking) && booking.state === "inUse" && (() => {
          const startKm = Number(booking.pickupOdometer) || getFallbackStartOdometer(booking.id || id);
          return (
            <section className="flex flex-col justify-center rounded-2xl border bg-card p-5 shadow-xs">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const endKm = Number(returnOdometer);
                  if (!returnOdometer || Number.isNaN(endKm) || endKm <= startKm) {
                    setOdometerError(`เลขไมล์คืนรถต้องมากกว่าไมล์เริ่มต้น (${startKm.toLocaleString()} กม.)`);
                    return;
                  }
                  setOdometerError("");
                  const updated = {
                    ...booking,
                    state: "returned",
                    pickupOdometer: String(startKm),
                    returnOdometer,
                  };
                  setBooking(updated);
                  try {
                    const raw = JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]");
                    const exists = raw.some((x: Record<string, string>) => x.id === id);
                    const next = exists
                      ? raw.map((x: Record<string, string>) =>
                        x.id === id
                          ? { ...x, state: "returned", pickupOdometer: String(startKm), returnOdometer }
                          : x,
                      )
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
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-50 px-3.5 py-2.5 text-sm">
                  <span className="text-muted-foreground">เลขไมล์เริ่มต้น</span>
                  <span className="font-bold text-foreground">{startKm.toLocaleString()} กม.</span>
                </div>
                <label className="grid gap-1 text-sm font-semibold">
                  เลขไมล์ ณ วันคืนรถ (กม.) *
                  <div className="relative flex items-center">
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={returnOdometer}
                      onChange={(e) => {
                        setReturnOdometer(e.target.value.replace(/\D/g, ""));
                        setOdometerError("");
                      }}
                      placeholder="กรอกเลขไมล์ หรือกดไอคอนกล้อง"
                      className="h-11 w-full rounded-lg border pr-12 pl-3 font-normal outline-none focus:border-primary"
                    />
                    <label
                      title="ถ่ายรูปหรือเลือกรูปเลขไมล์"
                      className="absolute right-1.5 grid size-8 cursor-pointer place-items-center rounded-md text-primary transition hover:bg-primary/10"
                    >
                      <Camera className={`size-4.5 ${odometerScanning ? "animate-pulse" : ""}`} />
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setOdometerPhotoName(file.name);
                          setOdometerError("");
                          setOdometerScanning(true);
                          setTimeout(() => {
                            const suggested = startKm + Math.floor(25 + Math.random() * 140);
                            setReturnOdometer(String(suggested));
                            setOdometerScanning(false);
                          }, 700);
                        }}
                      />
                    </label>
                  </div>
                </label>
                {odometerScanning && (
                  <p className="text-xs font-medium text-primary">กำลังอ่านเลขไมล์จากรูปภาพ...</p>
                )}
                {!odometerScanning && odometerPhotoName && (
                  <p className="text-xs text-muted-foreground">
                    แนบรูปแล้ว: {odometerPhotoName} (กรุณาตรวจสอบเลขไมล์ก่อนบันทึก)
                  </p>
                )}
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

                <button type="submit" className="h-11 rounded-lg border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition hover:brightness-110 active:translate-y-[1px]">บันทึกการคืนรถ</button>
              </form>
            </section>
          );
        })()}

        {/* สถานะรออนุมัติ / คืนรถแล้ว / ยกเลิกแล้ว (User): ข้อมูลการจองรถ + ข้อมูลผู้จอง ฝั่งขวาของการ์ดรถ (Desktop) */}
        {!isAdmin && (booking.state === "pendingApproval" || booking.state === "returned" || booking.state === "cancelled") && (
          <div className="hidden space-y-4 lg:block">
            <section className="rounded-2xl border bg-card p-5 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-lg font-bold">ข้อมูลการจองรถ</h1>
                <span className={`rounded-full px-3 py-0.5 text-xs font-semibold ${STATUS_BADGE_CLASSES[booking.state] || "bg-muted text-muted-foreground"}`}>
                  {STATUS_LABELS[booking.state] || booking.state}
                </span>
              </div>
              <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted-foreground">รหัสการจอง</dt><dd className="font-semibold">{booking.bookingNumber}</dd></div>
                <div><dt className="text-xs text-muted-foreground">รุ่นรถ</dt><dd className="font-semibold">{booking.vehicle}</dd></div>
                <div><dt className="text-xs text-muted-foreground">ทะเบียนรถ</dt><dd className="font-semibold">{booking.plate} {booking.vehicleProvince}</dd></div>
                <div><dt className="text-xs text-muted-foreground">จุดหมายปลายทาง / จังหวัด</dt><dd className="font-semibold">{booking.destination} ({booking.province})</dd></div>
                <div><dt className="text-xs text-muted-foreground">เวลารับรถ</dt><dd className="font-semibold">{formatThaiDateText(pickupPart?.replace(/^รับ\s*/, ""))}</dd></div>
                <div><dt className="text-xs text-muted-foreground">เวลาคืนรถ</dt><dd className="font-semibold">{formatThaiDateText(returnPart?.replace(/^คืน\s*/, ""))}</dd></div>
              </dl>
            </section>
            <section className="rounded-2xl border bg-card p-5 shadow-xs">
              <h2 className="mb-3 text-base font-bold">ข้อมูลผู้จอง</h2>
              <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted-foreground">ชื่อ-สกุล</dt><dd className="font-semibold">{booking.requesterName}</dd></div>
                <div><dt className="text-xs text-muted-foreground">อีเมล</dt><dd className="font-semibold">{booking.requesterEmail}</dd></div>
                <div><dt className="text-xs text-muted-foreground">เบอร์โทร</dt><dd className="font-semibold">{booking.phone}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Cost Center</dt><dd className="font-semibold">{booking.costCenter}</dd></div>
              </dl>
            </section>
          </div>
        )}
      </div>

      {/* Layout 2 คอลัมน์บน Desktop */}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className={`space-y-4 ${!isAdmin && (booking.state === "returned" || booking.state === "pendingApproval" || booking.state === "cancelled") ? "lg:hidden" : ""}`}>
          {/* กล่อง 1: ข้อมูลการจองและรถ */}
          <section className="rounded-2xl border bg-card p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-lg font-bold">ข้อมูลการจองรถ</h1>
              <span
                className={`rounded-full px-3 py-0.5 text-xs font-semibold ${isAdmin && (booking.state === "inUse" || booking.state === "approved")
                  ? STATUS_BADGE_CLASSES.approved
                  : STATUS_BADGE_CLASSES[booking.state] || "bg-muted text-muted-foreground"
                  }`}
              >
                {booking.state === "notApproved" && booking.notApprovedReason === "expired"
                  ? "ไม่อนุมัติ/หมดเวลา"
                  : isAdmin && (booking.state === "inUse" || booking.state === "approved")
                    ? "ยืนยันแล้ว (รับรถแล้ว)"
                    : isAdmin && booking.state === "waitingPickup"
                      ? "อนุมัติแล้ว (รอรับรถ)"
                      : STATUS_LABELS[booking.state] || booking.state}
              </span>
            </div>
            <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-muted-foreground">รหัสการจอง</dt><dd className="font-semibold">{booking.bookingNumber}</dd></div>
              <div><dt className="text-xs text-muted-foreground">รุ่นรถ</dt><dd className="font-semibold">{booking.vehicle}</dd></div>
              <div><dt className="text-xs text-muted-foreground">ทะเบียนรถ</dt><dd className="font-semibold">{booking.plate} {booking.vehicleProvince}</dd></div>
              <div><dt className="text-xs text-muted-foreground">จุดหมายปลายทาง / จังหวัด</dt><dd className="font-semibold">{booking.destination} ({booking.province})</dd></div>
              <div>
                <dt className="text-xs text-muted-foreground">{isAdmin ? "จุดรับรถ" : "จุดจอดรถ"}</dt>
                <dd className="flex items-start gap-1.5 font-semibold">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-forebackground" />
                  <span>
                    {(() => {
                      const txt = booking.parkingSpot || "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 1";
                      const parts = txt.split("·").map((s) => s.trim());
                      return parts.length > 1 ? (
                        <>
                          {parts[0]}
                          <br />
                          <span className="text-xs font-normal text-muted-foreground">
                            {parts.slice(1).join(" · ")}
                          </span>
                        </>
                      ) : (
                        txt
                      );
                    })()}
                  </span>
                </dd>
              </div>
              {isAdmin && (
                <div>
                  <dt className="text-xs text-muted-foreground">จุดคืนรถ</dt>
                  <dd className="flex items-start gap-1.5 font-semibold">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-forebackground" />
                    <span>
                      {(() => {
                        const txt =
                          booking.returnSpot ||
                          booking.parkingSpot ||
                          "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 1";
                        const parts = txt.split("·").map((s) => s.trim());
                        return parts.length > 1 ? (
                          <>
                            {parts[0]}
                            <br />
                            <span className="text-xs font-normal text-muted-foreground">
                              {parts.slice(1).join(" · ")}
                            </span>
                          </>
                        ) : (
                          txt
                        );
                      })()}
                    </span>
                  </dd>
                </div>
              )}
              <div><dt className="text-xs text-muted-foreground">เวลารับรถ</dt><dd className="font-semibold">{formatThaiDateText(pickupPart?.replace(/^รับ\s*/, ""))}</dd></div>
              <div><dt className="text-xs text-muted-foreground">เวลาคืนรถ</dt><dd className="font-semibold">{formatThaiDateText(returnPart?.replace(/^คืน\s*/, ""))}</dd></div>
              <div><dt className="text-xs text-muted-foreground">ไมล์เริ่ม</dt><dd className="font-semibold">{booking.pickupOdometer || "—"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">ไมล์คืน</dt><dd className="font-semibold">{booking.returnOdometer || "—"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">ระยะทาง</dt><dd className="font-semibold">{distanceKm}</dd></div>
              {/* <div><dt className="text-vs text-muted-foreground">จุดจอดรถ</dt><dd className="font-semibold">{booking.pickupAt}</dd></div> */}
            </dl>
          </section>

          {/* กล่อง 4: หลักฐานการรับรถ (วางฝั่งซ้ายใต้ข้อมูลการจองรถ) */}
          {(showPickupEvidence || booking.state === "waitingPickup") && !(!isAdmin && booking.state === "returned") && (
            <section className="rounded-2xl border bg-card p-5 shadow-xs">
              <h2 className="mb-3 text-base font-bold">หลักฐานการรับรถ</h2>
              <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted-foreground">เวลารับรถจริง</dt><dd className="font-semibold">{showPickupEvidence ? (booking.pickupAt || "—") : "—"}</dd></div>
                <div><dt className="text-xs text-muted-foreground">ผู้รับรถ</dt><dd className="font-semibold">{showPickupEvidence ? (booking.pickupRecipient || booking.requesterName) : "—"}</dd></div>
                <div>
                  <dt className="text-xs text-muted-foreground">เลขไมล์เริ่มต้น</dt>
                  <dd className="font-semibold">
                    {showPickupEvidence
                      ? `${(Number(booking.pickupOdometer) || getFallbackStartOdometer(booking.id || id)).toLocaleString()} กม.`
                      : "—"}
                  </dd>
                </div>
                {showPickupEvidence && booking.returnOdometer ? (
                  <div>
                    <dt className="text-xs text-muted-foreground">เลขไมล์คืนรถ</dt>
                    <dd className="font-semibold">{Number(booking.returnOdometer).toLocaleString()} กม.</dd>
                  </div>
                ) : (
                  <div>
                    <dt className="text-xs text-muted-foreground">เลขไมล์คืนรถ</dt>
                    <dd className="font-semibold">—</dd>
                  </div>
                )}
              </dl>
            </section>
          )}
        </div>

        {!isAdmin && (booking.state === "pendingApproval" || booking.state === "returned" || booking.state === "cancelled") && (
          <section className="hidden rounded-2xl border bg-card p-5 shadow-xs lg:block">
            <h2 className="mb-3 text-base font-bold">ผู้อนุมัติ</h2>
            <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-muted-foreground">ผู้อนุมัติ</dt><dd className="font-semibold">{booking.approverName || "ผู้อนุมัติ"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">อีเมล</dt><dd className="font-semibold">{booking.approver}</dd></div>
            </dl>
          </section>
        )}

        {!isAdmin && (booking.state === "pendingApproval" || booking.state === "returned" || booking.state === "cancelled") && (
          <section className="hidden rounded-2xl border bg-card p-5 shadow-xs lg:block">
            <h2 className="mb-3 text-base font-bold">หลักฐานการรับรถ</h2>
            <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-muted-foreground">เวลารับรถจริง</dt><dd className="font-semibold">{booking.pickupAt || "—"}</dd></div>
              <div><dt className="text-xs text-muted-foreground">ผู้รับรถ</dt><dd className="font-semibold">{booking.state === "returned" ? (booking.pickupRecipient || booking.requesterName || "—") : "—"}</dd></div>
              <div>
                <dt className="text-xs text-muted-foreground">เลขไมล์เริ่มต้น</dt>
                <dd className="font-semibold">
                  {booking.state === "returned"
                    ? `${(Number(booking.pickupOdometer) || getFallbackStartOdometer(booking.id || id)).toLocaleString()} กม.`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">เลขไมล์คืนรถ</dt>
                <dd className="font-semibold">
                  {booking.returnOdometer ? `${Number(booking.returnOdometer).toLocaleString()} กม.` : "—"}
                </dd>
              </div>
            </dl>
          </section>
        )}

        <div className={`space-y-4 ${!isAdmin && (booking.state === "returned" || booking.state === "pendingApproval" || booking.state === "cancelled") ? "lg:hidden" : ""}`}>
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
        </div>
      </div>

      {/* ปุ่มอนุมัติ / ไม่อนุมัติ / รับรถ / ยกเลิกการจอง (เรียงแถวเดียวชิดขวา) */}
      {(isAdmin && booking.state === "pendingApproval") ||
      ((!isAdmin || isOwnBooking) && (booking.state === "pendingApproval" || booking.state === "waitingPickup")) ? (
        <div className="flex flex-wrap justify-end gap-2 sm:flex-nowrap">
          {isAdmin && booking.state === "pendingApproval" && (
            <>
              <button
                type="button"
                onClick={() => setAdminConfirmDecision("approve")}
                className="h-11 rounded-lg border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-5 text-sm font-semibold whitespace-nowrap text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition hover:brightness-110 active:translate-y-[1px]"
              >
                อนุมัติ
              </button>
              <button
                type="button"
                onClick={() => setAdminConfirmDecision("reject")}
                className="h-11 rounded-lg border border-red-700 bg-gradient-to-b from-red-500 via-red-600 to-red-700 px-5 text-sm font-semibold whitespace-nowrap text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_4px_12px_rgba(220,38,38,0.3)] transition hover:brightness-110 active:translate-y-[1px]"
              >
                ไม่อนุมัติ
              </button>
            </>
          )}
          {(!isAdmin || isOwnBooking) && booking.state === "waitingPickup" && (
            <button
              type="button"
              onClick={() => setPickupConfirm(true)}
              className="h-11 rounded-lg border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-5 text-sm font-semibold whitespace-nowrap text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition hover:brightness-110 active:translate-y-[1px]"
            >
              รับรถ
            </button>
          )}
          {(!isAdmin || isOwnBooking) && (booking.state === "pendingApproval" || booking.state === "waitingPickup") && (
            <button
              type="button"
              onClick={() => setCancelConfirm(true)}
              className="h-11 rounded-lg border border-red-700 bg-gradient-to-b from-red-500 via-red-600 to-red-700 px-5 text-sm font-semibold whitespace-nowrap text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_4px_12px_rgba(220,38,38,0.3)] transition hover:brightness-110 active:translate-y-[1px]"
            >
              ยกเลิกการจอง
            </button>
          )}
        </div>
      ) : null}

      {adminConfirmDecision && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-2xl border bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold">
              {adminConfirmDecision === "approve" ? "ยืนยันการอนุมัติ" : "ยืนยันการไม่อนุมัติ"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {adminConfirmDecision === "approve"
                ? "ต้องการยืนยันการอนุมัติคำขอจองรถรายการนี้ใช่หรือไม่?"
                : "ต้องการยืนยันการไม่อนุมัติคำขอจองรถรายการนี้ใช่หรือไม่?"}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdminConfirmDecision(null)}
                className="h-10 rounded-lg border px-4 text-sm font-semibold"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={() => {
                  const decision = adminConfirmDecision;
                  setAdminConfirmDecision(null);
                  handleAdminDecision(decision);
                }}
                className={`h-10 rounded-lg px-4 text-sm font-semibold text-white transition hover:brightness-110 active:translate-y-[1px] ${adminConfirmDecision === "approve"
                  ? "border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)]"
                  : "bg-destructive hover:bg-destructive/90"
                  }`}
              >
                ยืนยัน
              </button>
            </div>
          </div>
        </div>
      )}

      {adminDecisionResult && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <div className="w-full max-w-sm rounded-2xl border bg-white p-6 text-center shadow-xl">
            {adminDecisionResult === "approved" ? (
              <>
                <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-4 ring-emerald-100 animate-in zoom-in-75 duration-300">
                  <svg className="h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </div>
                <p className="text-base font-bold text-foreground">อนุมัติคำขอจองรถแล้ว</p>
                <p className="mt-1 text-sm text-muted-foreground">กำลังพากลับหน้ารายการจองรถ...</p>
              </>
            ) : (
              <>
                <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-rose-50 text-rose-600 ring-4 ring-rose-100 animate-in zoom-in-75 duration-300">
                  <svg className="h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </svg>
                </div>
                <p className="text-base font-bold text-foreground">ไม่อนุมัติคำขอจองรถแล้ว</p>
                <p className="mt-1 text-sm text-muted-foreground">กำลังพากลับหน้ารายการจองรถ...</p>
              </>
            )}
          </div>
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
                  setTimeout(() => {
                    setPickupSuccess(false);
                    router.push("/car-booking");
                  }, 1200);
                }}
                className="h-10 rounded-lg border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-4 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition hover:brightness-110 active:translate-y-[1px]"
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
