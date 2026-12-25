"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CarFront,
  Eye,
  ImagePlus,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  type AdminVehicle,
  type VehicleCategory,
  VEHICLE_CATEGORY_OPTIONS,
  VEHICLE_COMPANY_OPTIONS,
  loadAdminVehicles,
  readFileAsDataUrl,
  resolveVehicleImage,
  saveAdminVehicles,
} from "./storage";
import { AnimatedDropdown } from "./dropdown";
import { ParkingMap3D } from "../../_components/parking-map-3d";

export default function AdminVehiclesPage() {
  const [vehicles, setVehicles] = useState<AdminVehicle[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [companyFilter, setCompanyFilter] = useState<string>("");
  const [showInactive, setShowInactive] = useState(true);

  const [viewingVehicle, setViewingVehicle] = useState<AdminVehicle | null>(null);
  const [editingVehicle, setEditingVehicle] = useState<AdminVehicle | null>(null);
  const [deletingVehicle, setDeletingVehicle] = useState<AdminVehicle | null>(null);
  const [mapVehicle, setMapVehicle] = useState<AdminVehicle | null>(null);
  const [navigating, setNavigating] = useState(false);

  const openParkingMap = (v: AdminVehicle) => {
    const open = () => {
      setMapVehicle(v);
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

  const getInitialSpotId = (v: AdminVehicle) => {
    const loc = v.pickupLocation.toLowerCase();
    if (loc.includes("riverside") || loc.includes("cctc")) return "rv-cctc";
    if (loc.includes("พยาบาล")) return "nurse";
    if (loc.includes("อาคาร 2")) return "bldg2";
    return "bldg1";
  };

  // Edit form state
  const editFileInputRef = useRef<HTMLInputElement | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editModel, setEditModel] = useState("");
  const [editCategory, setEditCategory] = useState<VehicleCategory>("Sedan");
  const [editType, setEditType] = useState("");
  const [editCompany, setEditCompany] = useState("All");
  const [editSeats, setEditSeats] = useState("5");
  const [editPickupLocation, setEditPickupLocation] = useState("");
  const [editImageUrl, setEditImageUrl] = useState("");
  const [editError, setEditError] = useState("");

  useEffect(() => {
    setVehicles(loadAdminVehicles());
    setHydrated(true);
  }, []);

  const refreshList = () => {
    setVehicles(loadAdminVehicles());
  };

  const updateVehicles = (updater: (prev: AdminVehicle[]) => AdminVehicle[]) => {
    setVehicles((prev) => {
      const next = updater(prev);
      saveAdminVehicles(next);
      return next;
    });
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (!showInactive && v.status === "inactive") return false;
      if (categoryFilter && categoryFilter !== "all" && v.category !== categoryFilter) return false;
      if (companyFilter && companyFilter !== "all" && v.company !== companyFilter) return false;
      if (q) {
        const hay = `${v.code} ${v.model} ${v.category} ${v.type} ${v.company} ${v.pickupLocation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vehicles, query, categoryFilter, companyFilter, showInactive]);

  const toggleStatus = (vehicle: AdminVehicle) => {
    const nextStatus = vehicle.status === "active" ? "inactive" : "active";
    updateVehicles((prev) =>
      prev.map((v) => (v.id === vehicle.id ? { ...v, status: nextStatus } : v)),
    );
    setViewingVehicle((cur) => (cur && cur.id === vehicle.id ? { ...cur, status: nextStatus } : cur));
  };

  const openEditDialog = (vehicle: AdminVehicle) => {
    setEditingVehicle(vehicle);
    setEditCode(vehicle.code);
    setEditModel(vehicle.model);
    setEditCategory(vehicle.category);
    setEditType(vehicle.type);
    setEditCompany(vehicle.company);
    setEditSeats(String(vehicle.seats));
    setEditPickupLocation(vehicle.pickupLocation);
    setEditImageUrl(vehicle.imageUrl);
    setEditError("");
  };

  const handleEditImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setEditError("กรุณาเลือกไฟล์รูปภาพเท่านั้น");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setEditImageUrl(dataUrl);
      setEditError("");
    } catch {
      setEditError("ไม่สามารถอ่านไฟล์รูปภาพได้");
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    const trimmedCode = editCode.trim();
    const trimmedModel = editModel.trim();
    const parsedSeats = Number(editSeats);

    if (!trimmedCode || !trimmedModel) {
      setEditError("กรุณากรอกรหัสรถและรุ่น/ยี่ห้อให้ครบถ้วน");
      return;
    }
    if (!Number.isFinite(parsedSeats) || parsedSeats < 1) {
      setEditError("กรุณากรอกจำนวนที่นั่งให้ถูกต้อง");
      return;
    }

    const updated: AdminVehicle = {
      ...editingVehicle,
      code: trimmedCode,
      model: trimmedModel,
      category: editCategory,
      type: editType.trim() || "เก๋ง",
      company: editCompany,
      seats: parsedSeats,
      pickupLocation: editPickupLocation.trim() || editingVehicle.pickupLocation,
      imageUrl: editImageUrl || editingVehicle.imageUrl,
    };

    updateVehicles((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
    setEditingVehicle(null);
  };

  const confirmDelete = () => {
    if (!deletingVehicle) return;
    updateVehicles((prev) => prev.filter((v) => v.id !== deletingVehicle.id));
    if (viewingVehicle?.id === deletingVehicle.id) setViewingVehicle(null);
    setDeletingVehicle(null);
  };

  const activeCount = vehicles.filter((v) => v.status === "active").length;
  const inactiveCount = vehicles.length - activeCount;

  return (
    <div className="w-full px-4 pt-3 pb-24 lg:pt-4 lg:pb-12">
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
          line-height: 1.1;
          letter-spacing: 0.02em;
        }
        .plate-province {
          position: relative;
          z-index: 1;
          color: #374151;
          font-size: 10px;
          font-weight: 600;
          line-height: 1.15;
          margin-top: 1px;
        }
      `}</style>
      <div className="w-full">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/car-booking"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="size-4" />
            กลับหน้าจองรถ
          </Link>
        </div>

        <section className="rounded-2xl border bg-card p-4 shadow-xs lg:p-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-bold text-foreground">จัดการรถ</h1>
              <span className="inline-grid h-6 min-w-6 place-items-center rounded-full bg-secondary px-2 text-[13px] font-bold text-primary">
                {visible.length}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={refreshList}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border bg-white px-3.5 text-sm font-medium text-foreground transition hover:bg-slate-50"
              >
                <RefreshCw className="size-4" />
                รีเฟรช
              </button>
              <Link
                href="/car-booking/admin/vehicles/new"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#1d33d8] bg-gradient-to-b from-[#465eff] via-[#2741fa] to-[#1a30d6] px-4 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_4px_12px_rgba(39,65,250,0.35)] transition hover:brightness-110 active:translate-y-[1px]"
              >
                <Plus className="size-4" />
                เพิ่มรถใหม่
              </Link>
            </div>
          </div>

          {/* Filter bar (Page 5) */}
          <div className="mt-4 flex flex-col gap-2.5 lg:grid lg:grid-cols-4">
            {/* Mobile row 1: Search (left) + Show inactive (right) */}
            <div className="flex items-center gap-2 lg:contents">
              <div className="relative min-w-0 flex-1 lg:order-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ค้นหารหัสรถ/รุ่น..."
                  className="h-10 w-full rounded-xl border bg-[#f1f3f6] pr-3 pl-9 text-sm outline-none focus:border-primary"
                />
              </div>

              <label className="flex h-10 shrink-0 cursor-pointer items-center justify-between gap-2 rounded-xl border bg-slate-50/70 px-3 text-xs sm:text-sm lg:order-4">
                <span className="whitespace-nowrap text-foreground">แสดงที่ปิดใช้งาน</span>
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  className="size-4 accent-primary"
                />
              </label>
            </div>

            {/* Mobile row 2: Category (left) + Company (right) */}
            <div className="grid grid-cols-2 gap-2 lg:contents">
              <div className="lg:order-2">
                <AnimatedDropdown
                  value={categoryFilter}
                  placeholder="หมวดหมู่"
                  onChange={(val) => setCategoryFilter(val || "all")}
                  options={[
                    { value: "all", label: "ทั้งหมด" },
                    ...VEHICLE_CATEGORY_OPTIONS,
                  ]}
                />
              </div>

              <div className="lg:order-3">
                <AnimatedDropdown
                  value={companyFilter}
                  placeholder="บริษัท"
                  onChange={(val) => setCompanyFilter(val || "all")}
                  options={[
                    { value: "all", label: "ทั้งหมด" },
                    ...VEHICLE_COMPANY_OPTIONS.filter((c) => c !== "All").map((c) => ({
                      value: c,
                      label: c,
                    })),
                  ]}
                />
              </div>
            </div>
          </div>

          {/* Content */}
          {!hydrated ? (
            <div className="py-12 text-center text-sm text-muted-foreground">กำลังโหลดรายการรถ...</div>
          ) : visible.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed py-12 text-center">
              <p className="text-sm font-medium text-foreground">ไม่พบรายการรถที่ตรงกับเงื่อนไข</p>
              <p className="mt-1 text-xs text-muted-foreground">
                ลองเปลี่ยนคำค้นหา ตัวกรอง หรือกดเพิ่มรถใหม่
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="mt-4 hidden overflow-x-auto lg:-mx-6 lg:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-muted/60 text-xs font-semibold text-muted-foreground">
                    <tr className="border-y border-border">
                      <th className="py-3 pr-3.5 pl-6">รหัสรถ</th>
                      <th className="px-3.5 py-3">รุ่น/ยี่ห้อ</th>
                      <th className="px-3.5 py-3">หมวดหมู่</th>
                      <th className="px-3.5 py-3">ประเภทรถ</th>
                      <th className="px-3.5 py-3 text-center">จำนวนที่นั่ง</th>
                      <th className="px-3.5 py-3">บริษัท</th>
                      <th className="px-3.5 py-3">สถานะ</th>
                      <th className="py-3 pr-6 pl-3.5 text-right">การจัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y bg-white">
                    {visible.map((v) => (
                      <tr key={v.id} className="transition hover:bg-slate-50/70">
                        <td className="py-3 pr-3.5 pl-6 font-semibold text-foreground whitespace-nowrap">
                          {v.code}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={resolveVehicleImage(v.imageUrl)}
                              alt={v.model}
                              className="h-9 w-14 shrink-0 rounded-md border bg-slate-50 object-contain p-0.5"
                            />
                            <span className="font-medium text-foreground">{v.model}</span>
                          </div>
                        </td>
                        <td className="px-3.5 py-3 text-muted-foreground">{v.category}</td>
                        <td className="px-3.5 py-3 text-muted-foreground">{v.type}</td>
                        <td className="px-3.5 py-3 text-center text-muted-foreground">{v.seats}</td>
                        <td className="px-3.5 py-3 text-muted-foreground">{v.company}</td>
                        <td className="px-3.5 py-3">
                          {v.status === "active" ? (
                            <span className="inline-flex items-center rounded-full border border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white px-2.5 py-0.5 text-xs font-medium text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]">
                              ใช้งานได้
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-slate-200/90 bg-gradient-to-t from-slate-200/80 via-slate-100/70 to-white px-2.5 py-0.5 text-xs font-medium text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.06)]">
                              ปิดใช้งาน
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-6 pl-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setViewingVehicle(v)}
                              title="ดูรายละเอียด"
                              className="inline-flex size-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-primary"
                            >
                              <Eye className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditDialog(v)}
                              title="แก้ไขรถ"
                              className="inline-flex size-8 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-amber-600"
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleStatus(v)}
                              title={v.status === "active" ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                              className={`inline-flex size-8 items-center justify-center rounded-lg transition hover:bg-slate-100 ${v.status === "active"
                                ? "text-emerald-600 hover:text-slate-600"
                                : "text-slate-400 hover:text-emerald-600"
                                }`}
                            >
                              <Power className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingVehicle(v)}
                              title="ลบรถ"
                              className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="mt-4 space-y-4 lg:hidden">
                {visible.map((v) => {
                  const normalizedCode = v.code
                    .trim()
                    .replace(/\s*(กรุงเทพมหานคร|กรุงเทพฯ|กรุงเทพ)\s*$/, " $1")
                    .trim();
                  const plateParts = normalizedCode.split(/\s+/).filter(Boolean);
                  const plateNumber =
                    plateParts.length > 1 ? plateParts.slice(0, -1).join(" ") : normalizedCode;
                  const plateProvince =
                    plateParts.length > 1 ? plateParts[plateParts.length - 1] : "กรุงเทพฯ";
                  const spotLabel = v.pickupLocation.split("/")[0]?.trim() || v.pickupLocation;

                  return (
                    <div
                      key={v.id}
                      className="overflow-hidden rounded-2xl border border-slate-300/85 bg-[linear-gradient(135deg,#d8e0ea_0%,#ffffff_28%,#e6ecf3_50%,#ffffff_74%,#cfd8e3_100%)] shadow-[inset_0_1px_1px_rgba(255,255,255,1),inset_0_-6px_14px_rgba(100,116,139,0.14),0_20px_25px_-5px_rgba(15,23,42,0.10)]"
                    >
                      {/* Top visual area: status badge + car image + license plate */}
                      <div className="relative bg-gradient-to-b from-white/95 via-white/80 to-slate-100/50 px-4 pt-2.5 pb-0">
                        <div className="flex justify-end">
                          {v.status === "active" ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-gradient-to-t from-emerald-100/90 via-emerald-50 to-white px-2.5 py-0.5 text-xs font-semibold text-emerald-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(4,120,87,0.06)]">
                              <span className="size-1.5 rounded-full bg-emerald-500" />
                              ใช้งานได้
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-gradient-to-t from-slate-200/80 via-slate-100/70 to-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.06)]">
                              <span className="size-1.5 rounded-full bg-slate-400" />
                              ปิดใช้งาน
                            </span>
                          )}
                        </div>

                        <div className="relative -mt-1 flex items-center justify-between gap-2">
                          <div className="license-plate z-30 mt-13 shrink-0">
                            <span className="plate-number">{plateNumber}</span>
                            <span className="plate-province">{plateProvince}</span>
                          </div>
                          <img
                            src={resolveVehicleImage(v.imageUrl)}
                            alt={v.model}
                            className="relative z-20 -ml-14 h-34 w-[80%] object-contain object-right drop-shadow-md"
                          />
                        </div>
                      </div>

                      {/* Bottom detail area */}
                      <div className="border-t border-white/80 px-4 pt-3.5 pb-3.5">
                        <h3 className="text-base font-bold text-slate-900">{v.model}</h3>

                        <button
                          type="button"
                          onClick={() => openParkingMap(v)}
                          className="group relative mt-1.5 inline-flex items-center gap-1 overflow-hidden rounded-lg border border-slate-300/85 bg-gradient-to-t from-[#cfd7e3] via-[#e9eef5] to-white px-1.5 py-0 text-[10px] font-semibold text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_1px_2px_rgba(15,23,42,0.08)] transition-all hover:border-slate-400 hover:brightness-[1.03] active:translate-y-[1px]"
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 -translate-x-[130%] skew-x-[-25deg] bg-gradient-to-r from-transparent via-white/75 to-transparent transition-transform duration-500 ease-in-out group-hover:translate-x-[130%]"
                          />
                          <MapPin className="relative z-10 size-3.5 shrink-0 text-muted-foreground" />
                          <span className="relative z-10">
                            {v.pickupLocation.toLowerCase().includes("riverside")
                              ? "จอดฝั่ง Riverside"
                              : "จอดฝั่งอาคารสำนักงานใหญ่"}
                          </span>
                        </button>

                        <p className="mt-2.5 text-xs font-medium text-slate-600">
                          {v.category} · {v.type} · {v.seats} ที่นั่ง · บริษัท {v.company}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-300/60 pt-3">
                          <button
                            type="button"
                            onClick={() => setViewingVehicle(v)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300/80 bg-white/90 px-2.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-white"
                          >
                            <Eye className="size-3.5" />
                            ดู
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDialog(v)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-200 bg-white/90 px-2.5 text-xs font-medium text-amber-700 shadow-2xs hover:bg-amber-50"
                          >
                            <Pencil className="size-3.5" />
                            แก้ไข
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleStatus(v)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-300/80 bg-white/90 px-2.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-white"
                          >
                            <Power className="size-3.5" />
                            {v.status === "active" ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingVehicle(v)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50/95 px-2.5 text-xs font-medium text-red-600 shadow-2xs hover:bg-red-100"
                          >
                            <Trash2 className="size-3.5" />
                            ลบ
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>

      {/* View Detail Modal (Page 5 #3) */}
      {viewingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <h2 className="text-base font-bold text-foreground">รายละเอียดรถ</h2>
              <button
                type="button"
                onClick={() => setViewingVehicle(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <div className="flex items-center justify-center rounded-xl border bg-slate-50 p-4">
                <img
                  src={resolveVehicleImage(viewingVehicle.imageUrl)}
                  alt={viewingVehicle.model}
                  className="max-h-44 w-auto object-contain"
                />
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">รหัสรถ / ทะเบียน</dt>
                  <dd className="font-semibold text-foreground">{viewingVehicle.code}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">รุ่น/ยี่ห้อ</dt>
                  <dd className="font-semibold text-foreground">{viewingVehicle.model}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">หมวดหมู่</dt>
                  <dd className="text-foreground">{viewingVehicle.category}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">ประเภทรถ</dt>
                  <dd className="text-foreground">{viewingVehicle.type}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">จำนวนที่นั่ง</dt>
                  <dd className="text-foreground">{viewingVehicle.seats} ที่นั่ง</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">บริษัท</dt>
                  <dd className="text-foreground">{viewingVehicle.company}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">สถานะ</dt>
                  <dd className="mt-0.5">
                    {viewingVehicle.status === "active" ? (
                      <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                        ใช้งานได้
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                        ปิดใช้งาน
                      </span>
                    )}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs text-muted-foreground">สถานที่รับรถ-คืนรถ</dt>
                  <dd className="text-foreground">{viewingVehicle.pickupLocation}</dd>
                </div>
              </dl>
            </div>
            <div className="flex items-center justify-end gap-2 border-t bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => toggleStatus(viewingVehicle)}
                className="inline-flex h-9 items-center rounded-lg border bg-white px-3.5 text-sm font-medium text-foreground hover:bg-slate-100"
              >
                {viewingVehicle.status === "active" ? "ปิดใช้งาน" : "เปิดใช้งาน"}
              </button>
              <button
                type="button"
                onClick={() => setViewingVehicle(null)}
                className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary/90"
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Vehicle Modal (Page 5 #4 — Pencil Icon) */}
      {editingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-3.5">
              <h2 className="text-base font-bold text-foreground">แก้ไขข้อมูลรถ</h2>
              <button
                type="button"
                onClick={() => setEditingVehicle(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 p-5">
              {editError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-sm text-red-700">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-foreground">รหัสรถ (ทะเบียน) *</span>
                  <input
                    type="text"
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-foreground">รุ่น/ยี่ห้อ *</span>
                  <input
                    type="text"
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                  />
                </label>

                <div className="block space-y-1">
                  <span className="block text-xs font-medium text-foreground">หมวดหมู่รถ *</span>
                  <AnimatedDropdown
                    value={editCategory}
                    onChange={(val) => setEditCategory(val as VehicleCategory)}
                    options={VEHICLE_CATEGORY_OPTIONS}
                    roundedClass="rounded-lg"
                  />
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-foreground">ประเภทรถ</span>
                  <input
                    type="text"
                    value={editType}
                    onChange={(e) => setEditType(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                  />
                </label>

                <div className="block space-y-1">
                  <span className="block text-xs font-medium text-foreground">บริษัท *</span>
                  <AnimatedDropdown
                    value={editCompany}
                    onChange={setEditCompany}
                    options={VEHICLE_COMPANY_OPTIONS.map((c) => ({ value: c, label: c }))}
                    roundedClass="rounded-lg"
                  />
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-foreground">จำนวนที่นั่ง *</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={editSeats}
                    onChange={(e) => setEditSeats(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-foreground">สถานที่รับรถ-คืนรถ</span>
                <input
                  type="text"
                  value={editPickupLocation}
                  onChange={(e) => setEditPickupLocation(e.target.value)}
                  className="h-10 w-full rounded-lg border bg-white px-3 text-sm outline-none focus:border-primary"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-foreground">รูปรถ</span>
                <input
                  ref={editFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleEditImageChange}
                  className="hidden"
                />
                <div className="flex items-center gap-3 rounded-xl border bg-slate-50 p-3">
                  <img
                    src={resolveVehicleImage(editImageUrl)}
                    alt={editModel}
                    className="h-16 w-24 shrink-0 rounded-lg border bg-white object-contain p-1"
                  />
                  <button
                    type="button"
                    onClick={() => editFileInputRef.current?.click()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-white px-3 text-xs font-medium text-foreground hover:bg-slate-100"
                  >
                    <ImagePlus className="size-3.5" />
                    เปลี่ยนรูปรถ
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setEditingVehicle(null)}
                  className="inline-flex h-9 items-center rounded-lg border bg-white px-4 text-sm font-medium text-foreground hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary/90"
                >
                  บันทึกการแก้ไข
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3D Parking Map Modal */}
      {mapVehicle && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4">
          <div className="relative flex h-[calc(100dvh-2rem)] max-h-[820px] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-white shadow-2xl lg:h-[calc(100dvh-3rem)] lg:max-w-6xl">
            <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-foreground">
                  แผนที่จุดจอดรถ
                  <span className="block text-sm font-semibold text-foreground/90">{mapVehicle.model}</span>
                </h3>
                <p className="text-xs text-muted-foreground">
                  {mapVehicle.pickupLocation.split("/")[0]?.trim()} · ทะเบียน {mapVehicle.code}
                </p>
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
                initialSpotId={getInitialSpotId(mapVehicle)}
                navigating={navigating}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-slate-50 px-4 py-3">
              <button
                type="button"
                onClick={() => setNavigating((v) => !v)}
                className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors ${navigating
                  ? "bg-emerald-600 text-white"
                  : "border bg-white text-slate-700 hover:bg-slate-100"
                  }`}
              >
                <Navigation className="size-4" />
                <span>{navigating ? "กำลังนำทางเดินไปหารถ..." : "นำทาง"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border bg-white p-5 shadow-2xl">
            <h2 className="text-base font-bold text-foreground">ยืนยันการลบรถ</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              ต้องการลบรถ <span className="font-semibold text-foreground">{deletingVehicle.code}</span>{" "}
              ({deletingVehicle.model}) ออกจากระบบใช่หรือไม่?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingVehicle(null)}
                className="inline-flex h-9 items-center rounded-lg border bg-white px-4 text-sm font-medium text-foreground hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="inline-flex h-9 items-center rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700"
              >
                ลบรถ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
