"use client";

import Link from "next/link";
import { appPath } from "@/lib/app-path";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, CarFront, Check, ChevronDown, ChevronLeft, ChevronRight, MapPin, Car } from "lucide-react";
import { Navigation, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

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

const VEHICLES = [
  { id: "v1", name: "Toyota Corolla Altis 1.6 G", plate: "กข 1234 กรุงเทพฯ", meta: "5 ที่นั่ง · Sedan", parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ โซน A", status: "available" as const, image: "/brand/Toyota%20Corolla%20Altis%201.6%20G.webp" },
  { id: "v2", name: "Toyota Vios 1.5 Entry AT", plate: "กข 5678 กรุงเทพฯ", meta: "5 ที่นั่ง · Sedan", parkingSpot: "จอดฝั่งอาคารสำนักงานใหญ่ โซน B", status: "available" as const, image: "/brand/Gemini_Generated_Image_qv5wu8qv5wu8qv5w.png" },
  { id: "v3", name: "Toyota Yaris 1.2", plate: "3ขค 9012 กรุงเทพฯ", meta: "5 ที่นั่ง · Sedan", parkingSpot: "จอดฝั่งอาคาร 2 โซน C", status: "available" as const, image: "/brand/Toyota%20Yaris%201.2%20.png" },
  { id: "v4", name: "Toyota Hilux Revo 2.4 Entry", plate: "ขค 5678 กรุงเทพฯ", meta: "4 ที่นั่ง · Pickup", parkingSpot: "จอดฝั่งลานจอดด้านข้าง โซน D", status: "pending" as const, image: "/brand/Toyota%20Hilux%20Revo%202.4%20Entry.webp" },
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
  onChange,
}: {
  value: string;
  options: DropdownOption[];
  placeholder: string;
  disabled?: boolean;
  onChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(0);
  const selected = options.find((o) => o.value === value);
  const itemHeight = 42;
  const maxVisibleHeight = Math.min(options.length * itemHeight + 16, 260);

  return (
    <div className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-sm font-normal text-foreground transition-all duration-300 focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 disabled:opacity-70"      >
        <span className="inline-flex min-w-0 items-center gap-2 truncate">
          <MapPin className="size-4 shrink-0 text-muted-foreground" />
          <span className={selected ? "truncate text-foreground" : "truncate text-muted-foreground"}>
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-300"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>

      <div
        className={`absolute top-full right-0 left-0 z-40 overflow-hidden transition-[max-height,opacity] duration-300 ease-out ${open ? "pointer-events-auto" : "pointer-events-none"}`}
        style={{
          maxHeight: open ? `${maxVisibleHeight}px` : "0px",
          opacity: open ? 1 : 0,
        }}
      >
        <div className="relative mt-2 max-h-60 overflow-y-auto rounded-xl border bg-white p-1.5 shadow-lg">
          <ul className="relative list-none">
            {options.map((opt, idx) => (
              <li key={opt.value} className="relative z-10">
                <button
                  type="button"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onClick={() => {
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
  const me = useCurrentUser();
  return <CarBookingSearchForm key={me.id} me={me} />;
}

function CarBookingSearchForm({ me }: { me: Me }) {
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
  const [region, setRegion] = useState("");
  const [province, setProvince] = useState("");
  const [destination, setDestination] = useState("");
  const [details, setDetails] = useState("");
  const [approverUser, setApproverUser] = useState("");
  const [agreePolicy, setAgreePolicy] = useState(false);
  const [agreeMileage, setAgreeMileage] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [mapVehicle, setMapVehicle] = useState<(typeof VEHICLES)[number] | null>(null);
  const [mapZoom, setMapZoom] = useState(1);
  const [mapOffset, setMapOffset] = useState({ x: 0, y: 0 });
  const [mapDragging, setMapDragging] = useState(false);
  const [mapDragStart, setMapDragStart] = useState({ x: 0, y: 0 });
  const [navigating, setNavigating] = useState(false);

  const openParkingMap = (v: (typeof VEHICLES)[number]) => {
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
  const availableCount = selectedDate ? (selectedDate.getDate() % 3) + 1 : 3;
  const visibleVehicles = useMemo(() => {
    const avail = VEHICLES.filter((v) => v.status === "available").slice(0, availableCount);
    const pend = VEHICLES.filter((v) => v.status === "pending");
    return [...avail, ...pend];
  }, [availableCount]);
  const selectedVehicle = VEHICLES.find((v) => v.id === selectedVehicleId) || null;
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
    const approverEmail = approverUser.trim();
    const records = JSON.parse(localStorage.getItem("bambam.carBooking.bookings") || "[]");
    records.push({
      id: `booking-session-${Date.now()}`,
      createdAt: Date.now(),
      bookingNumber: `CB-2569-${String(Date.now()).slice(-6)}`,
      vehicle: selectedVehicle.name,
      plate: selectedVehicle.plate.split(" ").slice(0, 2).join(" "),
      vehicleProvince: selectedVehicle.plate.split(" ").slice(2).join(" "),
      period: `รับ ${formatThaiDateSlash(startDate)} ${startTime} · คืน ${formatThaiDateSlash(endDate)} ${endTime}`,
      state: "pendingApproval",
      requesterName: "กมล",
      requesterEmail: "kamon@scg.com",
      phone,
      province,
      destination,
      costCenter,
      extra: details || "—",
      approver: approverEmail,
    });
    localStorage.setItem("bambam.carBooking.bookings", JSON.stringify(records));
    sessionStorage.setItem("bambam.carBooking.bookings", JSON.stringify(records));
    setSubmittedSuccess(true);
    setTimeout(() => {
      setStartDate("");
      setStartTime("08:00");
      setEndDate("");
      setEndTime("17:00");
      setOpenPicker(null);
      setShowResults(false);
      setSelectedVehicleId(null);
      setPhone("");
      setCostCenter("");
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
          min-width: 92px;
          padding: 4px 9px 3px;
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
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
        <Link href="/" className="cursor-pointer">หน้าแรก</Link>
        <ChevronRight className="size-3.5" />
        <Link href="/car-booking" className="cursor-pointer">จองรถ</Link>
        <ChevronRight className="size-3.5" />
        <span>ค้นหารถ</span>
      </div>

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
            const count = (day % 3) + 1;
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
                {status === "available" && <span className="text-[11px] font-semibold leading-tight">{count} คัน</span>}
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
                  <p className="text-xs font-semibold text-primary">ระยะเวลาจอง: รวม {durationDays} วัน</p>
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
            <p className="text-sm font-semibold text-muted-foreground">พบรถว่าง {availableCount} คัน · รออนุมัติ 1 คัน</p>
          </div>
          <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-4 lg:overflow-visible">
            {visibleVehicles.map((v) => {
              const active = selectedVehicleId === v.id;
              const plateParts = v.plate.split(" ");
              const plateProvince = plateParts.length > 1 ? plateParts[plateParts.length - 1] : "";
              const plateNumber = plateParts.length > 1 ? plateParts.slice(0, -1).join(" ") : v.plate;
              return (
                <article
                  key={v.id}
                  className={`flex w-[82%] shrink-0 snap-start flex-col gap-3 z-10 rounded-2xl border-b border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] px-3.5 pt-3 pb-2 shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)] p-3.5 shadow-xs lg:w-auto ${active ? "" : ""}`}
                >
                  <div className="relative z-20 -mx-3.5 -mt-3.5 overflow-visible rounded-t-2xl border-b border-slate-300/85 bg-gradient-to-b from-slate-50 to-slate-100/80 px-3.5 pt-3 pb-2 shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)]">
                    <div className="relative flex h-24 items-center justify-between gap-2 sm:h-28">
                      <div className="license-plate shrink-0 z-30 mt-16">
                        <span className="plate-number">{plateNumber}</span>
                        <span className="plate-province">{plateProvince}</span>
                      </div>
                      <img src={appPath(v.image)} alt={v.name} className="relative z-20 -ml-16 mt-8 h-34 w-auto object-contain drop-shadow-sm sm:h-28" />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[15px] font-bold">{v.name}</h3>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full z-30 -mt-30 mr-3 px-2.5 py-0.5 text-xs font-semibold ${v.status === "available"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                          }`}
                      >                        {v.status === "available" ? "ว่าง" : "รออนุมัติ"}
                      </span>
                    </div>
                    <p className="mt-1 text-[13px] text-muted-foreground">{v.meta}</p>
                    <button
                      type="button"
                      onClick={() => openParkingMap(v)}
                      className="mt-1 inline-flex items-center gap-1 rounded-lg border border-slate-300/85 bg-gradient-to-t from-[#cfd7e3] via-[#e9eef5] to-white px-1.5 py-0.5 text-[12.5px] font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.08)] transition-all hover:border-slate-400 hover:brightness-[1.03] active:translate-y-[1px]"
                    >
                      <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
                      <span>จอดฝั่งอาคารสำนักงานใหญ่</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={v.status === "pending"}
                    onClick={() => {
                      if (v.status === "pending") return;
                      setSelectedVehicleId(v.id);
                      setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                    }}
                    className={`mt-auto h-11 w-full rounded-lg border text-sm font-semibold ${v.status === "pending"
                      ? "cursor-not-allowed bg-muted text-muted-foreground opacity-70"
                      : active
                        ? "border border-emerald-600 bg-gradient-to-b from-white via-emerald-50 to-emerald-100 px-3.5 text-xs font-semibold text-emerald-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_12px_rgba(5,150,105,0.12)] transition-all hover:brightness-95 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)]"
                        : "border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition-all hover:brightness-110 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)]"
                      }`}
                  >
                    {v.status === "pending" ? "รออนุมัติ (จองไม่ได้)" : active ? "เลือกคันนี้ ✓" : "จองรถคันนี้"}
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

          <div className="my-4 overflow-hidden rounded-2xl border border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] p-3.5 text-sm shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)]">
            {(() => {
              const parts = selectedVehicle.plate.split(" ");
              const prov = parts.length > 1 ? parts[parts.length - 1] : "";
              const num = parts.length > 1 ? parts.slice(0, -1).join(" ") : selectedVehicle.plate;
              return (
                <div className="relative flex h-24 items-center justify-between gap-2 sm:h-28">
                  <div className="license-plate shrink-0 z-30 mt-10">
                    <span className="plate-number">{num}</span>
                    <span className="plate-province">{prov}</span>
                  </div>
                  <img src={appPath(selectedVehicle.image)} alt={selectedVehicle.name} className="relative z-20 -ml-6 mt-6 h-32 w-auto object-contain drop-shadow-sm sm:h-28" />
                </div>
              );
            })()}
            <div className="mt-2 space-y-1">
              <div className="text-base font-bold text-foreground">{selectedVehicle.name}</div>
              <button
                type="button"
                onClick={() => openParkingMap(selectedVehicle)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300/85 bg-gradient-to-t from-[#cfd7e3] via-[#e9eef5] to-white px-1.5 py-0.5 text-[12.5px] font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.08)] transition-all hover:border-slate-400 hover:brightness-[1.03] active:translate-y-[1px]"
              >
                <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
                <span>จอดฝั่งอาคารสำนักงานใหญ่</span>
              </button>
              <div className="pt-1 text-muted-foreground">เวลารับรถ: {formatThaiDateSlash(startDate)} {startTime}</div>
              <div className="text-muted-foreground">เวลาคืนรถ: {formatThaiDateSlash(endDate)} {endTime}</div>
            </div>
          </div>

          {contact.status === "loading" && <p role="status" className="mb-3 text-sm text-muted-foreground">กำลังโหลดเบอร์โทรและ Cost Center...</p>}
          {(contact.status === "error" || contact.status === "forbidden") && (
            <div role="alert" className="mb-3 flex flex-wrap items-center gap-3 text-sm text-destructive">
              <span>{contact.message}</span>
              {contact.status === "error" && <button type="button" onClick={contact.retry} className="h-11 rounded-lg border px-3 font-semibold">ลองใหม่</button>}
            </div>
          )}
          {contact.status === "ready" && !contact.data.canSavePhone && (
            <p role="status" className="mb-3 text-sm text-muted-foreground">โหมดอ่านอย่างเดียว ดูข้อมูลได้ แต่ยังบันทึกเบอร์โทรและส่งคำขอไม่ได้</p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!agreePolicy || !agreeMileage || !canSubmit) return;
              setSubmittedSuccess(false);
              setSubmitError("");
              setConfirmOpen(true);
            }}
            className="grid gap-3 lg:grid-cols-2"
          >
            <label className="grid gap-1 text-sm font-semibold">
              <span>เบอร์โทรศัพท์ติดต่อ <span className="text-destructive">*</span></span>
              <input required type="tel" autoComplete="tel" maxLength={100} value={phone} onChange={(e) => setPhoneInput(e.target.value)} placeholder="081-xxx-xxxx" className="h-11 rounded-lg border bg-white px-3 font-normal" />
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              <span>Cost Center <span className="text-destructive">*</span></span>
              <input required maxLength={100} value={costCenter} onChange={(e) => setCostCenterInput(e.target.value)} placeholder="ระบุ Cost Center" className="h-11 rounded-lg border bg-white px-3 font-normal" />
            </label>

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
              <span>ผู้อนุมัติ <span className="text-destructive">*</span></span>
              <input
                required
                list="approver-suggestions"
                value={approverUser}
                onChange={(e) => setApproverUser(e.target.value)}
                placeholder="พิมพ์อีเมลผู้อนุมัติ หรือเลือกจากรายการ"
                className="h-11 w-full rounded-lg border bg-white px-3 font-normal outline-none focus:border-primary"
              />
              <datalist id="approver-suggestions">
                <option value="somchai.k@scg.com" />
                <option value="niran.p@scg.com" />
                <option value="wanida.s@scg.com" />
              </datalist>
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
                disabled={!agreePolicy || !agreeMileage || !region || !province || !approverUser.trim()}
                className="h-11 rounded-lg px-5 text-sm font-semibold text-white border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-3.5 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition-all hover:brightness-110 active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                ยืนยันส่งคำขอ
              </button>
            </div>
          </form>
        </section>
      )}

      {confirmOpen && (
        <div role="dialog" aria-modal="true" aria-label="ยืนยันการจองรถ" className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4">
          <div className="w-full max-w-lg rounded-2xl border bg-white p-5 shadow-xl">
            {!submittedSuccess ? (
              <div className="overflow-hidden rounded-2xl border bg-white">
                <div className="flex items-center justify-between bg-primary px-4 py-3 text-white">
                  <div className="flex items-center gap-2 font-bold">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-primary">
                      <CarFront className="size-4" />
                    </span>
                    <span>BAMBAM</span>
                  </div>
                  <span className="text-xs font-semibold tracking-wider uppercase opacity-90">Ticket</span>
                </div>

                <div className="p-4">
                  <div className="text-xs text-muted-foreground">ผู้จอง</div>
                  <div className="text-base font-bold text-foreground">{me.name} · {phone}</div>

                  <div className="my-3 grid grid-cols-[1fr_auto_1fr] items-start gap-2 rounded-xl bg-muted/40 p-3 text-center">
                    <div>
                      <div className="text-[11px] text-muted-foreground">รับรถ</div>
                      <div className="text-sm font-bold text-primary">{formatThaiDateSlash(startDate)}</div>
                      <div className="text-xs font-semibold text-foreground">{startTime}</div>
                    </div>
                    <div className="flex flex-col items-center pt-1">
                      <Car className="size-5 text-primary" />
                      <div className="mt-0.5 text-sm font-bold text-primary">→</div>
                      <div className="text-[11px] font-semibold text-muted-foreground">{durationDays} วัน</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted-foreground">คืนรถ</div>
                      <div className="text-sm font-bold text-primary">{formatThaiDateSlash(endDate)}</div>
                      <div className="text-xs font-semibold text-foreground">{endTime}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                    <div><div className="text-muted-foreground">รุ่นรถ</div><div className="font-semibold">{selectedVehicle?.name}</div></div>
                    <div><div className="text-muted-foreground">ทะเบียน</div><div className="font-semibold">{selectedVehicle?.plate}</div></div>
                    <div><div className="text-muted-foreground">Cost Center</div><div className="font-semibold">{costCenter}</div></div>
                    <div><div className="text-muted-foreground">ต้นทาง</div><div className="font-semibold">สำนักงานใหญ่</div></div>
                    <div className="col-span-1 sm:col-span-2"><div className="text-muted-foreground">ปลายทาง</div><div className="font-semibold">{province} · {destination}</div></div>
                    <div className="col-span-2 sm:col-span-3"><div className="text-muted-foreground">จุดจอด</div><div className="font-semibold">{selectedVehicle?.parkingSpot}</div></div>
                    <div className="col-span-2 sm:col-span-3"><div className="text-muted-foreground">ผู้อนุมัติ</div><div className="font-semibold">{approverUser.trim()}</div></div>
                  </div>

                  {submitError && <p role="alert" className="mt-3 text-sm text-destructive">{submitError}</p>}
                  <div className="mt-4 flex justify-end gap-2 border-t border-dashed pt-3">
                    <button type="button" disabled={submitting} onClick={() => setConfirmOpen(false)} className="h-11 rounded-lg border px-4 text-sm font-semibold disabled:opacity-50">ยกเลิก</button>
                    <button type="button" disabled={submitting || !canSubmit} onClick={handleConfirmSubmit} className="h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-white disabled:opacity-50">{submitting ? "กำลังบันทึก..." : "ยืนยัน"}</button>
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
                <h3 className="text-lg font-bold text-foreground">ส่งคำขอจองรถแล้ว</h3>
                <p className="mt-1 text-sm text-muted-foreground">กำลังพากลับไปหน้ารายการจองของฉัน...</p>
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
            <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b px-4 py-3">
                <div>
                  <h3 className="text-base font-bold text-foreground">แผนที่จุดจอดรถ · {mapVehicle.name}</h3>
                  <p className="text-xs text-muted-foreground">{zone.label} · ทะเบียน {mapVehicle.plate}</p>
                </div>
                <button
                  type="button"
                  aria-label="ปิดแผนที่"
                  onClick={() => setMapVehicle(null)}
                  className="grid h-8 w-8 place-items-center rounded-full border bg-slate-50 text-slate-600 hover:bg-slate-100"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div
                className="relative h-80 w-full touch-none cursor-grab overflow-hidden bg-slate-100 select-none active:cursor-grabbing sm:h-96"
                onPointerDown={(e) => {
                  setMapDragging(true);
                  setMapDragStart({ x: e.clientX - mapOffset.x, y: e.clientY - mapOffset.y });
                }}
                onPointerMove={(e) => {
                  if (!mapDragging) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const contentW = Math.max(rect.width, window.innerWidth < 640 ? 520 : rect.width);
                  const minX = Math.min(0, rect.width - contentW * mapZoom);
                  const minY = Math.min(0, rect.height - rect.height * mapZoom);
                  const nextX = Math.min(0, Math.max(minX, e.clientX - mapDragStart.x));
                  const nextY = Math.min(0, Math.max(minY, e.clientY - mapDragStart.y));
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
                  className="relative h-full w-[520px] max-w-none transition-transform duration-75 sm:w-full"
                  style={{
                    transform: `translate(${mapOffset.x}px, ${mapOffset.y}px) scale(${mapZoom})`,
                    transformOrigin: "top left",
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
