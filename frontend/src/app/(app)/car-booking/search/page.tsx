"use client";

import Link from "next/link";
import { appPath } from "@/lib/app-path";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, CarFront, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Coins, MapPin, Car, Phone, UserCheck } from "lucide-react";
import { useMe } from "@/components/shared/me-provider";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useBookingContact } from "@/modules/car_booking/use-booking-contact";
import { Navigation, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { ParkingMap3D } from "../_components/parking-map-3d";
import { loadAdminVehicles, type AdminVehicle } from "../admin/vehicles/storage";
import {
  DEFAULT_MAX_AUTO_APPROVE_DAYS,
  calculateConsecutiveBookingDays,
  findActivePendingBookingForVehicle,
  findOverlappingActiveBookingForVehicle,
  formatApprovalRemaining,
  sweepExpiredBookings,
  type StoredBookingItem,
} from "../_components/booking-availability";

const PROVINCES_BY_REGION: Record<string, string[]> = {
  central: ["กรุงเทพมหานคร", "กำแพงเพชร", "ชัยนาท", "นครนายก", "นครปฐม", "นครสวรรค์", "นนทบุรี", "ปทุมธานี", "พระนครศรีอยุธยา", "พิจิตร", "พิษณุโลก", "เพชรบูรณ์", "ลพบุรี", "สมุทรปราการ", "สมุทรสงคราม", "สมุทรสาคร", "สระบุรี", "สิงห์บุรี", "สุโขทัย", "สุพรรณบุรี", "อ่างทอง", "อุทัยธานี"],
  north: ["เชียงราย", "เชียงใหม่", "น่าน", "พะเยา", "แพร่", "แม่ฮ่องสอน", "ลำปาง", "ลำพูน", "อุตรดิตถ์"],
  northeast: ["กาฬสินธุ์", "ขอนแก่น", "ชัยภูมิ", "นครพนม", "นครราชสีมา", "บึงกาฬ", "บุรีรัมย์", "มหาสารคาม", "มุกดาหาร", "ยโสธร", "ร้อยเอ็ด", "เลย", "ศรีสะเกษ", "สกลนคร", "สุรินทร์", "หนองคาย", "หนองบัวลำภู", "อำนาจเจริญ", "อุดรธานี", "อุบลราชธานี"],
  east: ["จันทบุรี", "ฉะเชิงเทรา", "ชลบุรี", "ตราด", "ปราจีนบุรี", "ระยอง", "สระแก้ว"],
  west: ["กาญจนบุรี", "ตาก", "ประจวบคีรีขันธ์", "เพชรบุรี", "ราชบุรี"],
  south: ["กระบี่", "ชุมพร", "ตรัง", "นครศรีธรรมราช", "นราธิวาส", "ปัตตานี", "พังงา", "พัทลุง", "ภูเก็ต", "ยะลา", "ระนอง", "สงขลา", "สตูล", "สุราษฎร์ธานี"],
};

const REGION_LABELS: Record<string, string> = {
  central: "ภาคกลาง",
  north: "ภาคเหนือ",
  northeast: "ภาคตะวันออกเฉียงเหนือ",
  east: "ภาคตะวันออก",
  west: "ภาคตะวันตก",
  south: "ภาคใต้",
};

const SEARCH_PARKING_ZONES: Record<string, { label: string; short: string; x: number; y: number }> = {
  v1: { label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนหน้าอาคาร 1", short: "ที่จอดหน้าอาคาร 1", x: 46, y: 46 },
  v2: { label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนอาคาร 2", short: "ที่จอดอาคาร 2", x: 32, y: 50 },
  v3: { label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนห้องพยาบาล", short: "ที่จอดโซนห้องพยาบาล", x: 42, y: 60 },
  v4: { label: "จอดฝั่งอาคารสำนักงานใหญ่ โซนอาคาร 3", short: "ที่จอดโซนอาคาร 3", x: 58, y: 68 },
};

type SearchVehicle = {
  id: string;
  name: string;
  plate: string;
  meta: string;
  parkingSpot: string;
  status: "available" | "pending" | "booked";
  image: string;
};

const resolveVehicleImage = (src: string) =>
  src.startsWith("data:") || src.startsWith("http") ? src : appPath(src);

const splitPlate = (rawPlate: string): { number: string; province: string } => {
  const normalized = rawPlate
    .trim()
    .replace(/\s*(กรุงเทพมหานคร|กรุงเทพฯ|กรุงเทพ)\s*$/, " $1")
    .trim();
  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length > 1) {
    return {
      number: parts.slice(0, -1).join(" "),
      province: parts[parts.length - 1],
    };
  }
  return { number: normalized, province: "กรุงเทพฯ" };
};

const mapAdminToSearchVehicle = (v: AdminVehicle): SearchVehicle => {
  const spotPart = v.pickupLocation.split("/")[0]?.trim() || "ที่จอดหน้าอาคาร 1";
  const isRiverside = v.pickupLocation.toLowerCase().includes("riverside");
  const { number, province } = splitPlate(v.code);
  return {
    id: v.id,
    name: v.model,
    plate: `${number} ${province}`,
    meta: `${v.seats} ที่นั่ง · ${v.category}`,
    parkingSpot: isRiverside
      ? `จอดฝั่ง Riverside · ${spotPart}`
      : `จอดฝั่งอาคารสำนักงานใหญ่ · ${spotPart}`,
    status: "available",
    image: v.imageUrl,
  };
};

function SearchFlipCountdown({ createdAt, nowMs }: { createdAt?: number; nowMs: number }) {
  const [hh, mm, ss] = formatApprovalRemaining(createdAt, nowMs).split(":");
  const groups = [hh || "00", mm || "00", ss || "00"];
  return (
    <span className="rgb-countdown inline-flex" aria-label={`เหลือเวลา ${groups.join(":")}`}>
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
          animation: calendarFlip 360ms cubic-bezier(0.22, 1, 0.36, 1);
        }
      `}</style>
      <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#1a375a] px-1.5 py-0.5">
        <Clock className="size-3 shrink-0 text-[#7ba0d2]" aria-hidden />
        <span className="inline-flex items-center gap-0.5">
          {groups.map((grp, gi) => (
            <span key={gi} className="inline-flex items-center gap-0.5">
              {gi > 0 && <span className="px-0.5 text-[10px] font-extrabold text-white">:</span>}
              {grp.split("").map((ch, di) => (
                <span
                  key={`${gi}-${di}-${ch}`}
                  className="flip-digit relative inline-flex h-5 w-3.5 items-center justify-center overflow-hidden rounded-[3px] border border-black/5 bg-[#1a375a] font-mono text-[14px] font-extrabold text-white shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                >
                  <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/5" />
                  <span className="relative">{ch}</span>
                </span>
              ))}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

const VEHICLES: SearchVehicle[] = [
  { id: "v1", name: "TOYOTA Altis 1.6G 2WD A/T", plate: "4ขย-5932 กรุงเทพฯ", meta: "5 ที่นั่ง · Sedan", parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 1", status: "available", image: "/brand/Toyota%20Corolla%20Altis%201.6%20G.webp" },
  { id: "v2", name: "TOYOTA VIOS Minor Change 2019 1.5 Entry A/T", plate: "2ขจ-409 กรุงเทพฯ", meta: "5 ที่นั่ง · Sedan", parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดรอบอาคาร 2", status: "available", image: "/brand/Toyota%20Vios%201.5%20Entry%20AT.png" },
  { id: "v3", name: "TOYOTA Yaris Ativ 1.2 Sport 2WD A/T", plate: "4ขต-5483 กรุงเทพฯ", meta: "5 ที่นั่ง · Sedan", parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดช่อง 3", status: "available", image: "/brand/Toyota%20Yaris%201.2%20.png" },
  { id: "v4", name: "TOYOTA CAMRY 2.5 Sport 2WD A/T", plate: "3ขข-5504 กรุงเทพฯ", meta: "5 ที่นั่ง · Sedan", parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 3", status: "pending", image: "/brand/camry.png" },
];

const TIME_SLOTS = Array.from({ length: 24 * 4 }, (_, i) => {
  const h = String(Math.floor(i / 4)).padStart(2, "0");
  const m = String((i % 4) * 15).padStart(2, "0");
  return `${h}:${m}`;
});

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const THAI_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const formatThaiDateSlash = (isoDate: string) => {
  if (!isoDate) return "-";
  const [y, m, d] = isoDate.split("-");
  return `${d} ${THAI_MONTHS_SHORT[Number(m) - 1] || m} ${Number(y) + 543}`;
};

type DropdownOption = { value: string; label: string };

function AnimatedDropdown({
  value,
  options,
  placeholder,
  disabled,
  icon,
  allowFreeInput,
  onChange,
}: {
  value: string;
  options: DropdownOption[];
  placeholder: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  allowFreeInput?: boolean;
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(0);
  const selected = options.find((o) => o.value === value);
  const q = value.trim().toLowerCase();
  const displayOptions =
    allowFreeInput && q
      ? options
        .filter(
          (o) =>
            o.value.toLowerCase().includes(q) || o.label.toLowerCase().includes(q),
        )
        .sort((a, b) => {
          const aStarts =
            a.value.toLowerCase().startsWith(q) || a.label.toLowerCase().startsWith(q);
          const bStarts =
            b.value.toLowerCase().startsWith(q) || b.label.toLowerCase().startsWith(q);
          return Number(bStarts) - Number(aStarts);
        })
      : options;
  const itemHeight = 42;
  const maxVisibleHeight = Math.min(Math.max(displayOptions.length, 1) * itemHeight + 36, 280);

  return (
    <div className="relative w-full">
      {allowFreeInput ? (
        <div className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-sm font-normal text-foreground transition-all duration-300 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
          <span className="inline-flex min-w-0 flex-1 items-center gap-2">
            {icon !== undefined ? icon : <MapPin className="size-4 shrink-0 text-muted-foreground" />}
            <input
              type="text"
              disabled={disabled}
              value={value}
              placeholder={placeholder}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 150)}
              onChange={(e) => {
                onChange(e.target.value);
                setOpen(true);
              }}
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </span>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onMouseDown={(e) => {
              e.preventDefault();
              if (!disabled) setOpen((v) => !v);
            }}
            className="grid size-6 shrink-0 place-items-center text-muted-foreground"
          >
            <ChevronDown
              className="size-4 shrink-0 transition-transform duration-300"
              style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
            />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((v) => !v)}
          className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-sm font-normal text-foreground transition-all duration-300 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 disabled:opacity-70"
        >
          <span className="inline-flex min-w-0 items-center gap-2 truncate">
            {icon !== undefined ? icon : <MapPin className="size-4 shrink-0 text-muted-foreground" />}
            <span className={selected ? "truncate text-foreground" : "truncate text-muted-foreground"}>
              {selected ? selected.label : placeholder}
            </span>
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground transition-transform duration-300"
            style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
          />
        </button>
      )}

      <div
        className={`absolute top-full right-0 left-0 z-40 overflow-hidden transition-[max-height,opacity] duration-300 ease-out ${open ? "pointer-events-auto" : "pointer-events-none"}`}
        style={{
          maxHeight: open ? `${maxVisibleHeight}px` : "0px",
          opacity: open ? 1 : 0,
        }}
      >
        <div className="relative mt-2 max-h-60 overflow-y-auto rounded-xl border border-slate-300 bg-white p-1.5 shadow-[0_10px_28px_rgba(15,23,42,0.16)] ring-1 ring-slate-200/80">
          <ul className="relative list-none">
            {displayOptions.map((opt, idx) => (
              <li key={opt.value} className="relative z-10">
                <button
                  type="button"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  style={{ height: `${itemHeight}px` }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm transition-colors duration-200 ${hoverIdx === idx ? "bg-secondary text-primary font-medium" : "text-foreground hover:bg-muted/60"
                    }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-2 truncate">
                    <MapPin className="size-4 shrink-0 opacity-70" />
                    <span className="truncate">{opt.label}</span>
                  </span>
                  {opt.value === value && <Check className="size-4 shrink-0 text-primary" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function DateTimePopover({
  dateValue,
  timeValue,
  minDate,
  open,
  onToggle,
  onClose,
  onChangeDate,
  onChangeTime,
}: {
  dateValue: string;
  timeValue: string;
  minDate: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onChangeDate: (iso: string) => void;
  onChangeTime: (t: string) => void;
}) {
  const baseDate = dateValue ? new Date(`${dateValue}T12:00:00`) : new Date();
  const [viewMonth, setViewMonth] = useState(new Date(baseDate.getFullYear(), baseDate.getMonth(), 1));
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && typeof window !== "undefined" && window.innerWidth < 1024) {
      setTimeout(() => popoverRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    }
  }, [open]);

  const firstDay = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1);
  const offset = firstDay.getDay();
  const count = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();

  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={onToggle}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-sm font-normal text-foreground transition hover:border-primary/60"
      >
        <span className="truncate">
          {dateValue ? `${formatThaiDateSlash(dateValue)} · ${timeValue}` : "เลือกวันและเวลา"}
        </span>
        <Calendar className="size-4 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div ref={popoverRef} className="absolute top-full left-0 z-40 mt-1.5 grid w-full min-w-[290px] scroll-mb-24 grid-cols-[1fr_90px] gap-2.5 rounded-2xl border bg-white p-3 shadow-xl sm:grid-cols-[1fr_110px] sm:p-3.5">
          <div>
            <div className="mb-2 flex items-center justify-between ">
              <button
                type="button"
                onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))}
                className="grid h-7 w-7 place-items-center rounded-lg border hover:bg-muted"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="text-xs font-bold">
                {new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric" }).format(viewMonth)}
              </span>
              <button
                type="button"
                onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))}
                className="grid h-7 w-7 place-items-center rounded-lg border hover:bg-muted"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">
              {["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"].map((w) => <div key={w}>{w}</div>)}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1">
              {Array.from({ length: offset }).map((_, i) => <div key={`s-${i}`} />)}
              {Array.from({ length: count }).map((_, idx) => {
                const d = idx + 1;
                const key = dateKey(new Date(viewMonth.getFullYear(), viewMonth.getMonth(), d));
                const disabled = key < minDate;
                const active = key === dateValue;
                const isTodayCell = key === dateKey(new Date());
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChangeDate(key)}
                    className={`h-8 rounded-lg text-xs font-semibold transition ${isTodayCell
                      ? "bg-primary text-white"
                      : active
                        ? "border-2 border-primary bg-secondary/40 text-primary"
                        : disabled
                          ? "cursor-not-allowed text-muted-foreground/40"
                          : "hover:bg-secondary hover:text-primary"
                      }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-2">
            <div className="mb-1.5 text-center text-xs font-bold text-muted-foreground">เวลา</div>
            <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
              {TIME_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    onChangeTime(slot);
                    onClose();
                  }}
                  className={`w-full rounded-lg py-1.5 text-center text-xs font-semibold transition ${timeValue === slot ? "bg-primary text-white shadow-xs" : "hover:bg-muted"
                    }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CarBookingSearchPage() {
  const meState = useMe();
  const me = meState.status === "ready" ? meState.me : null;
  return (
    <CarBookingSearchForm
      key={me?.id || "guest"}
      meName={me?.name || "กมล"}
      meEmail={me?.email || ""}
      meRole={me?.role || "employee"}
      mePictureUrl={me?.pictureUrl ?? null}
    />
  );
}

function CarBookingSearchForm({
  meName,
  meEmail,
  meRole,
  mePictureUrl,
}: {
  meName: string;
  meEmail: string;
  meRole: string;
  mePictureUrl: string | null;
}) {
  const router = useRouter();
  const contact = useBookingContact();
  const now = useMemo(() => new Date(), []);
  const firstMonth = useMemo(() => new Date(now.getFullYear(), now.getMonth(), 1), [now]);
  const todayStr = useMemo(() => dateKey(now), [now]);

  const [month, setMonth] = useState(firstMonth);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("08:00");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("17:00");
  const [openPicker, setOpenPicker] = useState<"start" | "end" | null>(null);

  const [showResults, setShowResults] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

  const [phoneInput, setPhoneInput] = useState<string | null>(null);
  const [costCenterInput, setCostCenterInput] = useState<string | null>(null);
  const phone = phoneInput ?? contact.data?.phoneNumber ?? "";
  const costCenter = costCenterInput ?? contact.data?.costCenter ?? "";

  const { phoneOptions, costCenterOptions, approverOptions } = useMemo(() => {
    const phones = new Set<string>();
    const ccs = new Set<string>();
    const approvers = new Set<string>();
    if (contact.data?.phoneNumber) phones.add(contact.data.phoneNumber);
    if (contact.data?.costCenter) ccs.add(contact.data.costCenter);

    const defaultDirectory = [
      { phone: "081-234-5678", costCenter: "CC-1020", email: "kamon@scg.com", role: "employee" },
      { phone: "082-345-6789", costCenter: "CC-1001", email: "somchai.k@scg.com", role: "approver" },
      { phone: "083-456-7890", costCenter: "CC-1002", email: "niran.p@scg.com", role: "approver" },
      { phone: "084-567-8901", costCenter: "CC-2010", email: "wanida.s@scg.com", role: "admin" },
      { phone: "085-678-9012", costCenter: "CC-1025", email: "thana.c@scg.com", role: "employee" },
    ];

    try {
      const rawUsers = JSON.parse(localStorage.getItem("bambam.carBooking.adminUsers.v1") || "null");
      const source = Array.isArray(rawUsers) && rawUsers.length > 0 ? rawUsers : defaultDirectory;
      for (const u of source) {
        if (typeof u?.phone === "string" && u.phone.trim()) phones.add(u.phone.trim());
        if (typeof u?.costCenter === "string" && u.costCenter.trim()) ccs.add(u.costCenter.trim());
        if (
          typeof u?.email === "string" &&
          u.email.trim() &&
          (u?.role === "admin" || u?.role === "super_admin")
        ) {
          approvers.add(u.email.trim());
        }
      }
    } catch {
      for (const u of defaultDirectory) {
        phones.add(u.phone);
        ccs.add(u.costCenter);
        if (u.role === "admin") approvers.add(u.email);
      }
    }
    if (meEmail && (meRole === "admin" || meRole === "super_admin")) {
      approvers.add(meEmail);
    }
    return {
      phoneOptions: [...phones],
      costCenterOptions: [...ccs],
      approverOptions: [...approvers],
    };
  }, [contact.data?.phoneNumber, contact.data?.costCenter, meEmail, meRole]);
  const [region, setRegion] = useState("");
  const [province, setProvince] = useState("");
  const [destination, setDestination] = useState("");
  const [details, setDetails] = useState("");
  const [approverUser, setApproverUser] = useState("");
  const [agreePolicy, setAgreePolicy] = useState(false);
  const [agreeMileage, setAgreeMileage] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewBookingNumber, setPreviewBookingNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [vehicles, setVehicles] = useState<SearchVehicle[]>(VEHICLES);
  const [storedBookings, setStoredBookings] = useState<StoredBookingItem[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mapVehicle, setMapVehicle] = useState<SearchVehicle | null>(null);

  const maxAutoApproveDays = DEFAULT_MAX_AUTO_APPROVE_DAYS; // Fixed at max 2 consecutive days
  const { singleDurationDays, consecutiveStreakDays } = useMemo(
    () =>
      calculateConsecutiveBookingDays(
        storedBookings,
        meEmail || "kamon@scg.com",
        meName || "กมล",
        startDate,
        endDate,
      ),
    [storedBookings, meEmail, meName, startDate, endDate],
  );
  const requiresAdminApproval = true;
  const canSubmit = Boolean(
    selectedVehicleId &&
      startDate &&
      endDate &&
      phone.trim() &&
      costCenter.trim() &&
      province &&
      destination.trim() &&
      (!requiresAdminApproval || approverUser.trim()) &&
      agreePolicy &&
      agreeMileage,
  );

  useEffect(() => {
    const syncAll = () => {
      const adminList = loadAdminVehicles();
      const activeFromAdmin = adminList
        .filter((v) => v.status === "active")
        .map(mapAdminToSearchVehicle);
      setVehicles(activeFromAdmin.length > 0 ? activeFromAdmin : VEHICLES);
      const t = Date.now();
      setNowMs(t);
      setStoredBookings(sweepExpiredBookings(t));
    };
    syncAll();
    const timer = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      setStoredBookings(sweepExpiredBookings(t));
    }, 1000);
    window.addEventListener("storage", syncAll);
    window.addEventListener("focus", syncAll);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", syncAll);
      window.removeEventListener("focus", syncAll);
    };
  }, []);
  const [mapZoom, setMapZoom] = useState(1);
  const [mapOffset, setMapOffset] = useState({ x: 0, y: 0 });
  const [mapDragging, setMapDragging] = useState(false);
  const [mapDragStart, setMapDragStart] = useState({ x: 0, y: 0 });
  const [navigating, setNavigating] = useState(false);

  const openParkingMap = (v: SearchVehicle) => {
    const open = () => {
      const zone = SEARCH_PARKING_ZONES[v.id] || SEARCH_PARKING_ZONES.v1;
      const midX = (45 + zone.x) / 2;
      const midY = (32 + zone.y) / 2;
      setMapVehicle(v);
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

  const rangeRef = useRef<HTMLElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLElement>(null);

  const days = useMemo(() => {
    const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = firstDay.getDay();
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return { offset, count };
  }, [month]);

  const isFullDate = (d: Date) => d.getFullYear() === 2026 && d.getMonth() === 11 && [5, 12, 19, 25].includes(d.getDate());
  const visibleVehicles = useMemo(() => {
    const enriched = vehicles.map((v) => {
      const pendingBooking = findActivePendingBookingForVehicle(
        storedBookings,
        v.id,
        v.plate,
        nowMs,
      );
      const overlappingBooking = !pendingBooking
        ? findOverlappingActiveBookingForVehicle(
            storedBookings,
            v.id,
            v.plate,
            startDate,
            endDate,
          )
        : null;
      const isOwnPending = Boolean(
        pendingBooking &&
          ((meEmail &&
            pendingBooking.requesterEmail &&
            pendingBooking.requesterEmail.toLowerCase() === meEmail.toLowerCase()) ||
            (!meEmail && pendingBooking.requesterName === meName)),
      );
      const computedStatus: "available" | "pending" | "booked" = pendingBooking
        ? "pending"
        : overlappingBooking
          ? "booked"
          : "available";
      return {
        ...v,
        status: computedStatus,
        pendingBooking,
        overlappingBooking,
        isOwnPending,
      };
    });
    const avail = enriched.filter((v) => v.status === "available");
    const pend = enriched.filter((v) => v.status !== "available");
    return [...avail, ...pend];
  }, [vehicles, storedBookings, nowMs, meEmail, meName, startDate, endDate]);
  const availableCount = useMemo(
    () => visibleVehicles.filter((v) => v.status === "available").length,
    [visibleVehicles],
  );
  const pendingCount = useMemo(
    () => visibleVehicles.filter((v) => v.status === "pending").length,
    [visibleVehicles],
  );
  const selectedVehicle = useMemo(() => {
    const found = visibleVehicles.find((v) => v.id === selectedVehicleId) || null;
    return found && found.status === "available" ? found : null;
  }, [visibleVehicles, selectedVehicleId]);
  const durationDays = useMemo(() => {
    if (!startDate || !endDate) return 0;
    const s = new Date(`${startDate}T00:00:00`).getTime();
    const e = new Date(`${endDate}T00:00:00`).getTime();
    return Math.max(1, Math.round((e - s) / 86400000) + 1);
  }, [startDate, endDate]);

  function handleSelectDate(d: Date) {
    setSelectedDate(d);
    const key = dateKey(d);
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    setStartDate(key);
    setStartTime("08:00");
    setEndDate(dateKey(next));
    setEndTime("17:00");
    setShowResults(false);
    setSelectedVehicleId(null);
    setTimeout(() => rangeRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  }

  function handlePickupDateChange(newIso: string) {
    setStartDate(newIso);
    const d = new Date(`${newIso}T12:00:00`);
    if (!Number.isNaN(d.getTime())) {
      setSelectedDate(d);
      setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    }
  }

  function handleConfirmSubmit() {
    if (!selectedVehicle) return;
    const latestBookings = sweepExpiredBookings(Date.now());
    if (
      findActivePendingBookingForVehicle(
        latestBookings,
        selectedVehicle.id,
        selectedVehicle.plate,
      )
    ) {
      setSubmitError("รถคันนี้เพิ่งถูกจองและกำลังรออนุมัติ กรุณาเลือกรถคันอื่น");
      setConfirmOpen(false);
      setSelectedVehicleId(null);
      setStoredBookings(latestBookings);
      return;
    }
    const latestStreak = calculateConsecutiveBookingDays(
      latestBookings,
      meEmail || "kamon@scg.com",
      meName || "กมล",
      startDate,
      endDate,
    );
    const needsApproval = true;
    const approverEmail = approverUser.trim();
    const { number: plateNum, province: plateProv } = splitPlate(selectedVehicle.plate);
    const nextRecord: StoredBookingItem = {
      id: `booking-session-${Date.now()}`,
      createdAt: Date.now(),
      bookingNumber: previewBookingNumber || `CB-2569-${String(Date.now()).slice(-6)}`,
      vehicleId: selectedVehicle.id,
      vehicle: selectedVehicle.name,
      plate: plateNum,
      vehicleProvince: plateProv,
      startDate,
      startTime,
      endDate,
      endTime,
      period: `รับ ${formatThaiDateSlash(startDate)} ${startTime} · คืน ${formatThaiDateSlash(endDate)} ${endTime}`,
      state: needsApproval ? "pendingApproval" : "waitingPickup",
      autoApproved: !needsApproval,
      consecutiveDays: latestStreak.consecutiveStreakDays,
      requesterName: meName || "กมล",
      requesterEmail: meEmail || "kamon@scg.com",
      requesterRole: meRole || "employee",
      phone,
      province,
      destination,
      costCenter,
      extra: details || "—",
      approver: approverEmail,
    };
    const records = [...latestBookings, nextRecord];
    localStorage.setItem("bambam.carBooking.bookings", JSON.stringify(records));
    sessionStorage.setItem("bambam.carBooking.bookings", JSON.stringify(records));
    setStoredBookings(records);
    setSubmittedSuccess(true);
    setTimeout(() => {
      setStartDate("");
      setStartTime("08:00");
      setEndDate("");
      setEndTime("17:00");
      setOpenPicker(null);
      setShowResults(false);
      setSelectedVehicleId(null);
      setPhoneInput(null);
      setCostCenterInput(null);
      setRegion("");
      setProvince("");
      setDestination("");
      setDetails("");
      setApproverUser("");
      setAgreePolicy(false);
      setAgreeMileage(false);
      setSubmittedSuccess(false);
      setConfirmOpen(false);
      router.push("/car-booking");
    }, 1400);
  }

  const regionOptions = Object.entries(REGION_LABELS).map(([value, label]) => ({ value, label }));
  const provinceOptions = (PROVINCES_BY_REGION[region] || []).map((p) => ({ value: p, label: p }));

  return (
    <div className="w-full py-3 pb-24 px-4 lg:py-4 lg:pb-12">
      <style jsx>{`
        .license-plate {
          position: relative;
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          min-width: 78px;
          padding: 4px 8px 3px;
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
          font-size: 15px;
          font-weight: 800;
          line-height: 1.15;
          letter-spacing: 0.4px;
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.9), 0 -1px 0 rgba(0, 0, 0, 0.08);
        }
        .plate-province {
          position: relative;
          z-index: 1;
          color: #343a40;
          font-size: 9.5px;
          font-weight: 600;
          line-height: 1.25;
          letter-spacing: 0.2px;
          text-shadow: 0 1px 0 rgba(255, 255, 255, 0.8);
        }
      `}</style>
      <section className="rounded-2xl pb-10 border bg-card p-4 shadow-xs lg:p-6">
        <h1 className="text-xl font-bold">สรุปรถว่างรายเดือน</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">เลือกวันที่มีรถว่าง แล้วกำหนดช่วงเวลารับ-คืนเพื่อดูรายการรถ</p>

        <div className="my-4 flex flex-wrap items-center justify-between gap-3">
          <ul className="flex flex-wrap gap-3 text-[13px]">
            <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-50" />ว่าง</li>
            <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-rose-300 bg-rose-50" />จองเต็ม</li>
            <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border bg-muted" />จองไม่ได้</li>
          </ul>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={month <= firstMonth}
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              className="grid h-9 w-9 place-items-center rounded-lg border bg-card disabled:opacity-40 ml-30"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-32 text-center text-sm font-bold">
              {new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric" }).format(month)}
            </span>
            <button
              type="button"
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              className="grid h-9 w-9 place-items-center rounded-lg border bg-card"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-muted-foreground">
          {["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"].map((w) => <div key={w} className="py-1">{w}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: days.offset }).map((_, i) => <div key={`sp-${i}`} />)}
          {Array.from({ length: days.count }).map((_, idx) => {
            const day = idx + 1;
            const d = new Date(month.getFullYear(), month.getMonth(), day);
            const key = dateKey(d);
            const status = key < todayStr ? "past" : isFullDate(d) ? "full" : "available";
            const isToday = key === todayStr;
            const isSelected = selectedDate && dateKey(selectedDate) === key;
            const count = availableCount;
            return (
              <button
                key={key}
                type="button"
                disabled={status !== "available"}
                onClick={() => handleSelectDate(d)}
                className={`relative flex min-h-[62px] flex-col items-center justify-center gap-0.5 rounded-xl border p-1 text-center lg:min-h-[76px] ${isSelected
                  ? "border-2 border-[#2741fa] bg-gradient-to-b from-[#f5f8ff] via-[#e4ecff] to-[#cddaff] text-[#1a30d6]"
                  : status === "available"
                    ? "border border-emerald-300 bg-gradient-to-b from-white via-emerald-50 to-emerald-100 px-3.5 text-xs font-semibold whitespace-nowrap text-emerald-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_12px_rgba(5,150,105,0.12)] transition-all hover:brightness-95 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]"
                    : status === "full"
                      ? "cursor-not-allowed border-rose-200 bg-gradient-to-b from-white via-rose-50 to-rose-100 text-rose-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_12px_rgba(225,29,72,0.12)]"
                      : "cursor-not-allowed border border-border bg-gradient-to-b from-background via-muted/60 to-muted text-muted-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_4px_12px_rgba(0,0,0,0.05)]"
                  } ${isToday && !isSelected ? "ring-2 ring-primary" : ""}`}
              >
                <span className="text-sm font-bold leading-tight">{day}</span>
                {isToday && (
                  <span
                    aria-label="วันนี้"
                    className="absolute top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-primary lg:top-1.5 lg:right-1.5 lg:left-auto lg:h-auto lg:w-auto lg:translate-x-0 lg:rounded-lg lg:px-1.5 lg:py-0.5 lg:text-[9px] lg:font-semibold lg:leading-tight lg:text-white"
                  >
                    <span className="hidden lg:inline">วันนี้</span>
                  </span>
                )}
                {status === "available" && (
                  <span className="text-[11px] font-semibold leading-tight">
                    {count > 0 ? `${count} คัน` : pendingCount > 0 ? `รออนุมัติ ${pendingCount}` : "0 คัน"}
                  </span>
                )}
                {status === "full" && <span className="text-[11px] font-semibold leading-tight">เต็ม</span>}
              </button>
            );
          })}
        </div>

        {selectedDate && (
          <section ref={rangeRef} className="mt-5 border-t pt-4 ">
            <h2 className="text-base font-bold">เลือกช่วงเวลาที่ต้องการ</h2>
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              <div className="grid gap-1.5 text-sm font-semibold lg:mb-4.5">
                <span>วันและเวลารับรถ <span className="text-destructive">*</span></span>
                <DateTimePopover
                  dateValue={startDate}
                  timeValue={startTime}
                  minDate={todayStr}
                  open={openPicker === "start"}
                  onToggle={() => setOpenPicker((p) => (p === "start" ? null : "start"))}
                  onClose={() => setOpenPicker(null)}
                  onChangeDate={handlePickupDateChange}
                  onChangeTime={setStartTime}
                />
              </div>
              <div className="grid gap-1.5 text-sm font-semibold">
                <span>วันและเวลาคืนรถ <span className="text-destructive">*</span></span>
                <DateTimePopover
                  dateValue={endDate}
                  timeValue={endTime}
                  minDate={startDate || todayStr}
                  open={openPicker === "end"}
                  onToggle={() => setOpenPicker((p) => (p === "end" ? null : "end"))}
                  onClose={() => setOpenPicker(null)}
                  onChangeDate={setEndDate}
                  onChangeTime={setEndTime}
                />
                {startDate && endDate && (
                  <p className="text-xs font-semibold text-primary">
                    ระยะเวลาจองครั้งนี้: รวม {durationDays} วัน
                  </p>
                )}
              </div>
            </div>
            <div className="mt-3 pt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSelectedVehicleId(null);
                  setShowResults(true);
                  setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                }}
                className="h-11 rounded-lg px-5 text-sm font-semibold text-white border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition-all hover:brightness-110 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)]"
              >
                ดูรถว่าง
              </button>
            </div>
          </section>
        )}
      </section>

      {showResults && (
        <section ref={resultsRef} className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">ผลการค้นหา</h2>
            <p className="text-sm font-semibold text-muted-foreground">
              พบรถว่าง {availableCount} คัน · รออนุมัติ {pendingCount} คัน
            </p>
          </div>
          <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
            {visibleVehicles.filter((v) => v.status !== "booked").map((v) => {
              const active = selectedVehicleId === v.id;
              const { number: plateNumber, province: plateProvince } = splitPlate(v.plate);
              return (
                <article
                  key={v.id}
                  className={`flex w-[82%] shrink-0 snap-start flex-col gap-3 overflow-hidden z-10 rounded-2xl border-b border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] p-3.5 shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)] sm:w-[300px] lg:w-[290px] ${active ? "" : ""}`}
                >
                  <div className="relative z-20 -mx-3.5 -mt-3.5 overflow-hidden rounded-t-2xl border-b border-slate-300/85 bg-gradient-to-b from-slate-50 to-slate-100/80 px-3.5 pt-3 pb-2 shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)]">
                    {v.status === "pending" && (
                      <div className="absolute top-2.5 left-3 z-30">
                        <SearchFlipCountdown createdAt={v.pendingBooking?.createdAt} nowMs={nowMs} />
                      </div>
                    )}
                    <div className="relative flex h-24 items-center justify-between gap-2 sm:h-28">
                      <div className="license-plate shrink-0 z-30 mt-14">
                        <span className="plate-number ">{plateNumber}</span>
                        <span className="plate-province">{plateProvince}</span>
                      </div>
                      <img
                        src={resolveVehicleImage(v.image)}
                        alt={v.name}
                        className={`relative z-20 object-contain drop-shadow-sm ${
                          v.name.toLowerCase().includes("yaris")
                            ? "mt-5 h-32 max-w-[78%] sm:h-28"
                            : v.name.toLowerCase().includes("altis")
                              ? "-ml-3 mt-7 h-24 max-w-[66%] sm:h-28"
                              : v.name.toLowerCase().includes("vios")
                                ? "mt-6 h-24 max-w-[68%] sm:h-28"
                                : "mt-5 h-24 max-w-[68%] sm:h-28"
                        }`}
                      />
                    </div>
                  </div>
                  <div className="relative">
                    <span
                      className={`absolute -top-30 right-1 z-30 inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${v.status === "available"
                        ? "border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]"
                        : v.status === "pending"
                          ? "border-amber-200/90 bg-gradient-to-t from-amber-100/90 via-amber-50 to-white text-amber-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(202,138,4,0.06)]"
                          : "border-slate-200/90 bg-gradient-to-t from-slate-200/80 via-slate-100/70 to-white text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.06)]"
                        }`}
                    >
                      {v.status === "available" ? "ว่าง" : v.status === "pending" ? "รออนุมัติ" : "ถูกจองแล้ว"}
                    </span>
                    <h3 className="truncate text-[15px] font-bold lg:text-[14.5px]" title={v.name}>{v.name}</h3>
                    <p className="mt-1 text-[13px] text-muted-foreground">{v.meta}</p>
                    <button
                      type="button"
                      onClick={() => openParkingMap(v)}
                      className="mt-1 inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300/85 bg-gradient-to-t from-[#cfd7e3] via-[#e9eef5] to-white px-1.5 py-0.5 text-[12.5px] leading-5 font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.08)] transition-all hover:border-slate-400 hover:brightness-[1.03] active:translate-y-[1px]"
                    >
                      <MapPin className="size-3.5 shrink-0 text-muted-foreground " />
                      <span>{v.parkingSpot.toLowerCase().includes("riverside") || v.id === "v4" ? "จอดฝั่ง Riverside" : "จอดฝั่งอาคารสำนักงานใหญ่"}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={v.status !== "available"}
                    onClick={() => {
                      if (v.status !== "available") return;
                      setSelectedVehicleId(v.id);
                      setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                    }}
                    className={`h-11 w-full rounded-lg border text-sm font-semibold ${v.status === "pending"
                      ? "cursor-not-allowed border-amber-200 bg-amber-50/80 text-amber-800 opacity-90"
                      : v.status === "booked"
                        ? "cursor-not-allowed bg-muted text-muted-foreground opacity-75"
                        : active
                          ? "border border-emerald-600 bg-gradient-to-b from-white via-emerald-50 to-emerald-100 px-3.5 text-xs font-semibold text-emerald-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_12px_rgba(5,150,105,0.12)] transition-all hover:brightness-95 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]"
                          : "border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition-all hover:brightness-110 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)]"
                      }`}
                  >
                    {v.status === "pending"
                      ? v.isOwnPending
                        ? "รออนุมัติ (รายการที่คุณจอง)"
                        : "รออนุมัติ (จองไม่ได้)"
                      : v.status === "booked"
                        ? "ถูกจองแล้วในช่วงเวลานี้"
                        : active
                          ? "เลือกคันนี้ ✓"
                          : "จองรถคันนี้"}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {selectedVehicle && (
        <section ref={formRef} className="mt-6 rounded-2xl border bg-card p-5 shadow-xs">
          <h2 className="text-lg font-bold">ยืนยันการจองรถ</h2>
          <p className="text-sm text-muted-foreground">หากต้องการเปลี่ยนรถ เลื่อนขึ้นไปเลือกคันใหม่ด้านบนได้เลย</p>

          <div className="my-4 overflow-hidden rounded-2xl border border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] p-3.5 text-sm shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)] lg:flex lg:items-center lg:justify-between lg:gap-6 lg:px-6 lg:py-4">
            {(() => {
              const { number: num, province: prov } = splitPlate(selectedVehicle.plate);
              return (
                <div className="relative flex h-24 items-center justify-between gap-2 sm:h-28 lg:order-2 lg:h-32 lg:justify-end lg:gap-8">
                  <div className="license-plate z-30 mt-10 shrink-0 lg:mt-0 lg:scale-125">
                    <span className="plate-number">{num}</span>
                    <span className="plate-province">{prov}</span>
                  </div>
                  <img
                    src={resolveVehicleImage(selectedVehicle.image)}
                    alt={selectedVehicle.name}
                    className={`relative z-20 mt-2 object-contain drop-shadow-sm lg:mt-0 lg:ml-0 lg:h-36 lg:max-w-none ${
                      selectedVehicle.name.toLowerCase().includes("yaris")
                        ? "h-32 max-w-[78%] sm:h-34"
                        : selectedVehicle.name.toLowerCase().includes("camry")
                          ? "h-28 max-w-[74%] sm:h-32"
                          : "h-24 max-w-[68%] sm:h-28"
                    }`}
                  />
                </div>
              );
            })()}
            <div className="mt-2 space-y-1 lg:order-1 lg:mt-0">
              <div className="text-base font-bold text-foreground">{selectedVehicle.name}</div>
              <button
                type="button"
                onClick={() => openParkingMap(selectedVehicle)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300/85 bg-gradient-to-t from-[#cfd7e3] via-[#e9eef5] to-white px-1.5 py-0.5 text-[12.5px] font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.08)] transition-all hover:border-slate-400 hover:brightness-[1.03] active:translate-y-[1px]"
              >
                <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
                <span>{selectedVehicle.id === "v4" ? "จอดฝั่ง Riverside" : "จอดฝั่งอาคารสำนักงานใหญ่"}</span>
              </button>
              <div className="mt-1 grid grid-cols-[14px_auto] items-center gap-x-1.5 text-left text-xs text-muted-foreground">
                <Calendar className="size-3.5 shrink-0 text-slate-600" />
                <p className="whitespace-nowrap">เวลารับรถ: {formatThaiDateSlash(startDate)} {startTime}</p>
                <span className="flex justify-center py-0.5">
                  <span className="-mt-1 -mb-1 h-2.5 w-px bg-slate-400" />
                </span>
                <span />
                <Calendar className="size-3.5 shrink-0 text-slate-600" />
                <p className="whitespace-nowrap">เวลาคืนรถ: {formatThaiDateSlash(endDate)} {endTime}</p>
              </div>
            </div>
          </div>

          {contact.status === "loading" && <p role="status" className="mb-3 text-sm text-muted-foreground">กำลังโหลดเบอร์โทรและ Cost Center...</p>}
          {(contact.status === "error" || contact.status === "forbidden") && (
            <div role="alert" className="mb-3 flex flex-wrap items-center gap-3 text-sm text-destructive">
              <span>{contact.message}</span>
              {contact.status === "error" && <button type="button" onClick={contact.retry} className="h-11 rounded-lg border px-3 font-semibold">ลองใหม่</button>}
            </div>
          )}
          {contact.status === "ready" && !contact.data?.canSavePhone && (
            <p role="status" className="mb-3 text-sm text-muted-foreground">โหมดอ่านอย่างเดียว ดูข้อมูลได้ แต่ยังบันทึกเบอร์โทรและส่งคำขอไม่ได้</p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!agreePolicy || !agreeMileage || !canSubmit) return;
              setSubmittedSuccess(false);
              setSubmitError("");
              setPreviewBookingNumber(`CB-2569-${String(Date.now()).slice(-6)}`);
              setConfirmOpen(true);
            }}
            className="grid gap-3 lg:grid-cols-2"
          >
            <div className="grid gap-1 text-sm font-semibold">
              <span>เบอร์โทรศัพท์ติดต่อ <span className="text-destructive">*</span></span>
              <AnimatedDropdown
                allowFreeInput
                value={phone}
                options={phoneOptions.map((item) => ({
                  value: item,
                  label: item === contact.data?.phoneNumber ? `${item} (ข้อมูลของคุณ)` : item,
                }))}
                placeholder="เลือกเบอร์โทรศัพท์ติดต่อ"
                icon={<Phone className="size-4 shrink-0 text-muted-foreground" />}
                onChange={(v) => setPhoneInput(v)}
              />
            </div>
            <div className="grid gap-1 text-sm font-semibold">
              <span>Cost Center <span className="text-destructive">*</span></span>
              <AnimatedDropdown
                allowFreeInput
                value={costCenter}
                options={costCenterOptions.map((item) => ({
                  value: item,
                  label: item === contact.data?.costCenter ? `${item} (SSO)` : item,
                }))}
                placeholder="เลือก Cost Center"
                icon={<Coins className="size-4 shrink-0 text-muted-foreground" />}
                onChange={(v) => setCostCenterInput(v)}
              />
            </div>

            <div className="grid gap-1 text-sm font-semibold">
              <span>ภาคปลายทาง <span className="text-destructive">*</span></span>
              <AnimatedDropdown
                value={region}
                options={regionOptions}
                placeholder="เลือกภาค"
                onChange={(v) => { setRegion(v); setProvince(""); }}
              />
            </div>

            <div className="grid gap-1 text-sm font-semibold">
              <span>จังหวัดปลายทาง <span className="text-destructive">*</span></span>
              <AnimatedDropdown
                value={province}
                options={provinceOptions}
                placeholder={region ? "เลือกจังหวัด" : "กรุณาเลือกภาคก่อน"}
                disabled={!region}
                onChange={setProvince}
              />
            </div>

            <label className="grid gap-1 text-sm font-semibold lg:col-span-2">
              <span>จุดหมาย <span className="text-destructive">*</span></span>
              <input required value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="ระบุสถานที่ปลายทาง" className="h-11 rounded-lg border bg-white px-3 font-normal" />
            </label>
            <label className="grid gap-1 text-sm font-semibold lg:col-span-2">
              รายละเอียดเพิ่มเติม
              <textarea rows={2} value={details} onChange={(e) => setDetails(e.target.value)} className="rounded-lg border bg-white p-3 font-normal" />
            </label>

            <div className="grid gap-1 text-sm font-semibold lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  ผู้อนุมัติ{" "}
                  {requiresAdminApproval && <span className="text-destructive">*</span>}
                </span>
              </div>
              <AnimatedDropdown
                allowFreeInput
                value={approverUser}
                options={approverOptions.map((item) => ({ value: item, label: item }))}
                placeholder="เลือกอีเมลแอดมินผู้อนุมัติ (จำเป็นต้องระบุ)"
                icon={<UserCheck className="size-4 shrink-0 text-muted-foreground" />}
                onChange={setApproverUser}
              />
            </div>

            <div className="space-y-2 rounded-xl border bg-muted/30 p-3.5 text-sm lg:col-span-2">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input type="checkbox" checked={agreePolicy} onChange={(e) => setAgreePolicy(e.target.checked)} className="mt-1 size-4 accent-primary" />
                <span>ข้าพเจ้ายืนยันว่าข้อมูลการจองรถถูกต้องและเป็นไปตามระเบียบการใช้รถส่วนกลาง <span className="text-destructive">*</span></span>
              </label>
              <label className="flex cursor-pointer items-start gap-2.5">
                <input type="checkbox" checked={agreeMileage} onChange={(e) => setAgreeMileage(e.target.checked)} className="mt-1 size-4 accent-primary" />
                <span>ข้าพเจ้ารับทราบเงื่อนไขการรับ-คืนรถและการบันทึกเลขไมล์ตามที่บริษัทกำหนด <span className="text-destructive">*</span></span>
              </label>
            </div>

            <div className="mt-2 flex justify-end gap-2 lg:col-span-2">
              <Link href="/car-booking" className="inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold">กลับหน้าจองรถ</Link>
              <button
                type="submit"
                disabled={!canSubmit || !region}
                className="h-11 rounded-lg px-5 text-sm font-semibold text-white border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition-all hover:brightness-110 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                ยืนยัน
              </button>
            </div>
          </form>
        </section>
      )}

      {confirmOpen && (
        <div role="dialog" aria-modal="true" aria-label="ยืนยันการจองรถ" className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3 backdrop-blur-[2px] sm:p-4">
          <div className="max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-2xl border bg-white p-3 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:p-4">
            {!submittedSuccess ? (
              <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
                {/* Ticket Header */}
                <div className="flex items-center justify-between bg-[linear-gradient(115deg,#09123a_0%,#1b2c7c_50%,#3d3eb8_100%)] px-4 py-3.5 text-white">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-b from-[#4da3ff] to-[#2654f5] text-white shadow-[0_0_16px_rgba(77,163,255,0.45)] ring-2 ring-white/25">
                      <CarFront className="size-5" />
                    </span>
                    <div className="leading-tight">
                      <div className="text-base font-extrabold tracking-wide">BAMBAM</div>
                      <div className="text-[10px] font-medium tracking-[0.14em] text-white/75 uppercase">
                        Car Booking
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase backdrop-blur-xs ring-1 ring-white/20">
                      TICKET
                    </span>
                    <div className="mt-1 text-[11px] font-semibold tracking-wider text-white/90">
                      REF: #{previewBookingNumber || "CB-2569-—"}
                    </div>
                  </div>
                </div>

                <div className="space-y-3.5 p-4">
                  {/* Requester */}
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      name={meName || "ผู้ใช้งาน"}
                      pictureUrl={mePictureUrl}
                      className="size-10 border border-slate-200 bg-slate-100 text-sm font-bold text-slate-600"
                    />
                    <div className="min-w-0">
                      <div className="text-xs text-muted-foreground">ผู้จอง</div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-base font-bold text-foreground">
                        <span>{meName}</span>
                        {phone && (
                          <span className="inline-flex items-center gap-1 text-sm font-semibold text-foreground/90">
                            <Phone className="size-3.5 shrink-0 text-muted-foreground" />
                            <span>{phone}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Date / Time Range */}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 rounded-xl border border-[#dbe4fb] bg-[#f1f5ff] px-2.5 py-3 text-center sm:gap-2 sm:px-3">
                    <div className="min-w-0">
                      <div className="inline-flex items-center justify-center gap-1 text-[11px] text-slate-500">
                        <Calendar className="size-3 shrink-0" />
                        <span>รับรถ</span>
                      </div>
                      <div className="mt-0.5 text-xs font-extrabold whitespace-nowrap text-slate-900 sm:text-base">
                        {formatThaiDateSlash(startDate)}
                      </div>
                      <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-600 sm:text-xs">
                        <Clock className="size-3 shrink-0 text-slate-400" />
                        <span>{startTime}</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-center px-0.5 sm:px-1">
                      <Car className="size-4 text-[#2741fa]" />
                      <div className="my-1 flex items-center gap-0.5 sm:gap-1">
                        <span className="size-1.5 rounded-full bg-[#6d84ff]" />
                        <span className="w-2.5 border-t border-dashed border-[#8ea1e8] sm:w-4" />
                        <span className="rounded-full border border-[#c8d5fa] bg-white px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap text-slate-800 shadow-2xs sm:px-2.5 sm:text-[11px]">
                          {durationDays} วัน
                        </span>
                        <span className="w-2.5 border-t border-dashed border-[#8ea1e8] sm:w-4" />
                        <span className="size-1.5 rounded-full bg-[#6d84ff]" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="inline-flex items-center justify-center gap-1 text-[11px] text-slate-500">
                        <Calendar className="size-3 shrink-0" />
                        <span>คืนรถ</span>
                      </div>
                      <div className="mt-0.5 text-xs font-extrabold whitespace-nowrap text-slate-900 sm:text-base">
                        {formatThaiDateSlash(endDate)}
                      </div>
                      <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-600 sm:text-xs">
                        <Clock className="size-3 shrink-0 text-slate-400" />
                        <span>{endTime}</span>
                      </div>
                    </div>
                  </div>

                  {/* Vehicle Card with Image */}
                  {selectedVehicle && (() => {
                    const { number: ticketPlateNum, province: ticketPlateProv } = splitPlate(selectedVehicle.plate);
                    return (
                    <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white sm:flex-row sm:items-stretch">
                      <div className="relative grid h-24 w-full shrink-0 place-items-center bg-gradient-to-br from-slate-100 via-slate-50 to-white px-2 sm:h-auto sm:w-36 sm:self-stretch">
                        <span className="absolute bottom-3.5 left-16 z-30 inline-flex min-w-[64px] flex-col items-center justify-center rounded-[4px] border-[1.5px] border-[#343a40] bg-[linear-gradient(180deg,#ffffff_0%,#fdfdfd_20%,#f5f6f7_52%,#edf0f3_80%,#dce1e6_100%)] px-1.5 py-0.5 leading-none shadow-[0_1px_2px_rgba(0,0,0,0.20),0_4px_8px_rgba(0,0,0,0.10),inset_0_1px_1px_rgba(255,255,255,1),inset_0_-1px_2px_rgba(100,110,120,0.16)] sm:bottom-4 sm:left-2">
                          <span className="text-[10.5px] font-extrabold tracking-wide text-[#111827]">
                            {ticketPlateNum}
                          </span>
                          <span className="mt-[1px] text-[7.5px] font-semibold text-[#374151]">
                            {ticketPlateProv}
                          </span>
                        </span>
                        <img
                          src={resolveVehicleImage(selectedVehicle.image)}
                          alt={selectedVehicle.name}
                          className="relative z-20 h-20 w-auto object-contain drop-shadow-sm"
                        />
                      </div>
                      <div className="min-w-0 flex-1 border-t border-slate-100 p-3 sm:border-t-0 sm:border-l">
                        <div className="text-[11px] text-muted-foreground">รุ่นรถ</div>
                        <div className="truncate text-sm font-bold text-slate-900">
                          {selectedVehicle.name}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex min-w-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-slate-700">
                            <Coins className="size-3 shrink-0 text-slate-400" />
                            <span className="truncate">Cost Center: {costCenter}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                    );
                  })()}

                  {/* Origin -> Destination */}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 px-1 pt-0.5 sm:gap-4 sm:px-4">
                    <div className="min-w-0 justify-self-center text-center">
                      <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <MapPin className="size-3.5 shrink-0 text-slate-400" />
                        <span>ต้นทาง</span>
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-slate-900">สำนักงานใหญ่</div>
                    </div>
                    <div className="mt-2.5 flex items-center px-2">
                      <span className="size-1.5 rounded-full bg-slate-300" />
                      <span className="w-10 border-t border-slate-300 sm:w-20" />
                      <span className="size-1.5 rounded-full bg-slate-300" />
                    </div>
                    <div className="min-w-0 justify-self-center text-center">
                      <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <MapPin className="size-3.5 shrink-0 text-slate-400" />
                        <span>ปลายทาง</span>
                      </div>
                      <div className="mt-0.5 text-sm font-bold break-words text-slate-900">
                        {province} · {destination}
                      </div>
                    </div>
                  </div>

                  {/* Parking Spot */}
                  <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-slate-500 text-[10px] font-bold text-white">
                      P
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="whitespace-nowrap text-slate-600">จุดจอด</div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        {(() => {
                          const raw = (selectedVehicle?.parkingSpot || "").trim();
                          if (!raw) return "—";
                          const parts = raw.split(/\s*·\s*/).filter(Boolean);
                          if (parts.length > 1) {
                            return (
                              <>
                                <div>{parts[0]}</div>
                                <div className="font-medium text-slate-700">{parts.slice(1).join(" · ")}</div>
                              </>
                            );
                          }
                          const m = raw.match(/^(จอด(?:รถ)?ฝั่ง[^\s]+)\s+(.+)$/);
                          if (m) {
                            return (
                              <>
                                <div>{m[1]}</div>
                                <div className="font-medium text-slate-700">{m[2]}</div>
                              </>
                            );
                          }
                          return raw;
                        })()}
                      </div>
                    </div>
                  </div>

                  {/* Approver */}
                  {approverUser.trim() && (
                    <div className="pt-0.5">
                      <div className="text-[11px] text-muted-foreground">ผู้อนุมัติ</div>
                      <div className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        <span>{approverUser.trim()}</span>
                        <UserCheck className="size-4 shrink-0 text-emerald-500" />
                      </div>
                    </div>
                  )}

                  {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
                  <div className="relative mt-2 border-t border-dashed border-slate-200 pt-3.5">
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setConfirmOpen(false)}
                        className="h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        disabled={submitting || !canSubmit}
                        onClick={handleConfirmSubmit}
                        className="h-11 rounded-lg border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-6 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition hover:brightness-110 active:translate-y-[1px] disabled:opacity-50"
                      >
                        {submitting ? "กำลังบันทึก..." : "ยืนยัน"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center">
                <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-4 ring-emerald-100 animate-in zoom-in-75 duration-300">
                  <svg className="h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </div>
                <h3 className="text-lg font-bold text-foreground">
                  ส่งคำขอรออนุมัติแล้ว
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {requiresAdminApproval
                    ? `จองต่อเนื่อง ${consecutiveStreakDays} วัน (เกิน ${maxAutoApproveDays} วัน) กำลังรอแอดมินอนุมัติ...`
                    : `จองต่อเนื่องไม่เกิน ${maxAutoApproveDays} วัน พร้อมรับรถได้ทันที กำลังพากลับหน้ารายการจอง...`}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {mapVehicle && (() => {
        const zone = SEARCH_PARKING_ZONES[mapVehicle.id] || SEARCH_PARKING_ZONES.v1;
        const startX = 45 * 1.8;
        const startY = 32;
        const endX = zone.x * 1.8;
        const endY = zone.y;
        const ctrlX = (startX + endX) / 2;
        const ctrlY = (startY + endY) / 2 - 6;
        const routePath = `M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`;
        return (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4">
            <div className="relative flex h-[calc(100dvh-2rem)] max-h-[820px] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl lg:h-[calc(100dvh-3rem)] lg:max-w-6xl">
              <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-foreground">
                    แผนที่จุดจอดรถ
                    <span className="block text-sm font-semibold text-foreground/90">{mapVehicle.name}</span>
                  </h3>
                  <p className="text-xs text-muted-foreground">{zone.label} · ทะเบียน {mapVehicle.plate}</p>
                </div>
                <button
                  type="button"
                  aria-label="ปิดแผนที่"
                  onClick={() => setMapVehicle(null)}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full border bg-slate-50 text-slate-600 hover:bg-slate-100"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="relative min-h-0 flex-1 overflow-hidden">
                <ParkingMap3D
                  initialSpotId={
                    mapVehicle.parkingSpot.toLowerCase().includes("riverside") || mapVehicle.id === "v4"
                      ? "rv-cctc"
                      : mapVehicle.parkingSpot.includes("พยาบาล") || mapVehicle.id === "v3"
                        ? "nurse"
                        : mapVehicle.parkingSpot.includes("อาคาร 2") || mapVehicle.id === "v2"
                          ? "bldg2"
                          : mapVehicle.parkingSpot.includes("ช่อง 3")
                            ? "slot3"
                            : "bldg1"
                  }
                  navigating={navigating}
                />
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
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
