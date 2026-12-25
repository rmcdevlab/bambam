"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Calendar,
  CarFront,
  ChevronRight,
  Clock,
  Coins,
  Inbox,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Search,
  SlidersHorizontal,
  User,
  Users,
  Car,
  X,
} from "lucide-react";
import { appPath } from "@/lib/app-path";
import { useMe } from "@/components/shared/me-provider";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ParkingMap3D, resolveParkingSpotId } from "./parking-map-3d";
import { sweepExpiredBookings } from "./booking-availability";

type AdminBookingRow = {
  id: string;
  bookingNumber: string;
  vehicle: string;
  plate: string;
  vehicleProvince?: string;
  period: string;
  state: string;
  requesterName?: string;
  requesterEmail?: string;
  requesterAvatar?: string;
  phone?: string;
  costCenter?: string;
  approver?: string;
  destination?: string;
  province?: string;
  createdAt?: number;
  parkingSpot?: string;
  returnSpot?: string;
  parkedCorrectSide?: boolean;
  notApprovedReason?: string;
};

const getVehicleImage = (vehicle: string) => {
  const v = vehicle.toLowerCase();
  if (v.includes("camry")) return appPath("/brand/camry.png");
  if (v.includes("vios")) return appPath("/brand/Toyota%20Vios%201.5%20Entry%20AT.png");
  if (v.includes("yaris")) return appPath("/brand/Toyota%20Yaris%201.2%20.png");
  return appPath("/brand/Toyota%20Corolla%20Altis%201.6%20G.webp");
};

const BOOKING_STATUS_LABEL: Record<string, { label: string; cls: string; dot: string }> = {
  pendingApproval: {
    label: "รออนุมัติ",
    cls: "border-amber-200/90 bg-gradient-to-t from-amber-100/90 via-amber-50 to-white text-amber-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(202,138,4,0.06)]",
    dot: "bg-amber-500",
  },
  waitingPickup: {
    label: "อนุมัติแล้ว (รอรับรถ)",
    cls: "border-amber-200/90 bg-gradient-to-t from-amber-100/90 via-amber-50 to-white text-amber-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(202,138,4,0.06)]",
    dot: "bg-amber-500",
  },
  approved: {
    label: "ยืนยันแล้ว (รับรถแล้ว)",
    cls: "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]",
    dot: "bg-emerald-500",
  },
  inUse: {
    label: "ยืนยันแล้ว (รับรถแล้ว)",
    cls: "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]",
    dot: "bg-emerald-500",
  },
  returned: {
    label: "คืนรถแล้ว",
    cls: "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]",
    dot: "bg-emerald-500",
  },
  notApproved: {
    label: "ไม่อนุมัติ",
    cls: "border-rose-200/90 bg-gradient-to-t from-rose-100/90 via-rose-50 to-white text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(190,18,60,0.06)]",
    dot: "bg-rose-500",
  },
  cancelled: {
    label: "ยกเลิกแล้ว",
    cls: "border-slate-200/90 bg-gradient-to-t from-slate-200/80 via-slate-100/70 to-white text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.06)]",
    dot: "bg-slate-400",
  },
};

const formatCountdown = (createdAt?: number, nowMs = Date.now()) => {
  const end = (createdAt || nowMs) + 2 * 60 * 60 * 1000;
  const sec = Math.max(0, Math.floor((end - nowMs) / 1000));
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
};

