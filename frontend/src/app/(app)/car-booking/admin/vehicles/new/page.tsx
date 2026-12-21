"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowLeft, CarFront, ImagePlus, Trash2 } from "lucide-react";
import {
  type AdminVehicle,
  type VehicleCategory,
  VEHICLE_CATEGORY_OPTIONS,
  VEHICLE_COMPANY_OPTIONS,
  loadAdminVehicles,
  readFileAsDataUrl,
  saveAdminVehicles,
} from "../storage";
import { AnimatedDropdown } from "../dropdown";

export default function AdminNewVehiclePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [code, setCode] = useState("");
  const [model, setModel] = useState("");
  const [category, setCategory] = useState<VehicleCategory>("Sedan");
  const [type, setType] = useState("เก๋ง");
  const [company, setCompany] = useState<string>("All");
  const [seats, setSeats] = useState("5");
  const [pickupLocation, setPickupLocation] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageName, setImageName] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("กรุณาเลือกไฟล์รูปภาพเท่านั้น (PNG, JPG, WebP)");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setImageUrl(dataUrl);
      setImageName(file.name);
      setError("");
    } catch {
      setError("ไม่สามารถอ่านไฟล์รูปภาพได้ กรุณาลองใหม่");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = code.trim();
    const trimmedModel = model.trim();
    const parsedSeats = Number(seats);

    if (!trimmedCode) {
      setError("กรุณากรอกรหัสรถ (ทะเบียน)");
      return;
    }
    if (!trimmedModel) {
      setError("กรุณากรอกรุ่น/ยี่ห้อรถ");
      return;
    }
    if (!Number.isFinite(parsedSeats) || parsedSeats < 1) {
      setError("กรุณากรอกจำนวนที่นั่งให้ถูกต้อง");
      return;
    }
    if (!imageUrl) {
      setError("กรุณาแนบรูปรถอย่างน้อย 1 รูป");
      return;
    }

    setSubmitting(true);
    const existing = loadAdminVehicles();
    const nextVehicle: AdminVehicle = {
      id: `v-${Date.now()}`,
      code: trimmedCode,
      model: trimmedModel,
      category,
      type: type.trim() || "เก๋ง",
      seats: parsedSeats,
      company,
      status: "active",
      pickupLocation:
        pickupLocation.trim() || "อาคาร 1 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959",
      imageUrl,
    };

    saveAdminVehicles([nextVehicle, ...existing]);
    router.push("/car-booking/admin/vehicles");
  };

  return (
    <div className="w-full px-4 pt-3 pb-24 lg:pt-4 lg:pb-12">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/car-booking/admin/vehicles"
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" />
          กลับหน้ารายการรถ
        </Link>

        <section className="rounded-2xl border bg-card p-5 shadow-xs lg:p-6">
          <div className="mb-5 flex items-center gap-3 border-b pb-4">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <CarFront className="size-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">เพิ่มรถใหม่</h1>
              <p className="text-xs text-muted-foreground">
                กรอกข้อมูลรถส่วนกลางและแนบรูปรถเพื่อเพิ่มเข้าสู่ระบบ
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">
                  รหัสรถ (ทะเบียน) <span className="text-red-500">*</span>
                </span>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="เช่น กข-1234"
                  className="h-11 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">
                  รุ่น/ยี่ห้อ <span className="text-red-500">*</span>
                </span>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="เช่น TOYOTA VIOS"
                  className="h-11 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                />
              </label>

              <div className="block space-y-1.5">
                <span className="block text-sm font-medium text-foreground">
                  หมวดหมู่รถ <span className="text-red-500">*</span>
                </span>
                <AnimatedDropdown
                  value={category}
                  onChange={(val) => setCategory(val as VehicleCategory)}
                  options={VEHICLE_CATEGORY_OPTIONS}
                  heightClass="h-11"
                  roundedClass="rounded-lg"
                />
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">ประเภทรถ</span>
                <input
                  type="text"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  placeholder="เช่น เก๋ง, กระบะ, รถตู้"
                  className="h-11 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                />
              </label>

              <div className="block space-y-1.5">
                <span className="block text-sm font-medium text-foreground">
                  บริษัท <span className="text-red-500">*</span>
                </span>
                <AnimatedDropdown
                  value={company}
                  onChange={setCompany}
                  options={VEHICLE_COMPANY_OPTIONS.map((c) => ({ value: c, label: c }))}
                  heightClass="h-11"
                  roundedClass="rounded-lg"
                />
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">
                  จำนวนที่นั่ง <span className="text-red-500">*</span>
                </span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={seats}
                  onChange={(e) => setSeats(e.target.value)}
                  className="h-11 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-foreground">สถานที่รับรถ-คืนรถ</span>
              <input
                type="text"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                placeholder="เช่น อาคาร 1 / คุณอนันตพร ส. / 063-485-1959"
                className="h-11 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
              />
            </label>

            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-foreground">
                รูปรถ <span className="text-red-500">*</span>
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="hidden"
              />

              {imageUrl ? (
                <div className="relative overflow-hidden rounded-xl border bg-slate-50 p-3">
                  <img
                    src={imageUrl}
                    alt="ตัวอย่างรูปรถ"
                    className="mx-auto max-h-56 w-auto rounded-lg object-contain"
                  />
                  <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="truncate">{imageName || "แนบรูปรถแล้ว"}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border bg-white px-2.5 py-1.5 font-medium text-foreground hover:bg-slate-100"
                      >
                        เปลี่ยนรูป
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImageUrl("");
                          setImageName("");
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 font-medium text-red-600 hover:bg-red-100"
                      >
                        <Trash2 className="size-3.5" />
                        ลบรูป
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center transition hover:border-primary hover:bg-primary/5"
                >
                  <div className="flex size-11 items-center justify-center rounded-full bg-white text-primary shadow-xs">
                    <ImagePlus className="size-5" />
                  </div>
                  <div className="text-sm font-semibold text-foreground">คลิกเพื่อแนบรูปรถ</div>
                  <div className="text-xs text-muted-foreground">
                    รองรับไฟล์ PNG, JPG, WebP
                  </div>
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t pt-4">
              <Link
                href="/car-booking/admin/vehicles"
                className="inline-flex h-10 items-center justify-center rounded-lg border bg-white px-4 text-sm font-medium text-foreground hover:bg-slate-50"
              >
                ยกเลิก
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-primary/90 disabled:opacity-60"
              >
                {submitting ? "กำลังบันทึก..." : "เพิ่มรถ"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
