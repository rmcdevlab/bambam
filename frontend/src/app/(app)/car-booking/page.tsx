"use client";

import Link from "next/link";
import { appPath } from "@/lib/app-path";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ArrowUpDown, CarFront, ChevronRight, Clock, Inbox, Phone, Plus, Search, SlidersHorizontal, MapPin, Calendar, UserRound } from "lucide-react";
import { X, ZoomIn, ZoomOut, Navigation, RotateCcw } from "lucide-react";
import { useMe } from "@/components/shared/me-provider";
import { AdminCarBookingView } from "./_components/admin-car-booking-view";
import { ParkingMap3D, resolveParkingSpotId } from "./_components/parking-map-3d";
import { sweepExpiredBookings } from "./_components/booking-availability";


type BookingRecord = {
  id: string;
  bookingNumber: string;
  vehicle: string;
  plate: string;
  vehicleProvince?: string;
  period: string;
  state: string;
  requesterName?: string;
  requesterEmail?: string;
  requesterRole?: string;
  phone?: string;
  province?: string;
  destination?: string;
  costCenter?: string;
  extra?: string;
  approver?: string;
};

const STORAGE_KEY = "bambam.carBooking.bookings";

const STATUS_META: Record<string, { label: string; group: string; badgeClass: string }> = {
  pendingApproval: { label: "รออนุมัติ", group: "pending", badgeClass: "border border-amber-200/90 bg-gradient-to-t from-amber-100/90 via-amber-50 to-white text-amber-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(202,138,4,0.06)]" },
  waitingPickup: { label: "รอรับรถ", group: "pending", badgeClass: "border border-amber-200/90 bg-gradient-to-t from-amber-100/90 via-amber-50 to-white text-amber-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(202,138,4,0.06)]" },
  approved: { label: "ยืนยันแล้ว", group: "confirmed", badgeClass: "border border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]" },
  inUse: { label: "กำลังใช้งาน", group: "inUse", badgeClass: "border border-blue-200/90 bg-gradient-to-t from-blue-100/90 via-blue-50 to-white text-blue-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(37,99,235,0.06)]" },
  returned: { label: "คืนรถแล้ว", group: "confirmed", badgeClass: "border border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]" },
  notApproved: { label: "ไม่อนุมัติ/ผู้อนุมัติไม่อนุมัติ", group: "notApproved", badgeClass: "border border-rose-200/90 bg-gradient-to-t from-rose-100/90 via-rose-50 to-white text-rose-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(190,18,60,0.06)]" },
  cancelled: { label: "ยกเลิกแล้ว", group: "cancelled", badgeClass: "border border-slate-200/90 bg-gradient-to-t from-slate-200/80 via-slate-100/70 to-white text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.06)]" },
};

const REF_LAT = 13.818927548323824;
const REF_LNG = 100.51527012740577;
const REF_X = 45;
const REF_Y = 32;

const gpsToMapPercent = (lat: number, lng: number) => ({
  x: Math.min(92, Math.max(8, REF_X + (lng - REF_LNG) * 24242)),
  y: Math.min(92, Math.max(8, REF_Y - (lat - REF_LAT) * 65134)),
});

type LatLng = [number, number];
type ParkingSegment = [LatLng, LatLng];

type ParkingZone = {
  id: string;
  label: string;
  short: string;
  color: string;
  x: number;
  y: number;
  lat: number | null;
  lng: number | null;
  segments: ParkingSegment[];
};

const PARKING_ZONES: ParkingZone[] = [
  {
    id: "bldg2",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนอาคาร 2",
    short: "ที่จอดอาคาร 2",
    color: "#10b981",
    x: 32,
    y: 50,
    lat: 13.818582354829775,
    lng: 100.51482171979137,
    segments: [
      [[13.818582354829775, 100.51482171979137], [13.818674895002685, 100.51453115301423]],
      [[13.818707556231415, 100.51438727107313], [13.8188744913289, 100.51446762072855]],
      [[13.818750197273115, 100.51450032116972], [13.818896265463245, 100.51456105056043]],
      [[13.818915317829118, 100.51461150266964], [13.818853624448261, 100.51481611400145]],
    ],
  },
  {
    id: "canteen",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนหน้าโรงอาหาร",
    short: "ที่จอดหน้าโรงอาหาร",
    color: "#10b981",
    x: 34,
    y: 32,
    lat: 13.818997315817473,
    lng: 100.51486641521224,
    segments: [],
  },
  {
    id: "bldg1",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนหน้าอาคาร 1",
    short: "ที่จอดหน้าอาคาร 1",
    color: "#10b981",
    x: 46,
    y: 46,
    lat: 13.818668144297625,
    lng: 100.51509894121826,
    segments: [
      [[13.818668144297625, 100.51509894121826], [13.818623125088779, 100.51535326472724]],
    ],
  },
  {
    id: "nurse",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนห้องพยาบาล",
    short: "ที่จอดโซนห้องพยาบาล",
    color: "#10b981",
    x: 38,
    y: 50,
    lat: null,
    lng: null,
    segments: [],
  },
  {
    id: "extra",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนเพิ่มเติม",
    short: "ที่จอดโซนเพิ่มเติม",
    color: "#10b981",
    x: 50,
    y: 28,
    lat: 13.819361563973791,
    lng: 100.51560609926776,
    segments: [
      [[13.819361563973791, 100.51560609926776], [13.81931529402833, 100.51578081305335]],
    ],
  },
  {
    id: "slot5",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 5",
    short: "ที่จอดโซนช่อง 5",
    color: "#10b981",
    x: 58,
    y: 32,
    lat: 13.819149023055777,
    lng: 100.51564096206702,
    segments: [
      [[13.819149023055777, 100.51564096206702], [13.81912543443575, 100.51590163129794]],
      [[13.819201643814914, 100.51566245092835], [13.819183498726897, 100.51586706226016]],
    ],
  },
  {
    id: "slot4",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 4",
    short: "ที่จอดโซนช่อง 4",
    color: "#10b981",
    x: 60,
    y: 40,
    lat: 13.819006584042159,
    lng: 100.51559891864281,
    segments: [
      [[13.819006584042159, 100.51559891864281], [13.818981180897277, 100.51587079945355]],
      [[13.819069184637879, 100.51561199881924], [13.819043781499817, 100.51589041971825]],
    ],
  },
  {
    id: "slot3",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 3",
    short: "ที่จอดโซนช่อง 3",
    color: "#10b981",
    x: 62,
    y: 48,
    lat: 13.8188714029893,
    lng: 100.51558023267643,
    segments: [
      [[13.8188714029893, 100.51558023267643], [13.818848721596911, 100.51585585068045]],
      [[13.818933096365447, 100.51558116697475], [13.818911322234552, 100.51587173375188]],
    ],
  },
  {
    id: "slot2",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 2",
    short: "ที่จอดโซนช่อง 2",
    color: "#10b981",
    x: 62,
    y: 56,
    lat: 13.818747108927203,
    lng: 100.51551670039106,
    segments: [
      [[13.818747108927203, 100.51551670039106], [13.81870900416639, 100.51584277050432]],
      [[13.818805173312649, 100.5155335177608], [13.81877432660969, 100.5158577192774]],
    ],
  },
  {
    id: "slot1",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนช่อง 1",
    short: "ที่จอดโซนช่อง 1",
    color: "#10b981",
    x: 64,
    y: 62,
    lat: 13.818616464006713,
    lng: 100.51549801442472,
    segments: [
      [[13.818616464006713, 100.51549801442472], [13.81857563745413, 100.5158409019077]],
      [[13.818674528424724, 100.51550455451294], [13.81864095993482, 100.5158409019077]],
    ],
  },
  {
    id: "bldg3",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนอาคาร 3",
    short: "ที่จอดโซนอาคาร 3",
    color: "#10b981",
    x: 52,
    y: 66,
    lat: 13.818524831068249,
    lng: 100.51557462688625,
    segments: [
      [[13.818524831068249, 100.51557462688625], [13.818483097242444, 100.51595301770536]],
    ],
  },
  {
    id: "bldg4",
    label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนอาคาร 4",
    short: "ที่จอดโซนอาคาร 4",
    color: "#10b981",
    x: 68,
    y: 48,
    lat: 13.818898213837112,
    lng: 100.5159707067885,
    segments: [
      [[13.818898213837112, 100.5159707067885], [13.818627851527154, 100.51593987494397]],
      [[13.818815653567691, 100.51604825354896], [13.818628758783747, 100.51602489609097]],
    ],
  },
];