function FlipCountdown({ createdAt, nowMs }: { createdAt?: number; nowMs: number }) {
  const [hh, mm, ss] = formatCountdown(createdAt, nowMs).split(":");
  const groups = [hh, mm, ss];
  return (
    <span className="rgb-countdown inline-flex" aria-label={`เหลือเวลา ${hh}:${mm}:${ss}`}>
      <style jsx>{`
        @property --rgb-angle {
          syntax: "<angle>";
          initial-value: 0deg;
          inherits: false;
        }
        @keyframes rgb-border-spin {
          to {
            --rgb-angle: 360deg;
          }
        }
        .rgb-countdown {
          position: relative;
          isolation: isolate;
          border-radius: 8px;
          padding: 2px;
          background: conic-gradient(
            from var(--rgb-angle),
            #849cd8,
            #929fdd,
            #9c90d9,
            #8970c8,
            #b0bce3,
            #a7c4e3,
            #5c95d5,
            #8da3db
          );
          animation: rgb-border-spin 2s linear infinite;
        }
        .rgb-countdown::before {
          content: "";
          position: absolute;
          inset: -3px;
          z-index: -1;
          border-radius: 11px;
          background: inherit;
          filter: blur(7px);
          opacity: 0.75;
        }
        @keyframes calendarFlip {
          0% {
            transform: perspective(220px) rotateX(-90deg);
            opacity: 0.4;
          }
          100% {
            transform: perspective(220px) rotateX(0deg);
            opacity: 1;
          }
        }
        .flip-digit {
          transform-origin: center bottom;
          animation: calendarFlip 0.45s cubic-bezier(0.22, 1, 0.36, 1);
        }
      `}</style>
      <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#1a375a] px-1.5 py-0.5">
        <Clock className="size-3 shrink-0 text-[#7ba0d2]" />
        <span className="inline-flex items-center gap-0.5">
          {groups.map((pair, gi) => (
            <span key={gi} className="inline-flex items-center gap-0.5">
              {gi > 0 && <span className="px-0.5 text-[10px] font-extrabold text-[#fff]">:</span>}
              {pair.split("").map((digit, di) => (
                <span
                  key={`${di}-${digit}`}
                  className="flip-digit relative inline-flex h-5 w-3.5 items-center justify-center overflow-hidden rounded-[3px] border border-black/5 bg-[#1a375a] font-mono text-[14px] font-extrabold text-[#fff] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                >
                  <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/5" />
                  <span className="relative">{digit}</span>
                </span>
              ))}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

export function AdminCarBookingView() {
  const meState = useMe();
  const meEmail = meState.status === "ready" ? (meState.me.email || "").toLowerCase() : "";
  const mePictureUrl = meState.status === "ready" ? meState.me.pictureUrl : null;
  const [heroImgSrc, setHeroImgSrc] = useState("/brand/ezgif.com-video-to-webp-converter (1).webp");
  const [bookings, setBookings] = useState<AdminBookingRow[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [sortDesc, setSortDesc] = useState(true);
  const [updatedAt, setUpdatedAt] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mapBooking, setMapBooking] = useState<AdminBookingRow | null>(null);
  const [navigating, setNavigating] = useState(false);

  const toggleParkedSide = (bookingId: string) => {
    setBookings((prev) => {
      const next = prev.map((item) =>
        item.id === bookingId
          ? { ...item, parkedCorrectSide: !(item.parkedCorrectSide ?? true) }
          : item,
      );
      try {
        const json = JSON.stringify(next);
        localStorage.setItem("bambam.carBooking.bookings", json);
        sessionStorage.setItem("bambam.carBooking.bookings", json);
      } catch {
        // Ignore storage write errors.
      }
      return next;
    });
  };

  const openParkingMap = (b: AdminBookingRow) => {
    const open = () => {
      setMapBooking(b);
      setNavigating(false);
    };
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        () => open(),
        () => open(),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 },
      );
    } else {
      open();
    }
  };

  useEffect(() => {
    const now = Date.now();
    const ADMIN_DEMO_BOOKINGS: (AdminBookingRow & {
      requesterEmail?: string;
      requesterRole?: string;
      startOdometer?: number;
      endOdometer?: number;
    })[] = [
        {
          id: "booking-002",
          bookingNumber: "CB-2569-000102",
          vehicle: "TOYOTA Altis 1.6G 2WD A/T",
          plate: "4ขย-5932",
          vehicleProvince: "กรุงเทพฯ",
          period: "รับ 09-12-2569 08:00 · คืน 10-12-2569 17:00",
          state: "waitingPickup",
          requesterName: "กมล",
          requesterEmail: "kamon@scg.com",
          requesterRole: "user",
          phone: "081-234-5678",
          costCenter: "CC-1020",
          approver: "somchai.k@scg.com",
          destination: "นิคมอุตสาหกรรมอมตะซิตี้",
          province: "ชลบุรี",
          parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 1",
          parkedCorrectSide: true,
          startOdometer: 45210,
          createdAt: now - 3 * 60 * 60 * 1000,
        },
        {
          id: "admin-demo-pending",
          bookingNumber: "CB-2569-001001",
          vehicle: "TOYOTA Altis 1.6G 2WD A/T",
          plate: "4ขย-5932",
          vehicleProvince: "กรุงเทพฯ",
          period: "รับ 22 ธ.ค. 2569 08:00 · คืน 25 ธ.ค. 2569 17:00",
          state: "pendingApproval",
          requesterName: "กิตติพงศ์ ใจดี",
          requesterEmail: "kittipong.j@scg.com",
          requesterRole: "user",
          phone: "081-234-5678",
          costCenter: "CC-1010",
          approver: "somchai.k@scg.com",
          destination: "โรงงานสระบุรี (CPAC)",
          province: "สระบุรี",
          parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 1",
          parkedCorrectSide: true,
          startOdometer: 45210,
          createdAt: now - 12 * 60 * 1000,
        },
        {
          id: "admin-demo-waiting-pickup",
          bookingNumber: "CB-2569-001002",
          vehicle: "TOYOTA VIOS Minor Change 2019 1.5 Entry A/T",
          plate: "2ขจ-409",
          vehicleProvince: "กรุงเทพฯ",
          period: "รับ 21 ธ.ค. 2569 13:00 · คืน 22 ธ.ค. 2569 17:00",
          state: "waitingPickup",
          requesterName: "ณัฐธิดา ศรีสุข",
          requesterEmail: "natthida.s@scg.com",
          requesterRole: "user",
          phone: "082-345-6789",
          costCenter: "CC-1020",
          approver: "niran.p@scg.com",
          destination: "สำนักงานใหญ่บางซื่อ",
          province: "กรุงเทพมหานคร",
          parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าโรงอาหาร",
          parkedCorrectSide: true,
          startOdometer: 38450,
          createdAt: now - 2 * 60 * 60 * 1000,
        },
        {
          id: "admin-demo-approved",
          bookingNumber: "CB-2569-001003",
          vehicle: "TOYOTA Yaris Ativ 1.2 Sport 2WD A/T",
          plate: "4ขต-5483",
          vehicleProvince: "กรุงเทพฯ",
          period: "รับ 23 ธ.ค. 2569 09:00 · คืน 23 ธ.ค. 2569 18:00",
          state: "approved",
          requesterName: "ธนกร พัฒนากูล",
          requesterEmail: "thanakorn.p@scg.com",
          requesterRole: "user",
          phone: "083-456-7890",
          costCenter: "CC-1030",
          approver: "wanida.s@scg.com",
          destination: "นิคมอุตสาหกรรมอมตะซิตี้",
          province: "ชลบุรี",
          parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดโซนช่อง 3",
          parkedCorrectSide: true,
          startOdometer: 29120,
          createdAt: now - 4 * 60 * 60 * 1000,
        },
        {
          id: "admin-demo-in-use",
          bookingNumber: "CB-2569-001004",
          vehicle: "TOYOTA CAMRY 2.5 Sport 2WD A/T",
          plate: "3ขข-5504",
          vehicleProvince: "กรุงเทพฯ",
          period: "รับ 21 ธ.ค. 2569 08:00 · คืน 21 ธ.ค. 2569 18:30",
          state: "inUse",
          requesterName: "ประวิทย์ มั่นคง",
          requesterEmail: "prawit.m@scg.com",
          requesterRole: "user",
          phone: "084-567-8901",
          costCenter: "CC-1040",
          approver: "somchai.k@scg.com",
          destination: "คลังสินค้าระยอง",
          province: "ระยอง",
          parkingSpot: "จอดฝั่ง Riverside · หน้า-หลัง อ.CCTC",
          parkedCorrectSide: true,
          startOdometer: 61800,
          createdAt: now - 6 * 60 * 60 * 1000,
        },
        {
          id: "admin-demo-returned-ok",
          bookingNumber: "CB-2569-001005",
          vehicle: "TOYOTA Altis 1.6G 2WD A/T",
          plate: "4ขย-5932",
          vehicleProvince: "กรุงเทพฯ",
          period: "รับ 18 ธ.ค. 2569 08:30 · คืน 19 ธ.ค. 2569 16:45",
          state: "returned",
          requesterName: "ศิริพร วงศ์สวัสดิ์",
          requesterEmail: "siriporn.w@scg.com",
          requesterRole: "user",
          phone: "085-678-9012",
          costCenter: "CC-1050",
          approver: "niran.p@scg.com",
          destination: "ศูนย์กระจายสินค้าอยุธยา",
          province: "พระนครศรีอยุธยา",
          parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดอาคาร 2",
          returnSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดอาคาร 2",
          parkedCorrectSide: true,
          startOdometer: 52300,
          endOdometer: 52465,
          createdAt: now - 36 * 60 * 60 * 1000,
        },
        {
          id: "booking-wrong-side-demo",
          bookingNumber: "CB-2569-000999",
          vehicle: "TOYOTA Yaris",
          plate: "4ขฮ-580",
          vehicleProvince: "กรุงเทพฯ",
          period: "รับ 19 ธ.ค. 2569 08:30 · คืน 20 ธ.ค. 2569 17:15",
          state: "returned",
          requesterName: "สมชาย ทดสอบ",
          requesterEmail: "somchai.test@scg.com",
          requesterRole: "user",
          phone: "089-123-4567",
          costCenter: "CC-1020",
          approver: "wanida.s@scg.com",
          destination: "ไซต์งานพระราม 9",
          province: "กรุงเทพมหานคร",
          parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 1",
          returnSpot: "จอดฝั่ง Riverside · หน้า-หลัง อ.CCTC",
          parkedCorrectSide: false,
          startOdometer: 31400,
          endOdometer: 31488,
          createdAt: now - 24 * 60 * 60 * 1000,
        },
        {
          id: "admin-demo-not-approved",
          bookingNumber: "CB-2569-001006",
          vehicle: "TOYOTA Vios 1.5 Entry A/T",
          plate: "2ขษ-2960",
          vehicleProvince: "กรุงเทพฯ",
          period: "รับ 24 ธ.ค. 2569 08:00 · คืน 27 ธ.ค. 2569 17:00",
          state: "notApproved",
          requesterName: "อภิชาติ สุขเจริญ",
          requesterEmail: "apichat.s@scg.com",
          requesterRole: "user",
          phone: "086-789-0123",
          costCenter: "CC-1060",
          approver: "somchai.k@scg.com",
          destination: "สำนักงานสาขาเชียงใหม่",
          province: "เชียงใหม่",
          parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดโซนช่อง 5",
          parkedCorrectSide: true,
          createdAt: now - 48 * 60 * 60 * 1000,
        },
        {
          id: "admin-demo-cancelled",
          bookingNumber: "CB-2569-001007",
          vehicle: "TOYOTA CAMRY 2.5 Sport 2WD A/T",
          plate: "4ขจ-3848",
          vehicleProvince: "กรุงเทพฯ",
          period: "รับ 20 ธ.ค. 2569 09:00 · คืน 20 ธ.ค. 2569 16:00",
          state: "cancelled",
          requesterName: "วิภาดา แสงทอง",
          requesterEmail: "wipada.s@scg.com",
          requesterRole: "user",
          phone: "087-890-1234",
          costCenter: "CC-1070",
          approver: "wanida.s@scg.com",
          destination: "โรงงานปทุมธานี",
          province: "ปทุมธานี",
          parkingSpot: "จอดฝั่ง Riverside · หน้า-หลัง อ.CCTC",
          parkedCorrectSide: true,
          createdAt: now - 60 * 60 * 60 * 1000,
        },
      ];

    const syncBookings = () => {
      const t = Date.now();
      setNowMs(t);
      const list = (sweepExpiredBookings(t) as AdminBookingRow[]).filter((b) => {
        const v = (b.vehicle || "").toLowerCase();
        return !v.includes("hilux") && !v.includes("revo");
      });
      const isDemoBooking = (b: AdminBookingRow) =>
        b.id.startsWith("admin-demo-") || b.id === "booking-wrong-side-demo";
      const realBookings = list.filter((b) => !isDemoBooking(b));
      if (realBookings.length > 0) {
        if (realBookings.length !== list.length) {
          try {
            const json = JSON.stringify(realBookings);
            localStorage.setItem("bambam.carBooking.bookings", json);
            sessionStorage.setItem("bambam.carBooking.bookings", json);
          } catch {
            // Ignore storage errors.
          }
        }
        setBookings(realBookings);
      } else {
        const existingIds = new Set(list.map((b) => b.id));
        const missingSamples = ADMIN_DEMO_BOOKINGS.filter((s) => !existingIds.has(s.id));
        if (missingSamples.length > 0) {
          const next = [...missingSamples, ...list];
          try {
            const json = JSON.stringify(next);
            localStorage.setItem("bambam.carBooking.bookings", json);
            sessionStorage.setItem("bambam.carBooking.bookings", json);
          } catch {
            // Ignore storage errors.
          }
          setBookings(next);
        } else {
          setBookings(list);
        }
      }
    };
    syncBookings();
    const timer = setInterval(syncBookings, 1000);
    window.addEventListener("storage", syncBookings);
    window.addEventListener("focus", syncBookings);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", syncBookings);
      window.removeEventListener("focus", syncBookings);
    };
  }, []);

  useEffect(() => {
    setHeroImgSrc(`/brand/bam-leopard-driving.webp?v=${Date.now()}`);
    const preload2 = new Image();
    preload2.src = appPath("/brand/video_1_40frames_transparent-v2-ezgif.com-gif-to-webp-converter.webp");
    const endTimer = setTimeout(() => {
      setHeroImgSrc("/brand/video_1_40frames_transparent-v2-ezgif.com-gif-to-webp-converter.webp");
    }, 5250);

    const now = new Date();
    setUpdatedAt(
      `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    );

    try {
      const raw = JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]");
      if (Array.isArray(raw)) setBookings(raw as AdminBookingRow[]);
    } catch {
      // Ignore storage errors.
    }

    return () => clearTimeout(endTimer);
  }, []);

  const filteredBookings = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = bookings.filter((b) => {
      if (statusFilter !== "all") {
        if (statusFilter === "inUse") {
          if (b.state !== "inUse" && b.state !== "approved") return false;
        } else if (b.state !== statusFilter) {
          return false;
        }
      }
      if (q) {
        const hay = `${b.bookingNumber} ${b.vehicle} ${b.plate} ${b.requesterName ?? ""} ${b.destination ?? ""} ${b.province ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) =>
      sortDesc ? (b.createdAt ?? 0) - (a.createdAt ?? 0) : (a.createdAt ?? 0) - (b.createdAt ?? 0),
    );
  }, [bookings, query, statusFilter, sortDesc]);
  return (
    <div className="mx-auto w-full px-4 pb-24 pt-3 lg:px-0 lg:pb-10 lg:pt-4">
      <style jsx>{`
        .hero-car-drive-in {
          animation: heroCarDriveIn 4s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .hero-bubble-pop {
          animation: heroBubblePop 0.45s cubic-bezier(0.22, 1, 0.36, 1) 2.5s both;
        }
        @keyframes heroBubblePop {
          from {
            opacity: 0;
            transform: translateY(8px) scale(0.92);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes heroCarDriveIn {
          from {
            transform: translate(-235px, -110px);
            opacity: 0;
          }
          15% {
            opacity: 1;
          }
          to {
            transform: translate(0, 0);
            opacity: 1;
          }
        }
        .license-plate {
          position: relative;
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          min-width: 86px;
          padding: 4px 10px 3px;
          white-space: nowrap;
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
            inset 0 1px 2px rgba(255, 255, 255, 1),
            inset 0 -2px 3px rgba(100, 110, 120, 0.16);
          transform: perspective(300px) rotateY(-2deg);
          overflow: hidden;
          isolation: isolate;
        }
        .plate-number {
          position: relative;
          z-index: 1;
          color: #111827;
          font-size: 14px;
          font-weight: 800;
          line-height: 1.15;
          letter-spacing: 0.3px;
        }
        .plate-province {
          position: relative;
          z-index: 1;
          color: #343a40;
          font-size: 9.5px;
          font-weight: 600;
          line-height: 1.2;
        }
        @keyframes heroRiseUp {
          0% {
            opacity: 0;
            transform: translateY(22px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .hero-rise {
          opacity: 0;
          animation: heroRiseUp 0.6s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>
      {/* Hero Banner (คงดีไซน์เดิม + ปุ่มจัดการรถ & จัดการบัญชีผู้ใช้สำหรับ Admin) */}
      <section className="mb-6 overflow-hidden rounded-[22px] bg-[#2741FA] px-5 py-6 text-white shadow-sm lg:px-9 lg:py-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4 lg:gap-6">
            <div className="hero-rise flex shrink-0 flex-col items-start lg:items-center" style={{ animationDelay: "0ms" }}>
              <div className="hero-bubble-pop relative mb-2 rounded-2xl bg-white px-3.5 py-2 text-[11px] font-medium leading-snug text-[#1833cd] shadow-md lg:text-[13px]">
                มาจองรถกับ BAM ไหม? <span className="font-semibold"><br />ไปไหนดี</span>
                <span className="absolute -bottom-1.5 left-8 h-3 w-3 rotate-45 bg-white lg:left-1/2 lg:-translate-x-1/2" />
              </div>
              <div className="relative grid h-32 w-32 place-items-center rounded-full border border-white/25 shadow-[0_0_0_10px_rgba(255,255,255,0.06)] lg:h-44 lg:w-44">
                <img
                  src={appPath("/brand/video_1_40frames_transparent-v2-ezgif.com-gif-to-webp-converter.webp")}
                  alt="BAMBAM จองรถ"
                  className="hero-car-drive-in h-34 w-34 object-contain drop-shadow-md lg:-mt-4 lg:h-52 lg:w-52"
                />
              </div>
            </div>

            <div className="min-w-0">
              <span className="hero-rise mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/35 bg-white/10 px-2.5 py-1 text-[9px] font-medium lg:px-3.5 lg:py-1.5 lg:text-[13.5px]" style={{ animationDelay: "80ms" }}>
                <span className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_0_3px_rgba(110,231,183,0.25)]" />
                ผู้ดูแลระบบ · จองรถส่วนกลาง
              </span>
              <h1 className="hero-rise text-[26px] font-bold leading-tight lg:whitespace-nowrap lg:text-[38px]" style={{ animationDelay: "150ms" }}>
                จองรถ... <br className="lg:hidden" />
                <span className="relative inline-block">
                  <span>ให้เราช่วยดูแล</span>
                  <svg
                    className="rh-underline pointer-events-none absolute -bottom-1.5 left-0 h-3 w-full text-[#8CEBFF]"
                    viewBox="0 0 240 12"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 9 Q110 -1 238 5"
                      stroke="#b4f5df"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>
              <p className="hero-rise mt-1.5 text-[13px] text-white/90 lg:mt-2 lg:whitespace-nowrap lg:text-[18px]" style={{ animationDelay: "220ms" }}>
                จองรถ <br className="lg:hidden" />และติดตามความคืบหน้าได้ที่นี่
              </p>
            </div>
          </div>

          <div className="hero-rise rounded-[20px] border border-white/25 bg-white/10 p-3.5 text-center lg:flex lg:w-80 lg:shrink-0 lg:mr-10 lg:flex-col lg:items-center lg:justify-center lg:p-4" style={{ animationDelay: "280ms" }}>
            <Link
              href="/car-booking/search"
              className="hero-rise rh-report relative z-20 flex h-15.5 w-full cursor-pointer items-center justify-between gap-4 overflow-hidden rounded-2xl bg-white px-5 text-[18px] font-semibold text-[#2741FA] shadow-md transition hover:bg-indigo-50 lg:mx-0 lg:mt-0 lg:w-full"
              style={{ animationDelay: "340ms" }}
            >
              <Plus className="size-4.5" />
              <span>จองรถ</span>
              <ArrowRight className="size-4.5" />
            </Link>
            <p className="hero-rise mt-2.5 text-[12.5px] text-white/85" style={{ animationDelay: "400ms" }}>เลือกจัดการรถหรือบัญชีผู้ใช้ได้ทันที</p>
          </div>
        </div>
      </section>

      {/* รายการจองรถ (ดีไซน์เดียวกับรายการงานซ่อม ไม่มี subhead) */}
      <section className="rounded-2xl border bg-card p-4 shadow-xs lg:p-6">
        <div className="flex items-center justify-between gap-2 border-b pb-3.5">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-foreground">รายการจองรถ</h2>
            <span className="inline-grid h-6 min-w-6 place-items-center rounded-full bg-secondary px-2 text-[13px] font-bold text-primary">
              {filteredBookings.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="size-2 rounded-full bg-emerald-600" />
            <span>อัปเดตล่าสุด {updatedAt || "--:--"}</span>
          </div>
        </div>

        {/* Search + Sort + Filter */}
        <div className="relative z-[45] mt-4 flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหารหัสจอง หรือ รุ่นรถ"
              className="h-11 w-full rounded-xl border bg-[#f1f3f6] pr-3.5 pl-10 text-sm outline-none focus:border-primary"
            />
          </div>

          <button
            type="button"
            aria-label="เรียงลำดับ"
            onClick={() => {
              setSortOpen((v) => !v);
              setFilterOpen(false);
            }}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border bg-[#f1f3f6] text-foreground transition hover:bg-muted"
          >
            <ArrowUpDown className="size-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setFilterOpen((v) => !v);
              setSortOpen(false);
            }}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border bg-[#f1f3f6] px-3.5 text-sm font-medium text-foreground transition hover:bg-muted "
          >
            <SlidersHorizontal className="size-4" />
            <span>ตัวกรอง</span>
          </button>

          {sortOpen && (
            <div className="absolute top-full right-24 z-[45] mt-1.5 w-40 rounded-2xl border bg-white py-1.5 shadow-xl">
              <div className="px-4 py-1 text-xs font-semibold text-muted-foreground ">เรียวลำดับ</div>
              {[
                { desc: true, label: "จองใหม่สุดก่อน" },
                { desc: false, label: "จองเก่าสุดก่อน" },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    setSortDesc(opt.desc);
                    setSortOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>{opt.label}</span>
                  <span className="font-bold text-black">{sortDesc === opt.desc ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          )}

          {filterOpen && (
            <div className="absolute top-full right-0 z-[45] mt-1.5 w-52 rounded-2xl border bg-white py-1.5 shadow-xl">
              <div className="px-4 py-1 text-xs font-semibold text-muted-foreground">สถานะ</div>
              {[
                { key: "all", label: "ทั้งหมด" },
                { key: "pendingApproval", label: "รออนุมัติ" },
                { key: "waitingPickup", label: "อนุมัติแล้ว (รอรับรถ)" },
                { key: "inUse", label: "ยืนยันแล้ว (รับรถแล้ว)" },
                { key: "returned", label: "คืนรถแล้ว" },
                { key: "notApproved", label: "ไม่อนุมัติ" },
                { key: "cancelled", label: "ยกเลิกแล้ว" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.key);
                    setFilterOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>{opt.label}</span>
                  <span className="font-bold text-black">{statusFilter === opt.key ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Booking List or Empty State */}
        {filteredBookings.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-4 py-14 text-center">
            <div className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-slate-100 text-slate-500">
              <Inbox className="size-6" />
            </div>
            <p className="text-base font-bold text-foreground">ไม่มีข้อมูล</p>
            <p className="mt-1 text-sm text-muted-foreground">ยังไม่มีรายการจองรถในระบบ</p>
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-4 md:grid-cols-2 lg:hidden">
              {filteredBookings.map((b) => {
                const st = BOOKING_STATUS_LABEL[b.state] ?? {
                  label: b.state,
                  cls: "bg-slate-100 text-slate-600 border-slate-200",
                  dot: "bg-slate-400",
                };
                const normalizedPlate = (b.plate || "")
                  .trim()
                  .replace(/\s*(กรุงเทพมหานคร|กรุงเทพฯ|กรุงเทพ)\s*$/, " $1")
                  .trim();
                const plateParts = normalizedPlate.split(/\s+/).filter(Boolean);
                const hasTrailingProv =
                  plateParts.length > 1 && /กรุงเทพ/.test(plateParts[plateParts.length - 1]);
                const plateNum = hasTrailingProv
                  ? plateParts.slice(0, -1).join(" ")
                  : normalizedPlate;
                const plateProv =
                  b.vehicleProvince?.trim() ||
                  (hasTrailingProv ? plateParts[plateParts.length - 1] : "กรุงเทพฯ");

                const [pickupText, returnText] = (b.period || "").split("·").map((s) => s.trim());
                const isRiverside = (b.parkingSpot || "").toLowerCase().includes("riverside");

                return (
                  <article
                    key={b.id}
                    className="overflow-hidden rounded-2xl border border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)]"
                  >
                    {/* Top: Countdown + Status + License Plate + Car Image */}
                    <div className="relative bg-gradient-to-b from-white/95 via-white/80 to-slate-100/50 h-36 px-4 pt-3 pb-2.5">
                      <div className="flex items-center justify-between gap-2">
                        {b.state === "pendingApproval" ? (
                          <FlipCountdown createdAt={b.createdAt} nowMs={nowMs} />
                        ) : (
                          <span />
                        )}
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-center text-xs leading-tight font-semibold shadow-2xs ${st.cls}`}
                        >
                          <span className={`size-1.5 shrink-0 rounded-full ${st.dot}`} />
                          {(() => {
                            const match = st.label.match(/^(.+?)\s*(\(.+\))$/);
                            if (!match) return <span>{st.label}</span>;
                            return (
                              <span className="flex flex-col items-center sm:flex-row sm:gap-1">
                                <span>{match[1]}</span>
                                <span className="text-[10.5px] font-medium opacity-90 sm:text-xs sm:font-semibold sm:opacity-100">
                                  {match[2]}
                                </span>
                              </span>
                            );
                          })()}
                        </span>
                      </div>

                      <div className="relative -mt-1 flex h-[104px] items-center justify-between gap-2">
                        <div className="license-plate z-40 shrink-0">
                          <span className="plate-number">{plateNum}</span>
                          <span className="plate-province">{plateProv}</span>
                        </div>
                        <img
                          src={getVehicleImage(b.vehicle)}
                          alt={b.vehicle}
                          className={`relative z-20 max-w-[70%] flex-1 object-contain object-right drop-shadow-md ${/altis|jazz/i.test(b.vehicle)
                              ? "h-30 mt-5"
                              : /yaris/i.test(b.vehicle)
                                ? "h-30 -mt-1"
                                : "h-26 -mt-1"
                            }`}
                        />
                      </div>
                    </div>

                    {/* Bottom: Admin Booking Details */}
                    <div className="border-t border-white/80 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="whitespace-nowrap text-[14px] font-bold leading-snug text-slate-900">
                            {b.vehicle}
                          </h3>

                          <button
                            type="button"
                            onClick={() => openParkingMap(b)}
                            className="group relative mt-1.5 inline-flex items-center gap-1 overflow-hidden rounded-lg border border-slate-300/85 bg-gradient-to-t from-[#cfd7e3] via-[#e9eef5] to-white px-1.5 py-0 text-[10px] font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.08)] transition-all hover:border-slate-400 hover:brightness-[1.03] active:translate-y-[1px]"
                          >
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 -translate-x-[130%] skew-x-[-25deg] bg-gradient-to-r from-transparent via-white/75 to-transparent transition-transform duration-500 ease-in-out group-hover:translate-x-[130%]"
                            />
                            <MapPin className="relative z-10 size-3 shrink-0 text-slate-500" />
                            <span className="relative z-10 truncate">
                              {isRiverside ? "จอดฝั่ง Riverside" : "จอดฝั่งอาคารสำนักงานใหญ่"}
                            </span>
                          </button>
                        </div>

                        <div className="mt-6 grid shrink-0 grid-cols-[10px_auto] items-center gap-x-1.5 text-left text-[10px] text-slate-800 lg:mt-0">
                          {(() => {
                            const [rawPickup = "", rawReturn = ""] = (b.period || "")
                              .split("·")
                              .map((s) => s.trim());
                            const pickupText = rawPickup.replace(/^รับ\s*/, "รับรถ: ") || "รับรถ: —";
                            const returnText = rawReturn.replace(/^คืน\s*/, "คืนรถ: ") || "คืนรถ: —";
                            return (
                              <>
                                <Calendar className="h-[10px] w-[10px] text-slate-700" />
                                <p className="whitespace-nowrap">{pickupText}</p>
                                <span className="flex justify-center py-0.5">
                                  <span className="-mt-1 -mb-1 h-2 w-px bg-slate-400" />
                                </span>
                                <span />
                                <Calendar className="h-[10px] w-[10px] text-slate-700" />
                                <p className="whitespace-nowrap">{returnText}</p>
                              </>
                            );
                          })()}
                        </div>
                      </div>

                      <div className="-mt-5 space-y-1 text-[11px] font-semibold text-slate-700">
                        <div className="flex items-center gap-1.5">
                          <User className="size-3.5 shrink-0 text-[#5b6676]" />
                          <span className="truncate">{b.requesterName || "ผู้ใช้งาน"}</span>
                        </div>

                        {b.phone && (
                          <div className="flex items-center gap-1.5">
                            <Phone className="size-3.5 shrink-0 text-[#5b6676]" />
                            <span className="truncate">{b.phone}</span>
                          </div>
                        )}

                        {b.costCenter && (
                          <div className="flex items-center gap-1.5">
                            <Coins className="size-3.5 shrink-0 text-[#5b6676]" />
                            <span className="truncate">Cost Center: {b.costCenter}</span>
                          </div>
                        )}

                        {b.approver && (
                          <div className="flex items-center gap-1.5">
                            <User className="size-3.5 shrink-0 text-[#5b6676]" />
                            <span className="truncate">ผู้อนุมัติ: {b.approver}</span>
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-300/60 pt-3">
                        <div>
                          <div className="text-[11px] text-slate-500">รหัสจอง</div>
                          <div className="text-xs font-bold text-slate-900">{b.bookingNumber}</div>
                        </div>
                        <Link
                          href={`/car-booking/detail?id=${encodeURIComponent(b.id)}`}
                          className="inline-flex h-9 items-center gap-1 rounded-xl bg-gradient-to-b from-[#3b56ff] via-[#2741fa] to-[#1a31d6] px-4 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_14px_rgba(39,65,250,0.32)] transition hover:brightness-105 active:translate-y-[1px]"
                        >
                          <span>ดูรายละเอียด</span>
                          <ChevronRight className="size-4" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="mt-4 hidden overflow-x-auto lg:-mx-6 lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-y border-border bg-muted/40 text-xs font-semibold text-muted-foreground">
                    <th className="py-3 pr-3 pl-6 font-medium">รถที่จอง / เลขที่จอง</th>
                    <th className="px-3 py-3 font-medium">ทะเบียน</th>
                    <th className="px-3 py-3 font-medium">เวลารับรถ</th>
                    <th className="px-3 py-3 font-medium">เวลาคืนรถ</th>
                    <th className="px-3 py-3 font-medium">สถานะล่าสุด</th>
                    <th className="min-w-[130px] px-3 py-3 font-medium whitespace-nowrap">จอดรถถูกฝั่ง</th>
                    <th className="px-3 py-3 font-medium">ระยะเวลาอนุมัติ</th>
                    <th className="px-3 py-3 font-medium">ผู้จอง / ปลายทาง</th>
                    <th className="py-3 pr-6 pl-3 text-right font-medium">รายละเอียด</th>
                  </tr>
                </thead>
                <tbody className="divide-y bg-white">
                  {filteredBookings.map((b) => {
                    const st = BOOKING_STATUS_LABEL[b.state] ?? {
                      label: b.state,
                      cls: "bg-slate-100 text-slate-600 border-slate-200",
                      dot: "bg-slate-400",
                    };
                    const normalizedPlate = (b.plate || "")
                      .trim()
                      .replace(/\s*(กรุงเทพมหานคร|กรุงเทพฯ|กรุงเทพ)\s*$/, " $1")
                      .trim();
                    const plateParts = normalizedPlate.split(/\s+/).filter(Boolean);
                    const hasTrailingProv =
                      plateParts.length > 1 && /กรุงเทพ/.test(plateParts[plateParts.length - 1]);
                    const plateNum = hasTrailingProv
                      ? plateParts.slice(0, -1).join(" ")
                      : normalizedPlate;
                    const plateProv =
                      b.vehicleProvince?.trim() ||
                      (hasTrailingProv ? plateParts[plateParts.length - 1] : "กรุงเทพฯ");

                    const [rawPickup = "", rawReturn = ""] = (b.period || "")
                      .split("·")
                      .map((s) => s.trim());
                    const pickupClean = rawPickup.replace(/^รับ\s*/, "").trim();
                    const returnClean = rawReturn.replace(/^คืน\s*/, "").trim();
                    const pickupTokens = pickupClean.split(/\s+/);
                    const returnTokens = returnClean.split(/\s+/);
                    const pickupTime = pickupTokens.length > 1 ? pickupTokens[pickupTokens.length - 1] : "";
                    const pickupDate = pickupTokens.length > 1 ? pickupTokens.slice(0, -1).join(" ") : pickupClean || "—";
                    const returnTime = returnTokens.length > 1 ? returnTokens[returnTokens.length - 1] : "";
                    const returnDate = returnTokens.length > 1 ? returnTokens.slice(0, -1).join(" ") : returnClean || "—";

                    return (
                      <tr key={b.id} className="transition hover:bg-slate-50/70">
                        <td className="py-4 pr-3 pl-6">
                          <div className="min-w-0">
                            <div className="whitespace-nowrap font-bold text-foreground">{b.vehicle}</div>
                            <div className="text-xs text-muted-foreground">{b.bookingNumber}</div>
                          </div>
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap">
                          <div className="font-semibold text-foreground">{plateNum}</div>
                          <div className="text-xs text-muted-foreground">{plateProv}</div>
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap">
                          <div className="font-semibold text-foreground">{pickupDate}</div>
                          <div className="text-xs text-muted-foreground">{pickupTime || "—"}</div>
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap">
                          <div className="font-semibold text-foreground">{returnDate}</div>
                          <div className="text-xs text-muted-foreground">{returnTime || "—"}</div>
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap">
                          <span
                            className={`inline-flex flex-col items-center justify-center rounded-xl border px-3 py-1 text-center text-xs leading-tight font-semibold ${st.cls}`}
                          >
                            {(() => {
                              const labelText =
                                b.state === "notApproved" && b.notApprovedReason === "expired"
                                  ? "ไม่อนุมัติ/หมดเวลา"
                                  : st.label;
                              const match = labelText.match(/^(.+?)\s*(\(.+\))$/);
                              if (!match) return <span>{labelText}</span>;
                              return (
                                <>
                                  <span>{match[1]}</span>
                                  <span className="text-[11px] font-medium opacity-90">{match[2]}</span>
                                </>
                              );
                            })()}
                          </span>
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap">
                          {b.state === "returned" ? (
                            <button
                              type="button"
                              onClick={() => toggleParkedSide(b.id)}
                              title="คลิกเพื่อสลับสถานะการจอด"
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition hover:brightness-95 ${(b.parkedCorrectSide ?? true)
                                ? "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]"
                                : "border-rose-200/90 bg-gradient-to-t from-rose-100/90 via-rose-50 to-white text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(190,18,60,0.06)]"
                                }`}
                            >

                              {(b.parkedCorrectSide ?? true) ? "จอดถูกฝั่ง" : "จอดไม่ถูกฝั่ง"}
                            </button>
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-4 whitespace-nowrap">
                          {b.state === "pendingApproval" ? (
                            <FlipCountdown createdAt={b.createdAt} nowMs={nowMs} />
                          ) : (
                            <span className="text-sm text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-4">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar
                              name={b.requesterName || "ผู้ใช้งาน"}
                              pictureUrl={
                                b.requesterAvatar ||
                                (meEmail && b.requesterEmail?.toLowerCase() === meEmail
                                  ? mePictureUrl
                                  : null)
                              }
                              className="size-8 border border-slate-200 bg-slate-100 text-xs font-bold text-slate-600"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-foreground">
                                {b.requesterName || "ผู้ใช้งาน"}
                              </div>
                              <div className="max-w-[180px] truncate text-xs text-muted-foreground">
                                {b.destination || "—"}
                                {b.province ? ` (${b.province})` : ""}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 pr-6 pl-3 text-right whitespace-nowrap">
                          <Link
                            href={`/car-booking/detail?id=${encodeURIComponent(b.id)}`}
                            className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-primary shadow-2xs transition hover:border-primary/40 hover:bg-primary/5"
                          >
                            <span>ดูรายละเอียด</span>
                            <ChevronRight className="size-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* 3D Parking Map Popup */}
      {mapBooking && (() => {
        const pickupIsRiverside = (mapBooking.parkingSpot || "").toLowerCase().includes("riverside");
        const returnIsRiverside = mapBooking.returnSpot
          ? mapBooking.returnSpot.toLowerCase().includes("riverside")
          : pickupIsRiverside;
        const isDifferentSide =
          mapBooking.state === "returned" &&
          (mapBooking.parkedCorrectSide === false || pickupIsRiverside !== returnIsRiverside);
        return (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4">
            <div className="relative flex h-[calc(100dvh-2rem)] max-h-[820px] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl lg:h-[calc(100dvh-3rem)] lg:max-w-6xl">
              <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-foreground">
                    จุดรับรถ - จุดคืนรถ
                    <span className="block text-sm font-semibold text-foreground/90">{mapBooking.vehicle}</span>
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    ปลายทาง: {mapBooking.destination || "—"}
                    {mapBooking.province ? ` (${mapBooking.province})` : ""} · ทะเบียน {mapBooking.plate}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="ปิดแผนที่"
                  onClick={() => setMapBooking(null)}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full border bg-slate-50 text-slate-600 hover:bg-slate-100"
                >
                  <X className="size-4" />
                </button>
              </div>

              {isDifferentSide && (
                <div
                  role="alert"
                  className="mx-4 mt-3 flex items-start gap-3 rounded-xl border border-rose-300/90 bg-gradient-to-r from-rose-50 via-rose-50/90 to-amber-50/70 p-3 text-sm shadow-2xs"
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
                      รับรถฝั่ง{pickupIsRiverside ? " Riverside" : "อาคารสำนักงานใหญ่"} แต่คืนรถฝั่ง
                      {returnIsRiverside ? " Riverside" : "อาคารสำนักงานใหญ่"} กรุณาตรวจสอบและแจ้งผู้ใช้งาน
                    </p>
                  </div>
                </div>
              )}

              <div className="relative min-h-0 flex-1 overflow-hidden">
                <ParkingMap3D
                  initialSpotId={(() => {
                    const loc =
                      (mapBooking as { pickupLocation?: string; parkingSpot?: string; pickupPoint?: string }).pickupLocation ||
                      (mapBooking as { pickupLocation?: string; parkingSpot?: string; pickupPoint?: string }).parkingSpot ||
                      (mapBooking as { pickupLocation?: string; parkingSpot?: string; pickupPoint?: string }).pickupPoint;
                    if (loc) return resolveParkingSpotId(loc);
                    return pickupIsRiverside
                      ? "rv-cctc"
                      : mapBooking.vehicle.toLowerCase().includes("yaris")
                        ? "nurse"
                        : mapBooking.vehicle.toLowerCase().includes("vios")
                          ? "bldg2"
                          : "bldg1";
                  })()}
                  navigating={false}
                  originLabel="จุดรับรถ"
                  carLabel="จุดคืนรถ"
                  showCarPin={mapBooking.state === "returned"}
                />
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
