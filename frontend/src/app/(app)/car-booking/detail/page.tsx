"use client";

import Link from "next/link";
import { appPath } from "@/lib/app-path";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, Camera, MapPin } from "lucide-react";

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
  notApproved: "ไม่อนุมัติ",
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
            {STATUS_LABELS[booking.state] || booking.state}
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

      {/* สถานะรอรับรถ: แผนที่จุดจอด */}
      {booking.state === "waitingPickup" && (
        <section className="rounded-2xl border bg-card p-5 shadow-xs">
          <h2 className="text-base font-bold">สถานที่จอดรถ (จุดรับรถ)</h2>
          <p className="mt-1 text-sm text-muted-foreground">ลานจอดรถส่วนกลาง อาคารสำนักงานใหญ่ (โซน A · ช่องจอด A-04 ใกล้ประตูทางออกทิศเหนือ)</p>
          <img src={appPath("/brand/cpac-map.png")} alt="แผนที่มุมสูงจุดจอดรถ" className="my-3 max-h-56 w-full rounded-xl border object-cover" />
          <div className="flex flex-wrap gap-2">
            <a href="https://maps.google.com/?q=13.8058,100.5229" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-lg border bg-card px-3.5 text-sm font-semibold">เปิดใน Google Maps</a>
            <a href="https://maps.apple.com/?ll=13.8058,100.5229" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center rounded-lg border bg-card px-3.5 text-sm font-semibold">เปิดใน Apple Maps</a>
          </div>
        </section>
      )}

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
              setTimeout(() => router.push("/car-booking"), 1200);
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