const distanceToSegmentMeters = (lat: number, lng: number, [[aLat, aLng], [bLat, bLng]]: ParkingSegment) => {
  const cosLat = Math.cos((REF_LAT * Math.PI) / 180);
  const toMeters = (pLat: number, pLng: number) => ({
    x: (pLng - REF_LNG) * 111320 * cosLat,
    y: (pLat - REF_LAT) * 110540,
  });
  const p = toMeters(lat, lng);
  const a = toMeters(aLat, aLng);
  const b = toMeters(bLat, bLng);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

const findNearestParkingZone = (lat: number, lng: number): ParkingZone | null => {
  let best: ParkingZone | null = null;
  let bestDist = Infinity;
  for (const z of PARKING_ZONES) {
    const dist = z.segments.length > 0
      ? Math.min(...z.segments.map((seg) => distanceToSegmentMeters(lat, lng, seg)))
      : z.lat !== null && z.lng !== null
        ? distanceToSegmentMeters(lat, lng, [[z.lat, z.lng], [z.lat, z.lng]])
        : Infinity;
    if (dist < bestDist) {
      bestDist = dist;
      best = z;
    }
  }
  return best;
};

const getParkingZone = (r: BookingRecord) => {
  const loc =
    (r as { pickupLocation?: string; parkingSpot?: string; pickupPoint?: string }).pickupLocation ||
    (r as { pickupLocation?: string; parkingSpot?: string; pickupPoint?: string }).parkingSpot ||
    (r as { pickupLocation?: string; parkingSpot?: string; pickupPoint?: string }).pickupPoint;
  if (loc) {
    const id = resolveParkingSpotId(loc);
    const matched = PARKING_ZONES.find((z) => z.id === id);
    if (matched) return matched;
  }
  const idx = Math.abs(r.id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0)) % PARKING_ZONES.length;
  return PARKING_ZONES[idx];
};

const getVehicleImage = (vehicle: string) => {
  const v = vehicle.toLowerCase();
  if (v.includes("camry")) return "/brand/camry.png";
  if (v.includes("vios")) return "/brand/Gemini_Generated_Image_qv5wu8qv5wu8qv5w.png";
  if (v.includes("yaris")) return "/brand/Toyota%20Yaris%201.2%20.png";
  return "/brand/Toyota%20Corolla%20Altis%201.6%20G.webp";
};

const getStatusLabel = (r: BookingRecord, fallback: string) =>
  r.state === "notApproved" && (r as BookingRecord & { notApprovedReason?: string }).notApprovedReason === "expired"
    ? "ไม่อนุมัติ/หมดเวลา"
    : fallback;

const THAI_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

const formatDatePart = (raw?: string) => {
  if (!raw) return "—";
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const mIdx = Number(iso[2]) - 1;
    return `${iso[3]} ${THAI_MONTHS_SHORT[mIdx] || iso[2]} ${Number(iso[1]) + 543}`;
  }
  const dmy = raw.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmy) {
    const mIdx = Number(dmy[2]) - 1;
    return `${dmy[1]} ${THAI_MONTHS_SHORT[mIdx] || dmy[2]} ${dmy[3]}`;
  }
  return raw.replace(/(\d{2})[-/](\d{2})[-/](\d{4})/g, (_, d, m, y) => {
    const mIdx = Number(m) - 1;
    return `${d} ${THAI_MONTHS_SHORT[mIdx] || m} ${y}`;
  });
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

