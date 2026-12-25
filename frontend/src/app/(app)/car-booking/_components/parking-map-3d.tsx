"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { ArrowLeft, ArrowRight, MapPin, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { appPath } from "@/lib/app-path";
import { BuildingEngine } from "@/modules/repair/components/dashboard/scene/engine";
import { siteAnchor, type SiteBlockSpec } from "@/modules/repair/components/dashboard/scene/site";
import { SIDE_CROSSING } from "@/modules/repair/components/dashboard/scene/site-ground";

type NamedBlock = SiteBlockSpec & { name: string };

/**
 * Exact coordinates, footprints, rotations, and storey counts from platform.site_blocks / platform.floor_plans
 * migrations (CR-027, CR-030, CR-031, CR-033, CR-058, CR-069, CR-070, CR-071).
 */
const HQ_BLOCKS: NamedBlock[] = [
  { id: "c0275b00-0000-4000-8000-000000000001", name: "อาคาร 1", x: 0, z: 0, rotDeg: 17.1, width: 32, depth: 15, storeys: 6, modelKey: "b1", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000002", name: "อาคาร 2", x: -59.4, z: 18.0, rotDeg: 17.1, width: 24, depth: 15, storeys: 4, modelKey: "b2", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000003", name: "อาคาร 3", x: 74.8, z: 59.9, rotDeg: 7.6, width: 72, depth: 17, storeys: 2, modelKey: "b3", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000004", name: "อาคาร 4", x: 101.2, z: 25.1, rotDeg: 96.1, width: 38, depth: 10, storeys: 2, modelKey: "b4", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000016", name: "โรงอาหาร", x: -38.1, z: -11.3, rotDeg: -76.0, width: 16, depth: 20, storeys: 1, modelKey: "b16", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000017", name: "ห้องประชุม 60 ปี", x: -22.4, z: -11.8, rotDeg: -75.7, width: 18, depth: 5, storeys: 1, modelKey: "b17", linked: false },
  { id: "c0715b00-0000-4000-8000-000000000021", name: "อาคารสถานพยาบาล", x: 34.64, z: 52.02, rotDeg: 7.6, width: 6.7, depth: 12, storeys: 1, modelKey: "b21", linked: false },
];

const RIVERSIDE_BLOCKS: NamedBlock[] = [
  { id: "c0275b00-0000-4000-8000-000000000006", name: "อาคาร Riverside อเนกประสงค์", x: -122.2, z: 124.6, rotDeg: -24.4, width: 32, depth: 20, storeys: 1, modelKey: "b6", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000007", name: "อาคาร Riverside 1", x: -190.97, z: 142.45, rotDeg: -24.4, width: 24, depth: 18.5, storeys: 2, modelKey: "b7", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000008", name: "อาคาร Riverside 2", x: -196.48, z: 127.87, rotDeg: -24.4, width: 26, depth: 12.6, storeys: 2, modelKey: "b8", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000009", name: "อาคาร Riverside 3", x: -136.4, z: 98.1, rotDeg: -27.9, width: 15, depth: 10, storeys: 2, modelKey: "b9", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000010", name: "อาคาร CCTC", x: -258.5, z: 202.1, rotDeg: 118.3, width: 48, depth: 17.7, storeys: 2, modelKey: "b10", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000011", name: "CPAC Warehouse 1 (3D print)", x: -200.0, z: 90.8, rotDeg: -28.3, width: 68.5, depth: 15, storeys: 1, modelKey: "b11", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000012", name: "CPAC Warehouse 2", x: -303.6, z: 163.6, rotDeg: -150.1, width: 40, depth: 15, storeys: 1, modelKey: "b12", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000013", name: "CPAC Warehouse 3", x: -328.3, z: 206.6, rotDeg: -60.1, width: 80, depth: 40, storeys: 1, modelKey: "b13", linked: false },
  { id: "c0275b00-0000-4000-8000-000000000018", name: "อาคารโรงเรือน CPAC", x: -276.1, z: 230.7, rotDeg: -60.9, width: 36.1, depth: 16.5, storeys: 1, modelKey: "b18", linked: false },
  { id: "c0705b00-0000-4000-8000-000000000019", name: "CPAC Warehouse โรงตาข่าย", x: -254.13, z: 120.52, rotDeg: -28.3, width: 55, depth: 22, storeys: 1, modelKey: "b19", linked: false },
  { id: "c0715b00-0000-4000-8000-000000000020", name: "โกดังประตู 4", x: -124.9, z: 292.9, rotDeg: 140.9, width: 42, depth: 8, storeys: 1, modelKey: "b20", linked: false },
];

const SITE_SIDE_NAMES: Record<1 | 2, string> = {
  1: "ฝั่งสำนักงานใหญ่",
  2: "ฝั่ง Riverside",
};

type ParkingSpotSpec = {
  id: string;
  label: string;
  detail?: string;
  color?: string;
  side?: 1 | 2;
  x?: number;
  z?: number;
};

const HQ_PARKING_FILTERS: ParkingSpotSpec[] = [
  { id: "all", label: "จุดจอดทั้งหมด (256 คัน)" },
  { id: "visitor", label: "ที่จอด Visitor", detail: "หน้าอาคาร 1 · 9 คัน (จุดสีเขียว)", color: "#16a34a", side: 1, x: -3.3, z: 24.5 },
  { id: "pink-canteen", label: "สติ๊กเกอร์สีชมพู (CARPARK)", detail: "หน้าโรงอาหาร · 10 คัน (จ2 up)", color: "#ec4899", side: 1, x: -46, z: -2 },
  { id: "pink-b2", label: "สติ๊กเกอร์สีชมพู (ข้างอาคาร 2)", detail: "ฝั่งตะวันออกอาคาร 2 · 6 คัน (จ2 up)", color: "#ec4899", side: 1, x: -35, z: 22 },
  { id: "bldg1", label: "ที่จอดหน้าอาคาร 1", detail: "แถวหน้าอาคาร 1 · 11 คัน + ข้างตึก 2 คัน", color: "#10b981", side: 1, x: -11.6, z: 29.9 },
  { id: "bldg2", label: "ที่จอดรอบอาคาร 2", detail: "รอบอาคาร 2 & ริมรั้วตะวันตก · 36 คัน", color: "#10b981", side: 1, x: -54.7, z: 36.1 },
  { id: "nurse", label: "หน้าอาคารสถานพยาบาล", detail: "หน้าอาคารสถานพยาบาล · 7 คัน", color: "#10b981", side: 1, x: 26, z: 46 },
  { id: "slot1", label: "ที่จอดช่อง 1", detail: "13 + 10 คัน (ซ้อนคันได้ +10 คัน)", color: "#ef4444", side: 1, x: 32.0, z: 35.3 },
  { id: "slot2", label: "ที่จอดช่อง 2", detail: "12 + 12 คัน (ซ้อนคันได้ +8 คัน)", color: "#f97316", side: 1, x: 55.6, z: 23.4 },
  { id: "slot3", label: "ที่จอดช่อง 3", detail: "10 + 11 คัน (ซ้อนคันได้ +7 คัน)", color: "#eab308", side: 1, x: 41.0, z: 6.8 },
  { id: "slot4", label: "ที่จอดช่อง 4", detail: "10 + 10 คัน (ซ้อนคันได้ +6 คัน)", color: "#22c55e", side: 1, x: 57.6, z: -6.6 },
  { id: "slot5", label: "ที่จอดช่อง 5", detail: "9 + 10 คัน (ซ้อนคันได้ +6 คัน)", color: "#0ea5e9", side: 1, x: 48.5, z: -23.7 },
  { id: "extra", label: "พื้นที่จอดรถเพิ่มเติม", detail: "พื้นที่ อ.Trial mix เดิม (เหนือช่อง 5)", color: "#dc2626", side: 1, x: 50.5, z: -44.2 },
  { id: "bldg3", label: "ที่จอดหน้าอาคาร 3", detail: "หน้าอาคาร 3 · 6 คัน (มอเตอร์ไซค์ 15 คัน)", color: "#ea580c", side: 1, x: 61.5, z: 47.7 },
  { id: "bldg4", label: "ที่จอดหน้าอาคาร 4", detail: "หน้าอาคาร 4 · 9 + 7 + 6 คัน", color: "#a855f7", side: 1, x: 74.9, z: 10.7 },
  { id: "moto", label: "ที่จอดมอเตอร์ไซค์", detail: "หลังอาคาร 1 (40 คัน) · หน้าอาคาร 3 (15 คัน)", color: "#475569", side: 1, x: 8, z: -14 },
];

const RIVERSIDE_PARKING_FILTERS: ParkingSpotSpec[] = [
  { id: "all", label: "จุดจอด Riverside ทั้งหมด (288 คัน)" },
  { id: "rv-open", label: "ลานกลางแจ้ง (ประตู 4)", detail: "105 + 24 + 16 คัน (รวม 145 คัน + มอเตอร์ไซค์)", color: "#0ea5e9", side: 2, x: -148, z: 190 },
  { id: "rv-gate4", label: "แนวถนนประตู 4", detail: "ริมถนนฝั่งประชาราษฎร์ สาย 1 · 42 คัน", color: "#10b981", side: 2, x: -128, z: 270 },
  { id: "rv-pink4", label: "สติ๊กเกอร์สีชมพู (ประตู 4)", detail: "ข้าง อ.Riverside อเนกประสงค์ · 7 คัน (จ2 up) + 9 คัน", color: "#ec4899", side: 2, x: -130, z: 138 },
  { id: "rv-pink3", label: "สติ๊กเกอร์สีชมพู (ประตู 3)", detail: "ลานจอดประตู 3 · 2 คัน (จ2 up)", color: "#ec4899", side: 2, x: -206, z: 162 },
  { id: "rv-gate3", label: "ลานจอดประตู 3 (ข้าง Riverside 1-2)", detail: "7 + 8 + 8 + 5 คัน (รวม 28 คัน + มอเตอร์ไซค์)", color: "#22c55e", side: 2, x: -196, z: 158 },
  { id: "rv-cctc", label: "หน้า-หลัง อ.CCTC", detail: "ถนน ค.ส.ล. เดิม 10 คัน · ด้านหลัง 10 + 12 คัน", color: "#f97316", side: 2, x: -252, z: 196 },
  { id: "rv-wh2", label: "ข้างโรงตาข่าย / Warehouse 2", detail: "3 + 6 คัน", color: "#eab308", side: 2, x: -282, z: 150 },
  { id: "rv-wh3", label: "ข้าง CPAC Warehouse 3", detail: "แนวด้านข้าง Warehouse 3 · 14 คัน", color: "#a855f7", side: 2, x: -320, z: 224 },
];

/** Keeps an HTML overlay element anchored above a 3D world point via engine.track(). */
function Anchor({
  engine,
  at: [x, y, z],
  className = "",
  children,
}: {
  engine: BuildingEngine;
  at: [number, number, number];
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? engine.track(ref.current, x, y, z) : undefined), [engine, x, y, z]);
  return (
    <div ref={ref} className="invisible absolute hover:z-10">
      <div className={className}>{children}</div>
    </div>
  );
}

function focusEngineOnSpot(engine: BuildingEngine, x: number, z: number) {
  const internal = engine as unknown as {
    tweenCamera?: (pos: THREE.Vector3, target: THREE.Vector3, dur: number) => void;
  };
  if (typeof internal.tweenCamera === "function") {
    const target = new THREE.Vector3(x, 0, z);
    const pos = new THREE.Vector3(x - 18, 52, z + 56);
    internal.tweenCamera(pos, target, 550);
  } else {
    engine.zoomBy(0.7);
  }
}

const REF_LAT = 13.8189275;
const REF_LNG = 100.5152701;

function gpsTo3D(lat: number, lng: number): { x: number; z: number } {
  const x = (lng - REF_LNG) * 111320 * Math.cos((REF_LAT * Math.PI) / 180);
  const z = -(lat - REF_LAT) * 110540;
  return { x, z };
}

export function resolveParkingSpotId(locationText?: string): string {
  const loc = (locationText || "").toLowerCase();
  if (loc.includes("wh3") || loc.includes("warehouse 3")) return "rv-wh3";
  if (loc.includes("wh2") || loc.includes("warehouse 2") || loc.includes("โรงตาข่าย")) return "rv-wh2";
  if (loc.includes("gate4") || loc.includes("ประตู 4") || loc.includes("ประตู4")) return "rv-gate4";
  if (loc.includes("gate3") || loc.includes("ประตู 3") || loc.includes("ประตู3")) return "rv-gate3";
  if (loc.includes("riverside") || loc.includes("cctc")) return "rv-cctc";
  if (loc.includes("slot5") || loc.includes("slot 5") || loc.includes("ช่อง 5") || loc.includes("ช่อง5")) return "slot5";
  if (loc.includes("slot4") || loc.includes("slot 4") || loc.includes("ช่อง 4") || loc.includes("ช่อง4")) return "slot4";
  if (loc.includes("slot3") || loc.includes("slot 3") || loc.includes("ช่อง 3") || loc.includes("ช่อง3")) return "slot3";
  if (loc.includes("slot2") || loc.includes("slot 2") || loc.includes("ช่อง 2") || loc.includes("ช่อง2")) return "slot2";
  if (loc.includes("slot1") || loc.includes("slot 1") || loc.includes("ช่อง 1") || loc.includes("ช่อง1")) return "slot1";
  if (loc.includes("extra") || loc.includes("เพิ่มเติม") || loc.includes("trial mix")) return "extra";
  if (loc.includes("bldg4") || loc.includes("อาคาร 4") || loc.includes("อาคาร4")) return "bldg4";
  if (loc.includes("bldg3") || loc.includes("อาคาร 3") || loc.includes("อาคาร3")) return "bldg3";
  if (loc.includes("bldg2") || loc.includes("อาคาร 2") || loc.includes("อาคาร2")) return "bldg2";
  if (loc.includes("nurse") || loc.includes("พยาบาล")) return "nurse";
  if (loc.includes("visitor")) return "visitor";
  if (loc.includes("โรงอาหาร") || loc.includes("canteen") || loc.includes("carpark")) return "pink-canteen";
  if (loc.includes("มอเตอร์ไซค์") || loc.includes("moto")) return "moto";
  return "bldg1";
}

export function ParkingMap3D({
  initialSpotId,
  navigating = false,
  originLabel = "ตำแหน่งของคุณ",
  carLabel = "รถจอดอยู่ตรงนี้",
  showCarPin = true,
}: {
  initialSpotId?: string;
  navigating?: boolean;
  originLabel?: string;
  carLabel?: string;
  showCarPin?: boolean;
} = {}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<BuildingEngine | null>(null);
  const [side, setSide] = useState<1 | 2>(1);
  const [selectedSpot, setSelectedSpot] = useState("all");
  const [crossingAnim, setCrossingAnim] = useState<{ to: 1 | 2; dir: "right" | "left" } | null>(null);
  const [apiBlocks, setApiBlocks] = useState<{ hq: NamedBlock[]; riverside: NamedBlock[] } | null>(null);
  const [userPos, setUserPos] = useState<{ x: number; z: number }>({ x: 0, z: 0 });
  const crossTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      crossTimersRef.current.forEach((id) => window.clearTimeout(id));
      crossTimersRef.current = [];
    };
  }, []);

  function crossToSide(target: 1 | 2) {
    if (crossingAnim || target === side) return;
    crossTimersRef.current.forEach((id) => window.clearTimeout(id));
    crossTimersRef.current = [];
    const dir: "right" | "left" = side === 1 ? "right" : "left";
    setCrossingAnim({ to: target, dir });
    setSelectedSpot("all");
    const swapId = window.setTimeout(() => {
      setSide(target);
    }, 800);
    const doneId = window.setTimeout(() => {
      setCrossingAnim(null);
    }, 1600);
    crossTimersRef.current = [swapId, doneId];
  }

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { x, z } = gpsTo3D(pos.coords.latitude, pos.coords.longitude);
        const dist = Math.hypot(x, z);
        const accurate = typeof pos.coords.accuracy === "number" && pos.coords.accuracy <= 15;
        if (!accurate || dist <= 35 || dist > 150) {
          setUserPos({ x: 0, z: 0 });
        } else {
          setUserPos({ x, z });
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/v1/repair/admin/overview")
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        const data = payload?.data ?? payload;
        if (!alive || !data?.site || !Array.isArray(data.site)) return;
        const bMap = new Map<string, { name?: string; modelKey: string | null; widthM: number | null; depthM: number | null; storeys: number | null }>();
        for (const b of data.buildings || []) {
          const levels = Array.isArray(b.floors) && b.floors.length > 0
            ? Math.max(...b.floors.map((f: { level: number }) => Number(f.level) || 1))
            : null;
          bMap.set(b.id, {
            name: b.name,
            modelKey: b.modelKey ?? null,
            widthM: typeof b.widthM === "number" ? b.widthM : null,
            depthM: typeof b.depthM === "number" ? b.depthM : null,
            storeys: levels,
          });
        }
        const toSpec = (s: {
          id: string;
          name?: string;
          x: number;
          z: number;
          rotDeg: number;
          widthM: number;
          depthM: number;
          storeys: number;
          buildingId: string | null;
        }): NamedBlock | null => {
          const x = Number(s.x);
          const z = Number(s.z);
          const rotDeg = Number(s.rotDeg);
          if (Number.isNaN(x) || Number.isNaN(z) || Number.isNaN(rotDeg)) return null;
          const b = s.buildingId ? bMap.get(s.buildingId) : undefined;
          return {
            id: s.id,
            name: b?.name || s.name || s.id,
            x,
            z,
            rotDeg,
            width: b?.widthM ?? Number(s.widthM),
            depth: b?.depthM ?? Number(s.depthM),
            storeys: b?.storeys ?? Number(s.storeys),
            modelKey: b?.modelKey ?? null,
            linked: false,
          };
        };
        const hq = data.site
          .filter((s: { side: number }) => s.side === 1)
          .map(toSpec)
          .filter((x: NamedBlock | null): x is NamedBlock => x !== null);
        const riverside = data.site
          .filter((s: { side: number }) => s.side === 2)
          .map(toSpec)
          .filter((x: NamedBlock | null): x is NamedBlock => x !== null);
        if (hq.length > 0 && riverside.length > 0) {
          setApiBlocks({ hq, riverside });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const currentBlocks = useMemo(() => {
    if (apiBlocks) {
      return side === 1 ? apiBlocks.hq : apiBlocks.riverside;
    }
    return side === 1 ? HQ_BLOCKS : RIVERSIDE_BLOCKS;
  }, [apiBlocks, side]);

  useEffect(() => {
    const el = hostRef.current;
    const overlay = overlayRef.current;
    if (!el || !overlay) return;
    const instance = new BuildingEngine(el, overlay, {
      onFloorHover: () => {},
      onFloorClick: () => {},
      onBlockHover: () => {},
      onBlockClick: () => {},
    });
    setEngine(instance);
    return () => {
      instance.dispose();
      setEngine(null);
    };
  }, []);

  useEffect(() => {
    if (!engine) return;
    engine.setSite(currentBlocks, side);
  }, [engine, currentBlocks, side]);

  const currentFilters = side === 1 ? HQ_PARKING_FILTERS : RIVERSIDE_PARKING_FILTERS;

  const carSpot = useMemo(
    () =>
      (initialSpotId
        ? [...HQ_PARKING_FILTERS, ...RIVERSIDE_PARKING_FILTERS].find(
            (s) => s.id === initialSpotId && s.x !== undefined && s.z !== undefined,
          )
        : null) ?? HQ_PARKING_FILTERS[4],
    [initialSpotId],
  );

  const activeSpot = useMemo(
    () => currentFilters.find((s) => s.id === selectedSpot && s.x !== undefined && s.z !== undefined) ?? null,
    [currentFilters, selectedSpot],
  );

  const handleSelectSpot = (spot: ParkingSpotSpec) => {
    setSelectedSpot(spot.id);
    if (!engine) return;
    if (spot.id === "all" || spot.x === undefined || spot.z === undefined) {
      engine.resetView();
      return;
    }
    const targetSide = spot.side ?? 1;
    if (side !== targetSide) {
      setSide(targetSide);
      setTimeout(() => {
        focusEngineOnSpot(engine, spot.x!, spot.z!);
      }, 80);
    } else {
      focusEngineOnSpot(engine, spot.x, spot.z);
    }
  };

  const crossing = SIDE_CROSSING[side];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#cfd6c4]">
      <div ref={hostRef} className="absolute inset-0" />

      {/* 3D Anchored Overlay: ชื่ออาคารด้านบน + ปุ่มข้ามถนน + หมุดจุดจอดที่เลือก */}
      <div ref={overlayRef} className="pointer-events-none absolute inset-0 z-10">
        {engine &&
          [...currentBlocks]
            .sort((a, b) => a.storeys - b.storeys)
            .map((b) => (
              <Anchor key={b.id} engine={engine} at={siteAnchor(b)} className="-translate-x-1/2 -translate-y-full">
                <span className="pointer-events-none inline-flex items-center rounded-full border bg-white/95 px-3 py-1 text-xs font-semibold whitespace-nowrap text-slate-900 shadow-md backdrop-blur-sm">
                  {b.name}
                </span>
              </Anchor>
            ))}

        {engine && (
          <Anchor
            key={`cross-${side}`}
            engine={engine}
            at={[crossing.at[0], 1, crossing.at[1]]}
            className="pointer-events-auto -translate-x-1/2 -translate-y-1/2"
          >
            <button
              type="button"
              onClick={() => crossToSide(crossing.to)}
              aria-label={`ไป${SITE_SIDE_NAMES[crossing.to]}`}
              className={`flex items-center gap-1.5 rounded-full border-2 border-white bg-slate-900 py-1 text-xs font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 ${crossing.to === 2 ? "pr-3 pl-2" : "pr-2 pl-3"}`}
            >
              {crossing.to === 2 && <ArrowLeft className="size-3.5 shrink-0" aria-hidden />}
              <span className="flex flex-col items-start leading-tight">
                <span className="whitespace-nowrap">ไป{SITE_SIDE_NAMES[crossing.to]}</span>
                <small className="text-[10px] font-normal whitespace-nowrap opacity-75">ข้าม{crossing.road}</small>
              </span>
              {crossing.to !== 2 && <ArrowRight className="size-3.5 shrink-0" aria-hidden />}
            </button>
          </Anchor>
        )}

        {engine && (originLabel === "จุดรับรถ" ? Boolean(carSpot && carSpot.side === side) : side === 1) && (
          <Anchor
            key={originLabel === "จุดรับรถ" ? `pickup-origin-${carSpot?.id}` : "user-origin"}
            engine={engine}
            at={
              originLabel === "จุดรับรถ" && carSpot && carSpot.x !== undefined && carSpot.z !== undefined
                ? [carSpot.x, 2.2, carSpot.z]
                : [userPos.x, userPos.x === 0 && userPos.z === 0 ? 12 : 2.2, userPos.z]
            }
            className="pointer-events-none -translate-x-1/2 -translate-y-full"
          >
            <div className="flex flex-col items-center">
              <span className="inline-flex items-center gap-1 rounded-full border-2 border-white bg-[#2741fa] px-2.5 py-1 text-xs font-bold whitespace-nowrap text-white shadow-lg">
                {originLabel === "จุดรับรถ" && carSpot ? `${originLabel} (${carSpot.label})` : originLabel}
              </span>
              <span className="relative mt-1 flex h-5 w-5 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2741fa] opacity-60" />
                <span className="relative inline-flex h-3.5 w-3.5 animate-pulse rounded-full border-2 border-white bg-[#2741fa] shadow-md" />
              </span>
            </div>
          </Anchor>
        )}

        {/* เส้นประนำทาง 3D กะพริบไล่จังหวะ (รองรับนำทางข้ามฝั่งถนนไป Riverside) */}
        {engine && navigating && (() => {
          const dest = activeSpot ?? carSpot ?? HQ_PARKING_FILTERS[4];
          if (!dest || dest.x === undefined || dest.z === undefined) return null;
          const destSide = dest.side ?? 1;
          let sx: number;
          let sz: number;
          let ex: number;
          let ez: number;
          if (side === 1 && destSide === 1) {
            sx = userPos.x;
            sz = userPos.z;
            ex = dest.x;
            ez = dest.z;
          } else if (side === 1 && destSide === 2) {
            sx = userPos.x;
            sz = userPos.z;
            ex = SIDE_CROSSING[1].at[0];
            ez = SIDE_CROSSING[1].at[1];
          } else if (side === 2 && destSide === 2) {
            sx = SIDE_CROSSING[2].at[0];
            sz = SIDE_CROSSING[2].at[1];
            ex = dest.x;
            ez = dest.z;
          } else {
            return null;
          }
          const steps = 14;
          const dots = Array.from({ length: steps }, (_, i) => {
            const frac = (i + 1) / (steps + 1);
            return {
              key: `nav-dot-${side}-${i}`,
              x: sx + (ex - sx) * frac,
              z: sz + (ez - sz) * frac,
              delayMs: i * 95,
            };
          });
          return (
            <>
              {dots.map((d) => (
                <Anchor
                  key={d.key}
                  engine={engine}
                  at={[d.x, 1.2, d.z]}
                  className="pointer-events-none -translate-x-1/2 -translate-y-1/2"
                >
                  <span
                    className="block h-2.5 w-2.5 animate-pulse rounded-full border border-white bg-[#2741fa] shadow-sm"
                    style={{ animationDelay: `${d.delayMs}ms` }}
                  />
                </Anchor>
              ))}
            </>
          );
        })()}

        {/* จุดที่รถจอดอยู่ / จุดคืนรถ (จุดสีเขียวกะพริบ) */}
        {engine && showCarPin && carSpot && carSpot.side === side && activeSpot?.id !== carSpot.id && (
          <Anchor
            key={`car-spot-${carSpot.id}`}
            engine={engine}
            at={
              originLabel === "จุดรับรถ"
                ? [carSpot.x! + 6, 2.2, carSpot.z! + 6]
                : [carSpot.x!, 2.2, carSpot.z!]
            }
            className="pointer-events-none -translate-x-1/2 -translate-y-full"
          >
            <div className="flex flex-col items-center">
              <div className="flex flex-col items-center rounded-xl border-2 border-white bg-[#10b981] px-2.5 py-1 text-center text-white shadow-lg">
                <span className="inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap">
                  <MapPin className="size-3.5 shrink-0" />
                  {carLabel} ({carSpot.label})
                </span>
              </div>
              <span className="relative mt-1 flex h-5 w-5 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10b981] opacity-70" />
                <span className="relative inline-flex h-3.5 w-3.5 animate-pulse rounded-full border-2 border-white bg-[#10b981] shadow-md" />
              </span>
            </div>
          </Anchor>
        )}

        {engine && activeSpot && activeSpot.side === side && !(showCarPin && carSpot && activeSpot.id === carSpot.id) && (
          <Anchor
            key={`spot-${activeSpot.id}`}
            engine={engine}
            at={[activeSpot.x!, 2.2, activeSpot.z!]}
            className="pointer-events-none -translate-x-1/2 -translate-y-full"
          >
            <div className="flex flex-col items-center">
              <div
                className="flex flex-col items-center rounded-xl border-2 border-white px-3 py-1 text-center text-white shadow-lg"
                style={{ backgroundColor: activeSpot.color || "#10b981" }}
              >
                <span className="inline-flex items-center gap-1 text-xs font-bold whitespace-nowrap">
                  <MapPin className="size-3.5 shrink-0" />
                  {activeSpot.label}
                </span>
                {activeSpot.detail && (
                  <span className="text-[10px] font-medium whitespace-nowrap opacity-95">
                    {activeSpot.detail}
                  </span>
                )}
              </div>
              <span className="relative mt-1 flex h-4 w-4">
                <span
                  className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
                  style={{ backgroundColor: activeSpot.color || "#10b981" }}
                />
                <span
                  className="relative inline-flex h-4 w-4 rounded-full border-2 border-white shadow"
                  style={{ backgroundColor: activeSpot.color || "#10b981" }}
                />
              </span>
            </div>
          </Anchor>
        )}
      </div>

      {/* แถบตัวคัดกรองจุดจอดรถด้านบน (เปลี่ยนตามฝั่งที่ดูอยู่) */}
      <div className="absolute top-2.5 right-2.5 left-2.5 z-20 flex items-center gap-1.5 overflow-x-auto pb-1">
        {currentFilters.map((spot) => (
          <button
            key={spot.id}
            type="button"
            onClick={() => handleSelectSpot(spot)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-xs transition ${
              selectedSpot === spot.id
                ? "border-primary bg-primary text-white"
                : "border-slate-200 bg-white/95 text-slate-700 hover:bg-white"
            }`}
          >
            {spot.id !== "all" && <MapPin className="size-3 shrink-0" />}
            <span>{spot.label}</span>
          </button>
        ))}
      </div>

      {/* ปุ่มข้ามฝั่งมุมซ้ายล่าง (กดได้ตลอดแม้เลื่อนกล้องหนีถนน) */}
      <button
        type="button"
        onClick={() => crossToSide(side === 1 ? 2 : 1)}
        className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-2 rounded-xl border border-white/20 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-xs transition hover:bg-slate-900"
      >
        {side === 1 ? (
          <>
            <span>ไปฝั่ง Riverside</span>
            <ArrowRight className="size-3.5 shrink-0" />
          </>
        ) : (
          <>
            <ArrowLeft className="size-3.5 shrink-0" />
            <span>กลับฝั่งสำนักงานใหญ่</span>
          </>
        )}
      </button>

      {/* ปุ่มซูมและรีเซ็ตมุมขวาล่าง */}
      <div className="absolute right-3 bottom-3 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          aria-label="ซูมเข้า"
          onClick={() => engine?.zoomBy(0.8)}
          className="grid h-9 w-9 place-items-center rounded-lg border bg-white/95 text-slate-700 shadow-md hover:bg-white"
        >
          <ZoomIn className="size-4" />
        </button>
        <button
          type="button"
          aria-label="ซูมออก"
          onClick={() => engine?.zoomBy(1.25)}
          className="grid h-9 w-9 place-items-center rounded-lg border bg-white/95 text-slate-700 shadow-md hover:bg-white"
        >
          <ZoomOut className="size-4" />
        </button>
        <button
          type="button"
          aria-label="รีเซ็ตมุมมอง"
          onClick={() => {
            setSelectedSpot("all");
            engine?.resetView();
          }}
          className="grid h-9 w-9 place-items-center rounded-lg border bg-white/95 text-slate-700 shadow-md hover:bg-white"
        >
          <RotateCcw className="size-4" />
        </button>
      </div>
      {/* Overlay animation while crossing between HQ and Riverside */}
      {crossingAnim && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center overflow-hidden bg-slate-950/35 backdrop-blur-[2px]"
        >
          <div className="relative flex w-full flex-col items-center">
            <div className="mb-2 rounded-full border border-white/25 bg-slate-900/85 px-4 py-1.5 text-sm font-semibold text-white shadow-lg">
              {crossingAnim.to === 2 ? "กำลังข้ามไปฝั่ง Riverside..." : "กำลังกลับฝั่งสำนักงานใหญ่..."}
            </div>
            <div className="relative h-88 w-full overflow-hidden sm:h-[480px]">
              <div
                className={
                  crossingAnim.dir === "right"
                    ? "leopard-run-right absolute bottom-6 sm:bottom-4"
                    : "leopard-run-left absolute bottom-6 sm:bottom-4"
                }
              >
                <div className="origin-bottom scale-125 sm:scale-[1.7]">
                  <div
                    className="leopard-sprite"
                    style={{
                      backgroundImage: `url("${appPath("/brand/bam-leopard-walk.webp")}")`,
                      transform: crossingAnim.dir === "left" ? "scaleX(-1)" : undefined,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
          <style jsx>{`
            .leopard-sprite {
              width: 176px;
              height: 270px;
              background-repeat: no-repeat;
              background-size: 1232px auto;
              background-position: 0px 50%;
              filter: drop-shadow(0 8px 12px rgba(15, 23, 42, 0.45));
              animation: leopardFrames 0.9s steps(7) infinite;
            }
            @keyframes leopardFrames {
              from {
                background-position: 0px 50%;
              }
              to {
                background-position: -1232px 50%;
              }
            }
            .leopard-run-right {
              left: -200px;
              animation: leopardRunRight 1.6s linear forwards;
            }
            .leopard-run-left {
              right: -200px;
              animation: leopardRunLeft 1.6s linear forwards;
            }
            @keyframes leopardRunRight {
              from {
                left: -200px;
              }
              to {
                left: calc(100% + 20px);
              }
            }
            @keyframes leopardRunLeft {
              from {
                right: -200px;
              }
              to {
                right: calc(100% + 20px);
              }
            }
          `}</style>
        </div>
      )}
    </div>
  );
}