const SAMPLE_WAITING_PICKUP: BookingRecord = {
  id: "booking-002",
  bookingNumber: "CB-2569-000102",
  vehicle: "TOYOTA Altis 1.6G 2WD A/T",
  plate: "4ขย-5932",
  vehicleProvince: "กรุงเทพฯ",
  period: "รับ 09-12-2569 08:00 · คืน 10-12-2569 17:00",
  state: "waitingPickup",
  destination: "นิคมอุตสาหกรรมอมตะซิตี้",
  province: "ชลบุรี",
  approver: "somchai.k@scg.com",
};

const HISTORY_RECORDS: BookingRecord[] = [
  {
    id: "booking-004",
    bookingNumber: "CB-2569-000044",
    vehicle: "TOYOTA CAMRY 2.5 Sport 2WD A/T",
    plate: "3ขข-5504",
    vehicleProvince: "กรุงเทพฯ",
    period: "20-11-2569, 08:00 – 21-11-2569, 17:00",
    state: "returned",
  },
  {
    id: "booking-005",
    bookingNumber: "CB-2569-000045",
    vehicle: "TOYOTA Yaris",
    plate: "4ขฮ-580",
    vehicleProvince: "กรุงเทพฯ",
    period: "10-11-2569, 08:00 – 11-11-2569, 17:00",
    state: "cancelled",
  },
];

export default function CarBookingPage() {
  const meState = useMe();
  const meEmail = meState.status === "ready" ? (meState.me.email || "").toLowerCase() : "";
  const isAdmin =
    meState.status === "ready" &&
    (meState.me.role.toLowerCase().includes("admin") ||
      (meState.me.roleName || "").includes("ผู้ดูแล") ||
      (meState.me.roleName || "").includes("แอดมิน"));
  const [records, setRecords] = useState<BookingRecord[]>([]);
  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<"newest" | "oldest">("newest");
  const [filterGroup, setFilterGroup] = useState("all");
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historySortMode, setHistorySortMode] = useState<"newest" | "oldest">("newest");
  const [historyFilterGroup, setHistoryFilterGroup] = useState("all");
  const [historySortOpen, setHistorySortOpen] = useState(false);
  const [historyFilterOpen, setHistoryFilterOpen] = useState(false);
  const [updatedTime, setUpdatedTime] = useState("11:12");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [heroImgSrc, setHeroImgSrc] = useState("/brand/ezgif.com-video-to-webp-converter (1).webp");
  const [mapBooking, setMapBooking] = useState<BookingRecord | null>(null);
  const [mapZoom, setMapZoom] = useState(1);
  const [mapOffset, setMapOffset] = useState({ x: 0, y: 0 });
  const [mapDragging, setMapDragging] = useState(false);
  const [mapDragStart, setMapDragStart] = useState({ x: 0, y: 0 });

  const [navigating, setNavigating] = useState(false);
  const [gpsProgress, setGpsProgress] = useState(0);
  const [userMapPos, setUserMapPos] = useState<{ x: number; y: number }>({ x: REF_X, y: REF_Y });

  useEffect(() => {
    if (!mapBooking || typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsProgress(0);
      setUserMapPos({ x: REF_X, y: REF_Y });
      return;
    }
    let startLat: number | null = null;
    let startLng: number | null = null;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const distFromSite = Math.hypot((latitude - REF_LAT) * 111000, (longitude - REF_LNG) * 111000);
        if (distFromSite <= 300) {
          setUserMapPos(gpsToMapPercent(latitude, longitude));
        }
        if (!navigating) return;
        if (startLat === null || startLng === null) {
          startLat = latitude;
          startLng = longitude;
          return;
        }
        const dLat = (latitude - startLat) * 111000;
        const dLng = (longitude - startLng) * 111000 * Math.cos((latitude * Math.PI) / 180);
        const distMeters = Math.hypot(dLat, dLng);
        setGpsProgress(Math.min(1, distMeters / 50));
      },
      () => { },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [mapBooking, navigating]);

  const openParkingMap = (r: BookingRecord) => {
    const open = () => {
      const zone = getParkingZone(r);
      const midX = (45 + zone.x) / 2;
      const midY = (32 + zone.y) / 2;
      setMapBooking(r);
      setMapZoom(1.5);
      setMapOffset({
        x: ((50 - midX) / 100) * 420,
        y: ((50 - midY) / 100) * 260,
      });
      setNavigating(false);
    };
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        () => open(),
        () => open(),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 }
      );
    } else {
      open();
    }
  };

  const handlePickupFromMap = (r: BookingRecord) => {
    const pickupAt = new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
    setRecords((prev) =>
      prev.map((item) =>
        item.id === r.id
          ? { ...item, state: "inUse" as BookingRecord["state"], pickupAt, pickupRecipient: item.requesterName || "กมล" }
          : item
      ),
    );
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY) || "[]";
      const all: BookingRecord[] = JSON.parse(raw);
      const nextAll = all.map((item) =>
        item.id === r.id
          ? { ...item, state: "inUse" as BookingRecord["state"], pickupAt, pickupRecipient: item.requesterName || "กมล" }
          : item
      );
      const json = JSON.stringify(nextAll);
      localStorage.setItem(STORAGE_KEY, json);
      sessionStorage.setItem(STORAGE_KEY, json);
    } catch { }
    setMapBooking(null);
  };

  useEffect(() => {
    setHeroImgSrc(`/brand/bam-leopard-driving.webp?v=${Date.now()}`);
    const preload2 = new Image();
    preload2.src = "/brand/video_1_40frames_transparent-v2-ezgif.com-gif-to-webp-converter.webp";
    const endTimer = setTimeout(() => {
      setHeroImgSrc("/brand/video_1_40frames_transparent-v2-ezgif.com-gif-to-webp-converter.webp");
    }, 5250);
    return () => clearTimeout(endTimer);
  }, []);

  useEffect(() => {
    const load = () => {
      try {
        const parsed = (sweepExpiredBookings(Date.now()) as unknown as BookingRecord[]).filter((b) => {
          const v = (b.vehicle || "").toLowerCase();
          return !v.includes("hilux") && !v.includes("revo");
        });
        const ownOnly = parsed.filter((x) => {
          if (x.id === SAMPLE_WAITING_PICKUP.id) return true;
          const role = (x.requesterRole || "").toLowerCase();
          if (role === "admin" || role === "super_admin") return false;
          if (meEmail && x.requesterEmail && x.requesterEmail.toLowerCase() !== meEmail) {
            return false;
          }
          return true;
        });
        const hasSample = ownOnly.some((x) => x.id === SAMPLE_WAITING_PICKUP.id);
        setRecords(hasSample ? ownOnly : [...ownOnly, SAMPLE_WAITING_PICKUP]);
      } catch {
        setRecords([SAMPLE_WAITING_PICKUP]);
      }
      const now = new Date();
      setUpdatedTime(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
    };
    load();
    window.addEventListener("pageshow", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("pageshow", load);
      window.removeEventListener("storage", load);
    };
  }, [meEmail]);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      setNowMs(now);
      const swept = sweepExpiredBookings(now) as unknown as BookingRecord[];
      setRecords((prev) => {
        const hadExpiring = prev.some((r) => {
          const createdAt = (r as BookingRecord & { createdAt?: number }).createdAt;
          return r.state === "pendingApproval" && createdAt && createdAt + 2 * 60 * 60 * 1000 <= now;
        });
        if (!hadExpiring) return prev;
        const ownOnly = swept.filter((x) => {
          if (x.id === SAMPLE_WAITING_PICKUP.id) return true;
          const role = (x.requesterRole || "").toLowerCase();
          if (role === "admin" || role === "super_admin") return false;
          if (meEmail && x.requesterEmail && x.requesterEmail.toLowerCase() !== meEmail) {
            return false;
          }
          return true;
        });
        const hasSample = ownOnly.some((x) => x.id === SAMPLE_WAITING_PICKUP.id);
        return hasSample ? ownOnly : [...ownOnly, SAMPLE_WAITING_PICKUP];
      });
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [meEmail]);

  const visibleRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = records.filter((r) => {
      const meta = STATUS_META[r.state] || STATUS_META.pendingApproval;
      const groupOk = filterGroup === "all" || meta.group === filterGroup;
      const textOk = !q || JSON.stringify(r).toLowerCase().includes(q);
      return groupOk && textOk;
    });
    return [...list].sort((a, b) => (sortMode === "oldest" ? a.id.localeCompare(b.id) : b.id.localeCompare(a.id)));
  }, [records, query, sortMode, filterGroup]);

  const visibleHistoryRecords = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    const filtered = HISTORY_RECORDS.filter((r) => {
      const meta = STATUS_META[r.state] || STATUS_META.returned;
      const groupOk = historyFilterGroup === "all" || meta.group === historyFilterGroup;
      const qOk =
        !q ||
        `${r.bookingNumber} ${r.vehicle} ${r.plate} ${r.destination || ""} ${r.province || ""}`.toLowerCase().includes(q);
      return groupOk && qOk;
    });
    return historySortMode === "oldest" ? [...filtered].reverse() : filtered;
  }, [historyQuery, historySortMode, historyFilterGroup]);

  if (isAdmin) {
    return <AdminCarBookingView />;
  }

  return (
    /*    <div className="mx-auto w-full px-4 py-3 pb-24 lg:w-full lg:max-w-full lg:px-8 lg:py-4 lg:pb-10" >*/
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
      {/* Hero Banner */}
      <section className="mb-6 overflow-hidden rounded-[22px] bg-[#2741FA] px-5 py-6 text-white shadow-sm lg:px-9 lg:py-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4 lg:gap-6">
            <div className="hero-rise flex shrink-0 flex-col items-start lg:items-center" style={{ animationDelay: "0ms" }}>
              <div className="hero-bubble-pop relative mb-2.5 rounded-2xl bg-white px-3.5 py-2 text-left text-[13px] font-medium leading-snug text-[#1833cd] shadow-md lg:text-center">
                มาจองรถกับ BAM ไหม? <span className="font-semibold"><br></br>ไปไหนดี</span>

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
                <span>BAM พร้อมดูแลการจองรถของคุณ</span>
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
                จองรถ <br className="lg:hidden" />
                แล้วติดตามความคืบหน้าได้ที่นี่
              </p>
            </div>
          </div>

          <div className="hero-rise rounded-[20px] border border-white/25 bg-white/10 p-3.5 text-center lg:flex lg:min-h-40 lg:w-80 lg:shrink-0 lg:mr-10 lg:flex-col lg:items-center lg:justify-center lg:p-4" style={{ animationDelay: "280ms" }}>
            <Link
              href="/car-booking/search"
              className="hero-rise rh-report relative z-20 flex h-15.5 w-full cursor-pointer items-center justify-between gap-4 overflow-hidden rounded-2xl bg-white px-5 text-[18px] font-semibold text-[#2741FA] shadow-md transition hover:bg-indigo-50 lg:mx-0 lg:mt-0 lg:w-full"
              style={{ animationDelay: "340ms" }}
            >

              <Plus className="size-4.5" />
              <span>จองรถ</span>
              <ArrowRight className="size-4.5" />
            </Link>
            <p className="hero-rise mt-4 text-[12.5px] text-white/85" style={{ animationDelay: "400ms" }}>เลือกวันว่างและส่งคำขอได้ทันที</p>
          </div>
        </div>
      </section>

      {/* รายการจองของฉัน */}
      <section className="rounded-2xl border bg-card p-4 shadow-xs lg:p-6">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold">รายการจองของฉัน</h2>
            <span className="inline-grid h-6 min-w-6 place-items-center rounded-full bg-secondary px-2 text-[13px] font-bold text-primary">
              {visibleRecords.length}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            <span>อัปเดตล่าสุด {updatedTime}</span>
          </span>
        </div>

        <div className="relative mb-4">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหารหัสจอง, ปลายทาง, จังหวัด, รุ่นรถ"
                className="h-11 w-full rounded-lg border bg-[#f1f3f6] pr-3.5 pl-10 text-sm outline-none focus:border-primary"
              />
            </div>
            <button
              type="button"
              aria-label="เรียงลำดับ"
              onClick={() => { setSortOpen((v) => !v); setFilterOpen(false); setHistorySortOpen(false); setHistoryFilterOpen(false); }}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-md border bg-[#f1f3f6] hover:bg-muted"
            >
              <ArrowUpDown className="size-4.5" />
            </button>
            <button
              type="button"
              onClick={() => { setFilterOpen((v) => !v); setSortOpen(false); setHistorySortOpen(false); setHistoryFilterOpen(false); }}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border bg-[#f1f3f6] px-3.5 text-sm font-medium whitespace-nowrap hover:bg-muted"
            >
              <SlidersHorizontal className="size-4" />
              <span>ตัวกรอง</span>
            </button>
          </div>

          {sortOpen && (
            <div className="absolute top-full right-0 z-50 mt-1.5 w-52 rounded-2xl border bg-card py-2 shadow-lg lg:right-24">
              <div className="px-4 py-1.5 text-xs font-semibold text-muted-foreground">เรียงลำดับ</div>
              {[
                { key: "newest" as const, label: "จองใหม่สุดก่อน" },
                { key: "oldest" as const, label: "จองเก่าสุดก่อน" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => { setSortMode(item.key); setSortOpen(false); }}
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>{item.label}</span>
                  <span>{sortMode === item.key ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          )}

          {filterOpen && (
            <div className="absolute top-full right-0 z-50 mt-1.5 w-56 rounded-2xl border bg-card py-2 shadow-lg">
              <div className="px-4 py-1.5 text-xs font-semibold text-muted-foreground">สถานะ</div>
              {[
                { key: "all", label: "ทั้งหมด" },
                { key: "pending", label: "รออนุมัติ/รอรับรถ" },
                { key: "inUse", label: "กำลังใช้งาน" },
                { key: "confirmed", label: "ยืนยันแล้ว/คืนรถแล้ว" },
                { key: "notApproved", label: "ไม่อนุมัติ" },
                { key: "cancelled", label: "ยกเลิกแล้ว" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => { setFilterGroup(item.key); setFilterOpen(false); }}
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>{item.label}</span>
                  <span>{filterGroup === item.key ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {visibleRecords.length === 0 ? (
          <div className="rounded-2xl border border-dashed px-4 py-9 text-center text-muted-foreground">
            <div className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-full bg-muted">
              <Inbox className="size-5" />
            </div>
            <div className="text-base font-bold text-foreground">ไม่มีข้อมูล</div>
            <div className="mt-0.5 text-sm">ยังไม่มีรายการจองรถของคุณ</div>
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="grid gap-3 lg:hidden">
              {visibleRecords.map((r) => {
                const meta = STATUS_META[r.state] || STATUS_META.pendingApproval;
                const [pickupPart, returnPart] = (r.period || "").split(" · ");
                return (
                  <article
                    key={r.id}
                    className="overflow-hidden rounded-2xl border border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)]"
                  >
                    <div className="relative bg-gradient-to-b from-slate-50 to-slate-100/80 px-3.5 pt-3 pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          {r.state === "pendingApproval" && (
                            <FlipCountdown createdAt={(r as BookingRecord & { createdAt?: number }).createdAt} nowMs={nowMs} />
                          )}
                        </div>
                        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${meta.badgeClass}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {getStatusLabel(r, meta.label)}
                        </span>
                      </div>
                      <div className="relative -mt-1 flex h-[104px] items-center justify-between gap-2">
                        <div className="license-plate z-30 shrink-0">
                          {(() => {
                            const hasProv = Boolean(r.vehicleProvince?.trim());
                            const normalized = r.plate.trim().replace(/\s*(กรุงเทพมหานคร|กรุงเทพฯ|กรุงเทพ)\s*$/, " $1").trim();
                            const parts = normalized.split(/\s+/).filter(Boolean);
                            const num = hasProv ? r.plate : parts.length > 1 ? parts.slice(0, -1).join(" ") : normalized;
                            const prov = hasProv ? r.vehicleProvince : parts.length > 1 ? parts[parts.length - 1] : "กรุงเทพฯ";
                            return (
                              <>
                                <span className="plate-number">{num}</span>
                                <span className="plate-province">{prov}</span>
                              </>
                            );
                          })()}
                        </div>
                        <img
                          src={appPath(getVehicleImage(r.vehicle))}
                          alt={r.vehicle}
                          className={`relative z-20 max-w-[70%] flex-1 object-contain object-right drop-shadow-md ${/altis|jazz/i.test(r.vehicle)
                            ? "h-30 mt-5"
                            : /yaris/i.test(r.vehicle)
                              ? "h-30 -mt-1"
                              : "h-26 -mt-1"
                            }`}
                        />
                      </div>
                    </div>

                    <div className="p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="whitespace-nowrap text-[14px] font-bold leading-snug">{r.vehicle}</h3>
                          <button
                            type="button"
                            onClick={() => openParkingMap(r)}
                            className="group relative mt-1.5 inline-flex items-center gap-1 overflow-hidden rounded-lg border border-slate-300/85 bg-gradient-to-t from-[#cfd7e3] via-[#e9eef5] to-white px-1.5 py-.5 text-[10px] font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.08)] transition-all hover:border-slate-400 hover:brightness-[1.03] active:translate-y-[1px]"
                          >
                            {/* เริ่มซ้าย (-translate-x) -> ชี้แล้วไปขวา (translate-x) -> ออกแล้วกลับซ้าย */}
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 -translate-x-[130%] skew-x-[-25deg] bg-gradient-to-r from-transparent via-white/75 to-transparent transition-transform duration-500 ease-in-out group-hover:translate-x-[130%]"
                            />

                            <span className="relative z-10 inline-flex items-center gap-1">
                              <MapPin className="size-3 shrink-0 text-slate-500" />
                              <span className="truncate">{getParkingZone(r).id.startsWith("rv-") ? "จอดฝั่ง Riverside" : "จอดฝั่งอาคารสำนักงานใหญ่"}</span>
                            </span>
                          </button>
                        </div>
                        <div className="grid shrink-0 grid-cols-[10px_auto] items-center gap-x-1.5 text-left text-[10px] text-slate-1000 mt-6 lg:mt-0">
                          {pickupPart && (
                            <>
                              <Calendar className="h-[10px] w-[10px] text-slate-1000" />
                              <p>{formatDatePart(pickupPart.replace(/^รับ\s*/, "รับรถ: "))}</p>
                            </>
                          )}
                          {pickupPart && returnPart && (
                            <>
                              <span className="flex justify-center py-0.5">
                                <span className="h-2 w-px -mt-1 -mb-1 bg-slate-400" />
                              </span>
                              <span />
                            </>
                          )}
                          {returnPart && (
                            <>
                              <Calendar className="h-[10px] w-[10px] text-slate-1000" />
                              <p>{formatDatePart(returnPart.replace(/^คืน\s*/, "คืนรถ: "))}</p>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="-mt-4 -mb-1 space-y-1 text-[11px] min-w-40">
                        <div className="flex items-center gap-1.5">
                          <UserRound className="size-3.5 shrink-0 text-[#5b6676]" />
                          <div className="whitespace-nowrap font-semibold text-foreground">
                            {(r as BookingRecord & { requesterName?: string }).requesterName || "กมล"}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Phone className="size-3.5 shrink-0 text-[#5b6676]" />
                          <div className="whitespace-nowrap font-semibold text-foreground">
                            {(r as BookingRecord & { phone?: string }).phone || "081-234-5678"}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
                        <div className="min-w-0 -mt-2">
                          <div className="text-[11px] text-muted-foreground">รหัสจอง</div>
                          <div className="text-xs font-bold text-foreground">{r.bookingNumber}</div>
                        </div>
                        <Link
                          href={`/car-booking/detail?id=${encodeURIComponent(r.id)}`}
                          className="group relative inline-flex h-9 shrink-0 items-center gap-1 overflow-hidden rounded-lg border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition-all hover:brightness-110 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)]"
                        >
                          {/* แสงสีเงินวิ่งซ้าย->ขวาตอนจ่อ และวิ่งกลับขวา->ซ้ายตอนเอาออก */}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 -translate-x-[130%] skew-x-[-25deg] bg-gradient-to-r from-transparent via-[#e2e8f0]/80 to-transparent transition-transform duration-500 ease-in-out group-hover:translate-x-[130%]"
                          />
                          <span className="relative z-10 inline-flex items-center gap-1">
                            ดูรายละเอียด
                            <ChevronRight className="size-4" />
                          </span>
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto lg:-mx-6 lg:block">
              <table className="w-full border-collapse text-left text-[14px]">
                <thead>
                  <tr className="border-y border-border bg-muted/60 text-[13px] font-semibold text-muted-foreground">
                    <th className="py-3 pr-3 pl-5 font-medium">รถที่จอง / เลขที่จอง</th>
                    <th className="py-3 px-3.5 font-medium">ทะเบียน</th>
                    <th className="py-3 px-3.5 font-medium">เวลารับรถ</th>
                    <th className="py-3 px-3.5 font-medium">เวลาคืนรถ</th>
                    <th className="py-3 px-3.5 font-medium">สถานะล่าสุด</th>
                    <th className="py-3 px-3.5 font-medium">ระยะเวลาอนุมัติ</th>
                    <th className="py-3 pr-10 pl-2.5 font-medium text-right">รายละเอียด</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visibleRecords.map((r) => {
                    const meta = STATUS_META[r.state] || STATUS_META.pendingApproval;
                    const [pickupPart, returnPart] = (r.period || "").split(" · ");
                    const pickupClean = pickupPart?.replace(/^รับ\s*/, "") || "";
                    const returnClean = returnPart?.replace(/^คืน\s*/, "") || "";
                    const [pDate, pTime] = pickupClean.split(/\s+(?=\d{2}:\d{2}$)/);
                    const [rDate, rTime] = returnClean.split(/\s+(?=\d{2}:\d{2}$)/);
                    return (
                      <tr key={r.id} className="hover:bg-muted/30">
                        <td className="py-3.5 pr-4 pl-6">
                          <div className="flex items-center gap-3">
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600">
                              <CarFront className="size-5" />
                            </span>
                            <div>
                              <div className="text-[15px] font-bold text-foreground">{r.vehicle}</div>
                              <div className="text-[13px] text-muted-foreground">{r.bookingNumber}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-medium text-foreground">{r.plate || "—"}</div>
                          {r.vehicleProvince && <div className="text-[13px] text-muted-foreground">{r.vehicleProvince}</div>}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-medium text-foreground">{formatDatePart(pDate)}</div>
                          {pTime && <div className="text-[13px] text-muted-foreground">{pTime}</div>}
                        </td>
                        <td className="py-3.5 px-2.5">
                          <div className="font-medium text-foreground">{formatDatePart(rDate)}</div>
                          {rTime && <div className="text-[13px] text-muted-foreground">{rTime}</div>}
                        </td>
                        <td className="py-3.5 px-2.5">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
                            {getStatusLabel(r, meta.label)}
                          </span>
                        </td>
                        <td className="py-3.5 px-2.5">
                          {r.state === "pendingApproval" ? (
                            <FlipCountdown createdAt={(r as BookingRecord & { createdAt?: number }).createdAt} nowMs={nowMs} />
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3.5 pr-6 pl-2.5 text-right">
                          <Link
                            href={`/car-booking/detail?id=${encodeURIComponent(r.id)}`}
                            className="inline-flex h-9 items-center gap-1 rounded-lg border px-3.5 text-[13px] font-semibold text-[#2741fa] hover:border-primary hover:bg-[#eff2ff] lg:-mr-4"
                          >
                            ดูรายละเอียด <ChevronRight className="size-3.5" />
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

      {/* ประวัติการจอง */}
      <section className="mt-4 rounded-2xl border bg-card p-4 shadow-xs lg:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">ประวัติการจอง</h2>
          <span className="text-[13px] text-muted-foreground">รายการที่ดำเนินการเสร็จสิ้นแล้ว</span>
        </div>

        <div className="relative mb-4">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="ค้นหารหัสจอง, ปลายทาง, จังหวัด, รุ่นรถ"
                className="h-11 w-full rounded-lg border bg-[#f1f3f6] pr-3.5 pl-10 text-sm outline-none focus:border-primary"
              />
            </div>
            <button
              type="button"
              aria-label="เรียงลำดับ"
              onClick={() => { setHistorySortOpen((v) => !v); setHistoryFilterOpen(false); setSortOpen(false); setFilterOpen(false); }}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-md border bg-[#f1f3f6] hover:bg-muted"
            >
              <ArrowUpDown className="size-4.5" />
            </button>
            <button
              type="button"
              onClick={() => { setHistoryFilterOpen((v) => !v); setHistorySortOpen(false); setSortOpen(false); setFilterOpen(false); }}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border bg-[#f1f3f6] px-3.5 text-sm font-medium whitespace-nowrap hover:bg-muted"
            >
              <SlidersHorizontal className="size-4" />
              <span>ตัวกรอง</span>
            </button>
          </div>

          {historySortOpen && (
            <div className="absolute top-full right-0 z-20 mt-1.5 w-52 rounded-2xl border bg-card py-2 shadow-lg lg:right-24">
              <div className="px-4 py-1.5 text-xs font-semibold text-muted-foreground">เรียงลำดับ</div>
              {[
                { key: "newest" as const, label: "จองใหม่สุดก่อน" },
                { key: "oldest" as const, label: "จองเก่าสุดก่อน" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => { setHistorySortMode(item.key); setHistorySortOpen(false); }}
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>{item.label}</span>
                  <span>{historySortMode === item.key ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          )}

          {historyFilterOpen && (
            <div className="absolute top-full right-0 z-20 mt-1.5 w-56 rounded-2xl border bg-card py-2 shadow-lg">
              <div className="px-4 py-1.5 text-xs font-semibold text-muted-foreground">สถานะ</div>
              {[
                { key: "all", label: "ทั้งหมด" },
                { key: "pending", label: "รออนุมัติ/รอรับรถ" },
                { key: "inUse", label: "กำลังใช้งาน" },
                { key: "confirmed", label: "ยืนยันแล้ว/คืนรถแล้ว" },
                { key: "notApproved", label: "ไม่อนุมัติ" },
                { key: "cancelled", label: "ยกเลิกแล้ว" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => { setHistoryFilterGroup(item.key); setHistoryFilterOpen(false); }}
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-muted"
                >
                  <span>{item.label}</span>
                  <span>{historyFilterGroup === item.key ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid gap-3 lg:hidden">
          {visibleHistoryRecords.map((r) => {
            const meta = STATUS_META[r.state] || STATUS_META.returned;
            const [pickupPart, returnPart] = (r.period || "").split(" – ");
            const [pDate, pTime] = (pickupPart || "").split(", ");
            const [rDate, rTime] = (returnPart || "").split(", ");
            return (
              <article
                key={r.id}
                className="overflow-hidden rounded-2xl border border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)]"
              >
                <div className="relative bg-gradient-to-b from-slate-50 to-slate-100/80 px-3.5 pt-3 pb-2">
                  <div className="flex items-center justify-end gap-2">
                    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${meta.badgeClass}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {getStatusLabel(r, meta.label)}
                    </span>
                  </div>
                  <div className="relative -mt-1 flex h-[104px] items-center justify-between gap-2">
                    <div className="license-plate z-10 shrink-0">
                      {(() => {
                        const hasProv = Boolean(r.vehicleProvince?.trim());
                        const normalized = r.plate.trim().replace(/\s*(กรุงเทพมหานคร|กรุงเทพฯ|กรุงเทพ)\s*$/, " $1").trim();
                        const parts = normalized.split(/\s+/).filter(Boolean);
                        const num = hasProv ? r.plate : parts.length > 1 ? parts.slice(0, -1).join(" ") : normalized;
                        const prov = hasProv ? r.vehicleProvince : parts.length > 1 ? parts[parts.length - 1] : "กรุงเทพฯ";
                        return (
                          <>
                            <span className="plate-number">{num}</span>
                            <span className="plate-province">{prov}</span>
                          </>
                        );
                      })()}
                    </div>
                    <img
                      src={appPath(getVehicleImage(r.vehicle))}
                      alt={r.vehicle}
                      className={`relative z-20 max-w-[70%] flex-1 object-contain object-right drop-shadow-md ${/altis|jazz/i.test(r.vehicle)
                        ? "h-30 mt-5"
                        : /yaris/i.test(r.vehicle)
                          ? "h-30 -mt-1"
                          : "h-26 -mt-1"
                        }`}
                    />
                  </div>
                </div>

                <div className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[14px] font-bold leading-snug whitespace-nowrap">{r.vehicle}</h3>
                      <button
                        type="button"
                        onClick={() => openParkingMap(r)}
                        className="group relative mt-1.5 inline-flex items-center gap-1 overflow-hidden rounded-lg border border-slate-300/85 bg-gradient-to-t from-[#cfd7e3] via-[#e9eef5] to-white px-1.5 py-.5 text-[10px] font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.08)] transition-all hover:border-slate-400 hover:brightness-[1.03] active:translate-y-[1px]"
                      >
                        {/* เริ่มซ้าย (-translate-x) -> ชี้แล้วไปขวา (translate-x) -> ออกแล้วกลับซ้าย */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 -translate-x-[130%] skew-x-[-25deg] bg-gradient-to-r from-transparent via-white/75 to-transparent transition-transform duration-500 ease-in-out group-hover:translate-x-[130%]"
                        />

                        <span className="relative z-10 inline-flex items-center gap-1">
                          <MapPin className="size-3 shrink-0 text-slate-500" />
                          <span className="truncate">{getParkingZone(r).id.startsWith("rv-") ? "จอดฝั่ง Riverside" : "จอดฝั่งอาคารสำนักงานใหญ่"}</span>
                        </span>
                      </button>
                    </div>

                    <div className="grid shrink-0 grid-cols-[10px_auto] items-center gap-x-1.5 text-left text-[10px] text-slate-1000 mt-6 lg:mt-0">
                      <Calendar className="h-[10px] w-[10px] text-slate-1000" />
                      <p>รับรถ: {formatDatePart(pDate)} {pTime}</p>
                      <span className="flex justify-center py-0.5">
                        <span className="h-2 w-px bg-slate-400 -mt-1 -mb-1 " />
                      </span>
                      <span />
                      <Calendar className="h-[10px] w-[10px] text-slate-1000" />
                      <p>คืนรถ: {formatDatePart(rDate)} {rTime}</p>
                    </div>
                  </div>
                  <div className="-mt-4 -mb-1 space-y-1 text-[11px] min-w-40">
                    <div className="flex items-center gap-1.5">
                      <UserRound className="size-3.5 shrink-0 text-[#5b6676]" />
                      <div className="whitespace-nowrap font-semibold text-foreground">
                        {(r as BookingRecord & { requesterName?: string }).requesterName || "กมล"}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="size-3.5 shrink-0 text-[#5b6676]" />
                      <div className="whitespace-nowrap font-semibold text-foreground">
                        {(r as BookingRecord & { phone?: string }).phone || "081-234-5678"}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
                    <div className="min-w-0">
                      <div className="text-[11px] text-muted-foreground">รหัสจอง</div>
                      <div className="text-xs font-bold text-foreground">{r.bookingNumber}</div>
                    </div>
                    <Link
                      href={`/car-booking/detail?id=${encodeURIComponent(r.id)}`}
                      className="group relative inline-flex h-9 shrink-0 items-center gap-1 overflow-hidden rounded-lg border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition-all hover:brightness-110 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)]"
                    >
                      {/* แสงสีเงินวิ่งซ้าย->ขวาตอนจ่อ และวิ่งกลับขวา->ซ้ายตอนเอาออก */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 -translate-x-[130%] skew-x-[-25deg] bg-gradient-to-r from-transparent via-[#e2e8f0]/80 to-transparent transition-transform duration-500 ease-in-out group-hover:translate-x-[130%]"
                      />
                      <span className="relative z-10 inline-flex items-center gap-1">
                        ดูรายละเอียด
                        <ChevronRight className="size-4" />
                      </span>
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <div className="hidden overflow-x-auto lg:-mx-6 lg:block">
          <table className="w-full table-fixed border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-y border-border bg-muted/60 text-[13px] font-semibold text-muted-foreground">
                <th className="w-[23.3%] py-3 pr-3 pl-6 font-medium">รถที่จอง / เลขที่จอง</th>
                <th className="w-[9%] py-3 px-2.5 font-medium">ทะเบียน</th>
                <th className="w-[9%] py-3 px-2.5 font-medium">เวลารับรถ</th>
                <th className="w-[9%] py-3 px-2.5 font-medium">เวลาคืนรถ</th>
                <th className="w-[9%] py-3 px-2.5 font-medium">สถานะล่าสุด</th>
                <th className="w-[9%] py-3 px-2.5 font-medium" aria-label="ระยะเวลาอนุมัติ"></th>
                <th className="w-[12%] py-3 pr-10 pl-2.5 font-medium text-right">รายละเอียด</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {visibleHistoryRecords.map((r) => {
                const meta = STATUS_META[r.state] || STATUS_META.returned;
                const [pickupPart, returnPart] = (r.period || "").split(" – ");
                const [pDate, pTime] = (pickupPart || "").split(", ");
                const [rDate, rTime] = (returnPart || "").split(", ");
                return (
                  <tr key={r.id} className="hover:bg-muted/30">
                    <td className="py-3.5 pr-4 pl-6">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600">
                          <CarFront className="size-5" />
                        </span>
                        <div>
                          <div className="text-[15px] font-bold text-foreground">{r.vehicle}</div>
                          <div className="text-[13px] text-muted-foreground">{r.bookingNumber}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-foreground">{r.plate || "—"}</div>
                      {r.vehicleProvince && <div className="text-[13px] text-muted-foreground">{r.vehicleProvince}</div>}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-foreground">{pDate || "—"}</div>
                      {pTime && <div className="text-[13px] text-muted-foreground">{pTime}</div>}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-foreground">{rDate || "—"}</div>
                      {rTime && <div className="text-[13px] text-muted-foreground">{rTime}</div>}
                    </td>
                    <td className="py-3.5 px-2.5">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
                        {getStatusLabel(r, meta.label)}
                      </span>
                    </td>
                    <td className="py-3.5 px-2.5"></td>
                    <td className="py-3.5 pr-2 pl-2.5 text-right">
                      <Link
                        href={`/car-booking/detail?id=${encodeURIComponent(r.id)}`}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border px-3.5 text-[13px] font-semibold text-[#2741fa] hover:border-primary hover:bg-[#eff2ff]"
                      >
                        ดูรายละเอียด <ChevronRight className="size-3.5" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {mapBooking && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4">
          <div className="relative flex h-[calc(100dvh-2rem)] max-h-[820px] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl lg:h-[calc(100dvh-3rem)] lg:max-w-6xl">
            <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-foreground">
                  แผนที่จุดจอดรถ
                  <span className="block text-sm font-semibold text-foreground/90">{mapBooking.vehicle}</span>
                </h3>
                <p className="text-xs text-muted-foreground">{getParkingZone(mapBooking).label} · ทะเบียน {mapBooking.plate}</p>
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

            <div className="relative min-h-0 flex-1 overflow-hidden">
              <ParkingMap3D initialSpotId={getParkingZone(mapBooking).id} navigating={navigating} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-slate-50 px-4 py-3">
              <button
                type="button"
                onClick={() => setNavigating((v) => !v)}
                className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${navigating ? "bg-emerald-600 text-white" : "border bg-white text-slate-700 hover:bg-slate-100"}`}
              >
                <Navigation className="size-4" />
                <span>{navigating ? "กำลังนำทางเดินไปหารถ..." : "นำทาง"}</span>
              </button>
              {mapBooking.state === "waitingPickup" && (
                <button
                  type="button"
                  onClick={() => handlePickupFromMap(mapBooking)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-primary/90"
                >
                  รับรถ
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div >
  );
}
