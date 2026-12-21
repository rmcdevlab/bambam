"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, Loader2, Minus, Move, Pencil, Plus, Power, RotateCcw, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { getAssetTypes, getFloorPlan, getTickets, renamePlace, updateAsset } from "../../api";
import { errorMessage } from "../../errors";
import { pointInShape, roomAt, roomCenter } from "../../plan-geometry";
import type { Asset, AssetType, FloorPlan, OverviewBuilding, OverviewFloor, PlanRoom, SiteBlock, TicketSummary } from "../../types";
import { floorLabel, listDate, ticketHref, ticketTitle } from "../ticket-presentation";
import { AssetDialog, DeactivateAssetDialog, type AssetDraft } from "./asset-dialog";
import { RenameForm } from "./place-rename";
import { ASSET_SHORT, AssetIcon, SITE_SIDES, type SiteSide, assetLabel, floorStepCounts, floorTopStep, MODEL_STEP, MODEL_STEPS, modelStep, MOUNT_Y, spreadInRoom, type ModelStepKey } from "./dashboard-ui";
import { BuildingEngine, type TicketPin } from "./scene/engine";
import { siteAnchor, type SiteBlockSpec } from "./scene/site";
import { SIDE_CROSSING, type SideCrossing } from "./scene/site-ground";

// S29 3D card (F23 + F31, CR-016, CR-017, CR-027): campus site view (one block per map frame, a marker with
// the open-ticket count on each building that has floors) → building model → floor plan with one pin per
// open ticket (colour = step, from #6) and equipment chips. Floors / footprint / step counts come from #27;
// opening a floor plays the repair-map lift transition. One engine (one WebGL context) for every view.
// Admin edit mode: drag a type from the palette into a room (dialog), drag a chip to move it (toast with
// undo), chip popover → แก้ไข / ปิดใช้งาน. Without the edit permission: the same views without edit controls.
// CR-051: the building's name label (top-left of the model) renames it (`settings.locations.manage`); a click on
// a room of the floor plan opens its card (open tickets by step, equipment, rename). The side toggle moved to S29's toolbar.
// Loaded with next/dynamic only on desktop with WebGL (three.js stays out of every other chunk).

type Props = {
  /** Buildings that have a 3D shape (`modelKey` in the registry) and floor plans. */
  buildings: OverviewBuilding[];
  site: SiteBlock[];
  /** null = the site view of `side`. */
  buildingId: string | null;
  side: SiteSide;
  onOpenBuilding: (id: string) => void;
  /** Shows the site view of one side (back from a building, or the side toggle). */
  onShowSite: (side: SiteSide) => void;
  canEdit: boolean;
  editing: boolean;
  /** CR-051: `settings.locations.manage` — the building tag and the room card can rename. */
  canRename: boolean;
  /** CR-051: a building / room was renamed (S29 updates its copy of #27). */
  onRenamed: (target: { kind: "building" | "room"; id: string }, name: string) => void;
  /** CR-055: `ดูที่โมเดล` from a ticket — open this floor (and light the room, with its card); a new nonce re-applies it. */
  focus?: ModelFocus | null;
};

export type ModelFocus = { buildingId: string; floorId: string; roomId: string | null; nonce: number };

type PlacedBlock = SiteBlockSpec & { name: string; building: OverviewBuilding | null };

type DragSource = { kind: "new"; type: AssetType } | { kind: "move"; asset: Asset };
type DragState = { source: DragSource; x: number; y: number; room: PlanRoom | null; point: [number, number] | null; moved: boolean };

const round = (v: number) => Math.round(v * 100) / 100;

export default function BuildingCard({ buildings, site, buildingId, side, onOpenBuilding, onShowSite, canEdit, editing, canRename, onRenamed, focus }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<BuildingEngine | null>(null);
  const building = buildings.find((b) => b.id === buildingId) ?? null;
  // the floor picked in a building; another building (or the site) starts at the building view
  const [floorSel, setFloorSel] = useState<{ buildingId: string; floorId: string } | null>(null);
  const floorId = floorSel && floorSel.buildingId === building?.id ? floorSel.floorId : null;
  const setFloorId = (id: string | null) => setFloorSel(id && building ? { buildingId: building.id, floorId: id } : null);
  // the building whose model is on screen (set when the engine has built it)
  const [loaded, setLoaded] = useState<string | null>(null);
  const ready = !!building && loaded === building.id;
  const [blockTip, setBlockTip] = useState<{ id: string; x: number; y: number } | null>(null);
  // #30 result tagged with its request key, so nothing is reset inside effects.
  const [planResult, setPlanResult] = useState<{ key: string; floorId: string; plan?: FloorPlan; failed?: boolean } | null>(null);
  const [planRev, setPlanRev] = useState(0);
  const [types, setTypes] = useState<AssetType[]>([]);
  const [tip, setTip] = useState<{ level: number; x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [draft, setDraft] = useState<AssetDraft | null>(null);
  const [deactivating, setDeactivating] = useState<Asset | null>(null);
  const [openAsset, setOpenAsset] = useState<string | null>(null);
  // open tickets of the floor (#6) and the floor whose 3D plan is on screen (pins wait for it)
  const [ticketResult, setTicketResult] = useState<{ key: string; items: TicketSummary[] } | null>(null);
  const [readyFloor, setReadyFloor] = useState<string | null>(null);
  // CR-051: the room whose card is open (per floor) and the building tag's rename popover
  const [roomSel, setRoomSel] = useState<{ floorId: string; roomId: string } | null>(null);
  const [tagOpen, setTagOpen] = useState(false);
  // CR-055: apply a ticket focus once per nonce (state adjusted while rendering, not in an effect)
  const [focusSeen, setFocusSeen] = useState<number | null>(null);
  if (focus && focus.nonce !== focusSeen) {
    setFocusSeen(focus.nonce);
    setFloorSel({ buildingId: focus.buildingId, floorId: focus.floorId });
    setRoomSel(focus.roomId ? { floorId: focus.floorId, roomId: focus.roomId } : null);
  }

  const floors = [...(building?.floors ?? [])].sort((a, b) => b.level - a.level);
  const byLevel = useRef(new Map<number, string>());
  const currentBuilding = useRef<string | null>(null);
  useEffect(() => {
    byLevel.current = new Map((building?.floors ?? []).map((f) => [f.level, f.id]));
    currentBuilding.current = building?.id ?? null;
  }, [building]);
  const planKey = `${floorId}:${planRev}`;
  const sameFloor = planResult && planResult.floorId === floorId ? planResult : null;
  const [plan, setPlanLocal] = useOptimisticPlan(sameFloor?.plan ?? null);
  const planState: "idle" | "loading" | "error" = !floorId ? "idle" : planResult?.key === planKey ? (planResult.failed ? "error" : "idle") : "loading";
  const current = building?.floors.find((f) => f.id === floorId) ?? null;
  const totalOpen = (building?.floors ?? []).reduce((n, f) => n + f.openCount, 0);
  const edit = canEdit && editing;
  const tickets = ticketResult?.key === planKey ? ticketResult.items : null;
  const selRoom = !edit && roomSel && roomSel.floorId === floorId ? plan?.rooms.find((r) => r.id === roomSel.roomId) ?? null : null;

  // site blocks: a block linked to a building with a 3D shape takes that building's footprint and floors
  // CR-028: one side at a time (the camera centres on it)
  const siteBlocks = useMemo(() => site.filter((s) => s.side === side).map((s): PlacedBlock => {
    const b = buildings.find((x) => x.id === s.buildingId) ?? null;
    return {
      id: s.id, name: s.name, building: b, x: s.x, z: s.z, rotDeg: s.rotDeg,
      width: b?.widthM ?? s.widthM, depth: b?.depthM ?? s.depthM,
      storeys: b ? Math.max(...b.floors.map((f) => f.level)) : s.storeys,
      modelKey: b?.modelKey ?? null, linked: !!b,
    };
  }), [site, side, buildings]);
  const openBlock = useRef<(id: string) => void>(() => {});
  useEffect(() => {
    openBlock.current = (id) => {
      const b = siteBlocks.find((x) => x.id === id)?.building;
      if (b) onOpenBuilding(b.id);
    };
  }, [siteBlocks, onOpenBuilding]);

  // engine lifecycle
  useEffect(() => {
    const e = new BuildingEngine(hostRef.current!, overlayRef.current!, {
      onFloorHover: (level, x, y) => {
        const r = hostRef.current?.getBoundingClientRect();
        setTip(level && r ? { level, x: x - r.left, y: y - r.top } : null);
      },
      onFloorClick: (level) => {
        const id = byLevel.current.get(level), b = currentBuilding.current;
        if (id && b) setFloorSel({ buildingId: b, floorId: id });
      },
      onBlockHover: (id, x, y) => {
        const r = hostRef.current?.getBoundingClientRect();
        setBlockTip(id && r ? { id, x: x - r.left, y: y - r.top } : null);
      },
      onBlockClick: (id) => openBlock.current(id),
    });
    setEngine(e);
    if (process.env.NODE_ENV !== "production") (window as { __s29Engine?: BuildingEngine }).__s29Engine = e; // e2e budget check (AC3)
    return () => {
      e.dispose();
      setEngine(null);
    };
  }, []);

  // rebuilt only when the geometry changes (CR-051: a rename gives new building objects with the same shapes)
  const siteKey = useRef("");
  useEffect(() => {
    if (!engine) return;
    const key = JSON.stringify([side, siteBlocks.map((b) => [b.id, b.x, b.z, b.rotDeg, b.width, b.depth, b.storeys, b.modelKey, b.linked])]);
    if (key === siteKey.current) return;
    siteKey.current = key;
    engine.setSite(siteBlocks, side);
  }, [engine, siteBlocks, side]);

  useEffect(() => {
    if (ready) engine?.setFloorSteps((building?.floors ?? []).map((f) => ({ level: f.level, step: floorTopStep(f) })));
  }, [engine, building, ready]);

  useEffect(() => {
    let alive = true;
    getAssetTypes().then((t) => { if (alive) setTypes(t); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // the picked floor's plan (#30) and open tickets (#6), fetched at once (also while the model loads)
  useEffect(() => {
    if (!floorId) return;
    let alive = true;
    getFloorPlan(floorId)
      .then((p) => { if (alive) setPlanResult({ key: planKey, floorId, plan: p }); })
      .catch(() => { if (alive) setPlanResult({ key: planKey, floorId, failed: true }); });
    getTickets({ scope: "all", floorId, status: ["in_progress", "team_working", "resolved"], pageSize: 100, sort: "createdAt:asc" })
      .then((page) => { if (alive) setTicketResult({ key: planKey, items: page.items }); })
      .catch(() => { if (alive) setTicketResult({ key: planKey, items: [] }); });
    return () => { alive = false; };
  }, [floorId, planKey]);

  // building ↔ floor view, once the model is built (a floor picked while it loads opens right after)
  // The 3D plan is rebuilt only when the floor changes; a reload after an equipment write only refreshes
  // the HTML overlays (chips, pins), which keeps edits instant (room outlines never change here).
  const shownFloor = useRef<string | null>(null);
  const fetchedPlan = sameFloor?.plan ?? null;
  useEffect(() => {
    if (!engine || !ready) return;
    if (!floorId) {
      shownFloor.current = null;
      void engine.showBuilding();
      return;
    }
    if (shownFloor.current === floorId) return;
    // the lift starts on click; the plan swaps in when #30 has answered
    const level = [...byLevel.current].find(([, id]) => id === floorId)?.[0];
    if (level) engine.enterFloor(level);
    if (!fetchedPlan) return;
    shownFloor.current = floorId;
    void engine.showPlan(fetchedPlan, (room) => roomCenter(room, fetchedPlan.rooms)).then(() => setReadyFloor(floorId));
  }, [engine, ready, floorId, fetchedPlan]);

  // site ↔ building (declared after the floor effect: its transition replaces the floor one)
  const modelKey = building?.modelKey ?? null;
  const size = building ? `${Math.max(...building.floors.map((f) => f.level))}:${building.widthM}:${building.depthM}` : "";
  useEffect(() => {
    if (!engine) return;
    let alive = true;
    shownFloor.current = null; // the engine drops the plan with the building
    if (!buildingId || !modelKey) {
      void engine.showSite().then(() => { if (alive) setLoaded(null); });
    } else {
      const [floors, width, depth] = size.split(":").map(Number);
      void engine.openBuilding(modelKey, { floors, width, depth }).then((ok) => { if (alive && ok) setLoaded(buildingId); });
    }
    return () => { alive = false; };
  }, [engine, buildingId, modelKey, size]);

  // one 3D pin per open ticket, spread around the centre of its room (no room → the common area)
  const pins = useMemo(() => {
    if (!plan || !tickets) return [];
    const common = plan.rooms.find((r) => r.areaType === "common_area");
    const byRoom = new Map<string, TicketSummary[]>();
    for (const t of tickets) {
      if (!modelStep(t.step)) continue;
      const room = plan.rooms.find((r) => r.id === t.room?.id && r.shape) ?? common;
      if (!room) continue;
      byRoom.set(room.id, [...(byRoom.get(room.id) ?? []), t]);
    }
    const out: (TicketPin & { ticket: TicketSummary })[] = [];
    for (const [roomId, list] of byRoom) {
      const room = plan.rooms.find((r) => r.id === roomId)!;
      const c = roomCenter(room, plan.rooms);
      if (!c) continue;
      // keep the pins clear of the room label (at the centre): 1.6 m towards the back wall when the room allows
      const up: [number, number] = [c[0], c[1] - 1.6];
      const origin = room.shape && pointInShape(up[0], up[1], room.shape) ? up : c;
      spreadInRoom(origin, room.shape, list.length).forEach(([x, z], i) =>
        out.push({ id: list[i].id, x, z, step: modelStep(list[i].step)!, critical: list[i].priority === "critical", ticket: list[i] }));
    }
    return out;
  }, [plan, tickets]);
  const pinsShown = !!engine && ready && !!floorId && readyFloor === floorId;
  useEffect(() => {
    if (pinsShown) engine!.setTicketPins(pins);
  }, [engine, pins, pinsShown]);

  // CR-051: the picked room is lit on the plan while its card is open (edit mode drives the highlight itself)
  const litRoom = pinsShown ? selRoom?.id ?? null : null;
  useEffect(() => {
    if (engine && !edit) engine.highlightRoom(litRoom);
  }, [engine, litRoom, edit]);

  const reloadPlan = () => setPlanRev((n) => n + 1);
  const back = () => setFloorId(null);

  // ---- CR-051: room card (click a room on the plan) and renames ----

  const downAt = useRef<[number, number] | null>(null);
  const onPlanClick = (e: React.MouseEvent) => {
    const start = downAt.current;
    downAt.current = null;
    // a drag rotates the view: only a still click picks a room
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
    if (!engine || edit || !plan || !pinsShown) return;
    const point = engine.planPointAt(e.clientX, e.clientY);
    const room = point ? roomAt(point[0], point[1], plan.rooms) : null;
    setRoomSel(room && floorId && room.id !== selRoom?.id ? { floorId, roomId: room.id } : null);
  };

  async function renameBuilding(name: string) {
    if (!building) return;
    await renamePlace({ kind: "building", id: building.id }, name);
    setTagOpen(false);
    toast.success(`เปลี่ยนชื่ออาคารเป็น ${name} แล้ว`);
    onRenamed({ kind: "building", id: building.id }, name);
  }

  async function renameRoomOnPlan(room: PlanRoom, name: string) {
    if (!building) return;
    await renamePlace({ kind: "room", id: room.id, buildingId: building.id }, name);
    engine?.setRoomLabel(room.id, name);
    setPlanLocal((p) => p && { ...p, rooms: p.rooms.map((r) => (r.id === room.id ? { ...r, name } : r)) });
    toast.success(`เปลี่ยนชื่อห้องเป็น ${name} แล้ว`);
    onRenamed({ kind: "room", id: room.id }, name);
    reloadPlan();
  }

  // ---- drag and drop (F31) ----

  const suppressClick = useRef(false);
  const startDrag = (ev: ReactPointerEvent, source: DragSource) => {
    if (!edit || !engine || !plan || ev.button !== 0) return;
    ev.preventDefault();
    const rooms = plan.rooms;
    const sx = ev.clientX, sy = ev.clientY;
    let last: DragState = { source, x: sx, y: sy, room: null, point: null, moved: false };
    engine.setOrbit(false);
    const move = (e: PointerEvent) => {
      const point = engine.planPointAt(e.clientX, e.clientY);
      const room = point ? roomAt(point[0], point[1], rooms) : null;
      const moved = last.moved || Math.hypot(e.clientX - sx, e.clientY - sy) > 4;
      last = { source, x: e.clientX, y: e.clientY, room, point, moved };
      if (moved) engine.highlightRoom(room?.id ?? null, !room);
      setDrag(moved ? last : null);
    };
    const end = (e: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      engine.setOrbit(true);
      engine.highlightRoom(null);
      setDrag(null);
      if (e.type === "pointercancel" || !last.moved) return;
      // The click that follows a chip drag must not open its popover; it fires right after pointerup.
      if (source.kind === "move") {
        suppressClick.current = true;
        setTimeout(() => { suppressClick.current = false; }, 0);
      }
      const point = last.point;
      if (!last.room || !point) {
        toast.error("วางในห้องเท่านั้น");
        return;
      }
      if (source.kind === "new") {
        setDraft({ mode: "add", typeId: source.type.id, roomId: last.room.id, x: point[0], z: point[1], fromDrop: true });
      } else {
        void moveAsset(source.asset, last.room, [round(point[0]), round(point[1])]);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  async function moveAsset(asset: Asset, room: PlanRoom, point: [number, number] | null, undo = false) {
    const before = { roomId: asset.room.id, x: asset.x, z: asset.z };
    setPlanLocal((p) => p && { ...p, assets: p.assets.map((a) => (a.id === asset.id ? { ...a, room: { id: room.id, name: room.name }, x: point?.[0] ?? null, z: point?.[1] ?? null } : a)) });
    try {
      const saved = await updateAsset(asset.id, { code: asset.code, name: asset.name, roomId: room.id, x: point?.[0] ?? null, z: point?.[1] ?? null, rotationDeg: asset.rotationDeg });
      if (undo) toast.success("บันทึกแล้ว");
      else {
        toast.success(`ย้าย ${asset.code} ไป${room.name}แล้ว`, {
          duration: 8000,
          action: {
            label: "เลิกทำ",
            onClick: () => {
              const prev = plan?.rooms.find((r) => r.id === before.roomId);
              if (prev) void moveAsset(saved, prev, before.x !== null && before.z !== null ? [before.x, before.z] : null, true);
            },
          },
        });
      }
      reloadPlan();
    } catch (err) {
      toast.error(errorMessage(err));
      reloadPlan();
    }
  }

  // ---- floor picker keyboard (↑ ↓) ----

  const pickerRef = useRef<HTMLDivElement>(null);
  const onPickerKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const buttons = [...(pickerRef.current?.querySelectorAll<HTMLButtonElement>("button[data-floor]") ?? [])];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = buttons[Math.max(0, Math.min(buttons.length - 1, (i < 0 ? 0 : i) + (e.key === "ArrowUp" ? -1 : 1)))];
    next?.focus();
    next?.click();
  };

  const tipFloor = tip && building ? building.floors.find((f) => f.level === tip.level) : null;
  const tipBlock = blockTip && !building ? siteBlocks.find((b) => b.id === blockTip.id) : null;
  const mountOf = (key: string) => MOUNT_Y[types.find((t) => t.key === key)?.mount ?? "wall"] ?? 1.6;
  const siteOpen = siteBlocks.reduce((n, b) => n + (b.building?.floors.reduce((m, f) => m + f.openCount, 0) ?? 0), 0);
  const buildingSide = (site.find((s) => s.buildingId === building?.id)?.side ?? side) as SiteSide;

  return <section aria-label={`${building?.name ?? "ภาพรวมพื้นที่"} แบบ 3 มิติ`} className="relative h-full min-h-100 overflow-hidden bg-muted">
    <div ref={hostRef} className="absolute inset-0" onPointerDown={(e) => { downAt.current = [e.clientX, e.clientY]; }} onClick={onPlanClick} />
    <div ref={overlayRef} className="pointer-events-none absolute inset-0 z-10">
      {/* taller buildings last: their marker stays on top where a low neighbour's marker overlaps it (CR-033) */}
      {engine && !building && siteBlocks.filter((b) => b.building).sort((a, b) => a.storeys - b.storeys).map((b) =>
        <Anchor key={b.id} engine={engine} at={siteAnchor(b)} className="-translate-x-1/2 -translate-y-full">
          <SiteMarker building={b.building!} onOpen={() => onOpenBuilding(b.building!.id)} />
        </Anchor>)}
      {engine && !building && <Anchor key={`cross-${side}`} engine={engine} at={[SIDE_CROSSING[side].at[0], 1, SIDE_CROSSING[side].at[1]]} className="-translate-x-1/2 -translate-y-1/2">
        <CrossingButton crossing={SIDE_CROSSING[side]} onCross={() => onShowSite(SIDE_CROSSING[side].to)} />
      </Anchor>}
      {engine && ready && !floorId && floors.filter((f) => f.openCount > 0).map((f) =>
        <Anchor key={f.id} engine={engine} at={engine.floorAnchor(f.level)} className="-translate-y-1/2">
          <FloorBadge floor={f} onOpen={() => setFloorId(f.id)} />
        </Anchor>)}
      {engine && pinsShown && pins.map((p) =>
        <Anchor key={p.id} engine={engine} at={engine.planAnchor(p.x, p.z, 3.6)} className="-translate-x-1/2 -translate-y-full">
          <TicketPinLabel ticket={p.ticket} step={p.step} />
        </Anchor>)}
      {engine && plan && planState !== "error" && <PlanOverlays engine={engine} plan={plan} edit={edit} canEdit={canEdit} mountOf={mountOf}
        openAsset={openAsset} setOpenAsset={setOpenAsset} suppressClick={suppressClick}
        onDragStart={startDrag} onEdit={(a) => setDraft({ mode: "edit", asset: a })} onDeactivate={setDeactivating} />}
    </div>

    {/* header */}
    <div className="pointer-events-none absolute inset-x-4.5 top-4.5 z-20 flex items-center gap-1.5">
      {floorId && <Button size="sm" variant="outline" className="pointer-events-auto" onClick={back}><ChevronLeft aria-hidden />ภาพอาคาร</Button>}
      {building && !floorId && <Button size="sm" variant="outline" className="pointer-events-auto" onClick={() => onShowSite(buildingSide)}><ChevronLeft aria-hidden />ภาพรวมพื้นที่</Button>}
      <BuildingTag name={building?.name ?? "ภาพรวมพื้นที่"} canRename={canRename && !!building} open={tagOpen} onOpenChange={setTagOpen} onSave={renameBuilding}
        sub={!building ? `${SITE_SIDES[side]} · ${siteBlocks.length} อาคาร · งานค้าง ${siteOpen}`
          : current ? `${floorLabel(current.name)} · งานค้าง ${current.openCount}` : `${building.floors.length} ชั้น · งานค้าง ${totalOpen}`} />
      {(planState === "loading" || (building && !ready)) && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label={building && !ready ? "กำลังโหลดอาคาร" : "กำลังโหลดผังชั้น"} />}
      <span className="pointer-events-auto ml-auto flex gap-1.5">
        <IconButton label="ซูมเข้า" onClick={() => engine?.zoomBy(0.8)}><Plus /></IconButton>
        <IconButton label="ซูมออก" onClick={() => engine?.zoomBy(1.25)}><Minus /></IconButton>
        <IconButton label="รีเซ็ตมุมมอง" onClick={() => engine?.resetView()}><RotateCcw /></IconButton>
      </span>
    </div>

    {/* floor picker */}
    {building && <div ref={pickerRef} role="group" aria-label="เลือกชั้น" onKeyDown={onPickerKey} className="absolute top-20.5 left-4.5 z-20 flex flex-col gap-2">
      {floors.map((f) => {
        const on = f.id === floorId;
        return <button key={f.id} type="button" data-floor={f.level} aria-current={on || undefined} tabIndex={on || (!floorId && f === floors[0]) ? 0 : -1}
          onClick={() => setFloorId(on ? null : f.id)} aria-label={`${floorLabel(f.name)} งานค้าง ${f.openCount}`}
          className={cn("flex h-10 min-w-19 items-center justify-between gap-2 rounded-md border px-2.5 text-sm font-semibold shadow-card outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
            on ? "border-primary bg-primary text-primary-foreground" : "bg-card")}>
          {floorLabel(f.name)}
          {f.openCount > 0 && <span className={cn("grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs text-white", MODEL_STEP[floorTopStep(f)!].dot)}>{f.openCount}</span>}
        </button>;
      })}
    </div>}

    {selRoom && plan && <RoomCard key={selRoom.id} room={selRoom} plan={plan} tickets={tickets} canRename={canRename}
      onSave={(name) => renameRoomOnPlan(selRoom, name)} onClose={() => setRoomSel(null)} />}

    {edit && <p className="absolute top-18.5 right-4.5 z-20 rounded-md bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground">โหมดจัดวางอุปกรณ์</p>}

    {planState === "error" && <div className="absolute inset-x-0 top-1/2 z-20 mx-auto w-80 -translate-y-1/2 rounded-xl bg-card p-4 shadow-raised">
      <ErrorState variant="inline" title="โหลดผังชั้นไม่สำเร็จ" onRetry={reloadPlan} />
    </div>}

    {/* legend / palette */}
    {!edit && <div className="absolute bottom-4.5 left-4.5 z-20 flex max-w-[calc(100%-2.25rem)] flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-card px-3 py-2.5 text-xs text-muted-foreground shadow-card">
      {MODEL_STEPS.map((st) => <span key={st.key} className="inline-flex items-center gap-1.5"><i className={cn("size-2.5 rounded-full", st.dot)} />{st.label}</span>)}
      <span className="inline-flex items-center gap-1 font-medium text-priority-critical"><TriangleAlert className="size-3.5" aria-hidden />ฉุกเฉิน</span>
      <span>· 1 หมุด = 1 งาน</span>
      {(types.length ? types : []).map((t) => {
        return <span key={t.id} className="inline-flex items-center gap-1.5"><AssetIcon typeKey={t.key} icon={t.icon} className="size-3.5" />{ASSET_SHORT[t.key] ?? t.name}</span>;
      })}
    </div>}
    {edit && (floorId && plan
      ? <div aria-label="อุปกรณ์" className="absolute bottom-4.5 left-1/2 z-20 flex max-w-[calc(100%-1.75rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-xl border bg-card p-2.5 shadow-raised">
          <span className="hidden max-w-25 px-2 text-xs leading-tight text-muted-foreground xl:block">ลากอุปกรณ์ไปวางในห้อง</span>
          {types.map((t) => {
            return <button key={t.id} type="button" onPointerDown={(e) => startDrag(e, { kind: "new", type: t })}
              onClick={() => setDraft({ mode: "add", typeId: t.id, roomId: "", x: null, z: null, fromDrop: false })}
              aria-label={`เพิ่ม${t.name}`} title="ลากไปวางในห้อง หรือกดเพื่อเลือกห้อง"
              className="flex w-16 cursor-grab touch-none flex-col items-center gap-0.5 rounded-md border bg-card px-1 py-1.5 text-xs font-semibold outline-none select-none hover:border-primary hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/40">
              <AssetIcon typeKey={t.key} icon={t.icon} className="size-5 text-primary" />{ASSET_SHORT[t.key] ?? t.name}
            </button>;
          })}
          <Button size="sm" variant="outline" onClick={() => setDraft({ mode: "add", typeId: null, roomId: "", x: null, z: null, fromDrop: false })}><Plus aria-hidden />เพิ่มอุปกรณ์</Button>
        </div>
      : <p className="absolute bottom-4.5 left-1/2 z-20 -translate-x-1/2 rounded-xl border bg-card px-4 py-2.5 text-sm font-medium shadow-raised">{building ? "เลือกชั้นก่อนจัดวางอุปกรณ์" : "เลือกอาคารและชั้นก่อนจัดวางอุปกรณ์"}</p>)}

    {tipBlock && blockTip && <p role="tooltip" style={{ left: blockTip.x + 14, top: blockTip.y + 14 }}
      className="pointer-events-none absolute z-30 rounded-sm bg-foreground px-2.5 py-1.5 text-xs whitespace-nowrap text-background">
      <b>{tipBlock.building?.name ?? tipBlock.name}</b> · {tipBlock.building ? "กดเพื่อดูรายชั้น" : "ยังไม่มีข้อมูลชั้นและห้อง"}
    </p>}

    {tip && tipFloor && !floorId && <p role="tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}
      className="pointer-events-none absolute z-30 rounded-sm bg-foreground px-2.5 py-1.5 text-xs whitespace-nowrap text-background">
      <b>{floorLabel(tipFloor.name)}</b> · {tipFloor.openCount ? floorStepCounts(tipFloor).filter(([, n]) => n).map(([k, n]) => `${MODEL_STEP[k].label} ${n}`).join(" · ") : "ไม่มีงานค้าง"}
      {tipFloor.criticalCount > 0 && ` · ฉุกเฉิน ${tipFloor.criticalCount}`}
    </p>}

    {drag && <DragGhost drag={drag} />}

    {plan && <AssetDialog draft={draft} plan={plan} types={types} onClose={() => setDraft(null)} onSaved={(a, mode) => {
      setDraft(null);
      toast.success(mode === "add" ? `เพิ่ม ${a.code} แล้ว` : "บันทึกแล้ว");
      reloadPlan();
    }} />}
    <DeactivateAssetDialog asset={deactivating} onClose={() => setDeactivating(null)} onDone={(a) => {
      setDeactivating(null);
      toast.success(`ปิดใช้งาน ${a.code} แล้ว`);
      reloadPlan();
    }} />
  </section>;
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <Button type="button" size="icon" variant="outline" aria-label={label} title={label} onClick={onClick} className="size-10 [&_svg]:size-4.5">{children}</Button>;
}

/** An overlay element kept over a world point by the engine (it sets left / top / visibility). */
function Anchor({ engine, at: [x, y, z], className, children }: { engine: BuildingEngine; at: [number, number, number]; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? engine.track(ref.current, x, y, z) : undefined), [engine, x, y, z]);
  // the one under the pointer / focus comes to the front (neighbouring markers can overlap)
  return <div ref={ref} className="invisible absolute hover:z-10 focus-within:z-10">
    <div className={cn("pointer-events-auto", className)}>{children}</div>
  </div>;
}

function PlanOverlays({ engine, plan, edit, canEdit, mountOf, openAsset, setOpenAsset, suppressClick, onDragStart, onEdit, onDeactivate }: {
  engine: BuildingEngine;
  plan: FloorPlan;
  edit: boolean;
  canEdit: boolean;
  mountOf: (key: string) => number;
  openAsset: string | null;
  setOpenAsset: (id: string | null) => void;
  suppressClick: React.RefObject<boolean>;
  onDragStart: (e: ReactPointerEvent, source: DragSource) => void;
  onEdit: (a: Asset) => void;
  onDeactivate: (a: Asset) => void;
}) {
  const centers = useMemo(() => new Map(plan.rooms.map((r) => [r.id, roomCenter(r, plan.rooms)])), [plan.rooms]);
  return <>
    {plan.assets.map((a) => {
      const p = a.x !== null && a.z !== null ? [a.x, a.z] : centers.get(a.room.id);
      if (!p) return null;
      const unplaced = a.x === null;
      return <Anchor key={a.id} engine={engine} at={engine.planAnchor(p[0], p[1], mountOf(a.type.key))} className="-translate-x-1/2 -translate-y-1/2">
        <Popover open={openAsset === a.id} onOpenChange={(o) => setOpenAsset(o ? a.id : null)}>
          <PopoverTrigger asChild>
            <button type="button" aria-label={assetLabel(a)} title={unplaced ? "ยังไม่ได้วางจุด" : undefined}
              onPointerDown={(e) => onDragStart(e, { kind: "move", asset: a })}
              onClickCapture={(e) => { if (suppressClick.current) { suppressClick.current = false; e.preventDefault(); e.stopPropagation(); } }}
              className={cn("relative grid size-8 touch-none place-items-center rounded-full border-2 bg-card text-primary shadow-raised outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                unplaced ? "border-dashed border-primary/60" : "border-primary", edit && "cursor-grab")}>
              <AssetIcon typeKey={a.type.key} className="size-4" />
              {a.openTickets > 0 && <span className="absolute -top-1.5 -right-2 grid h-4.5 min-w-4.5 place-items-center rounded-full border-2 border-card bg-priority-high px-1 text-[11px] font-bold text-white">{a.openTickets}</span>}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-3 text-sm" side="top">
            <p className="font-semibold">{a.name}</p>
            <p className="text-muted-foreground">{a.code} · {a.type.name}</p>
            <p className="mt-1 text-muted-foreground">{a.room.name}{unplaced && " · ยังไม่ได้วางจุด"}</p>
            {a.openTickets > 0 && <p className="mt-1 font-medium text-priority-high">งานค้าง {a.openTickets}</p>}
            {canEdit && <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => { setOpenAsset(null); onEdit(a); }}><Pencil aria-hidden />แก้ไข</Button>
              <Button size="sm" variant="destructive" onClick={() => { setOpenAsset(null); onDeactivate(a); }}><Power aria-hidden />ปิดใช้งาน</Button>
            </div>}
          </PopoverContent>
        </Popover>
      </Anchor>;
    })}
  </>;
}

/** The model's name label (top-left); CR-051: in a building with `settings.locations.manage` a click opens the rename form. */
function BuildingTag({ name, sub, canRename, open, onOpenChange, onSave }: {
  name: string; sub: string; canRename: boolean; open: boolean; onOpenChange: (o: boolean) => void; onSave: (name: string) => Promise<void>;
}) {
  const tag = "pointer-events-auto flex items-center gap-1.5 rounded-md border border-transparent bg-card px-3 py-2 text-[15px] font-semibold shadow-card";
  const text = <>{name}<small className="text-xs font-normal text-muted-foreground">{sub}</small></>;
  if (!canRename) return <p className={tag}>{text}</p>;
  return <Popover open={open} onOpenChange={onOpenChange}>
    <PopoverTrigger asChild>
      <button type="button" aria-label={`แก้ชื่ออาคาร ${name}`} title="คลิกเพื่อแก้ชื่ออาคาร"
        className={cn(tag, "text-left outline-none transition-colors hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/40")}>
        {text}<Pencil className="ml-0.5 size-3.5 text-primary" aria-hidden />
      </button>
    </PopoverTrigger>
    <PopoverContent className="w-72 p-3" side="bottom" align="start">
      <p className="mb-2 text-sm font-semibold">แก้ชื่ออาคาร</p>
      <RenameForm kind="building" initial={name} onSave={onSave} onCancel={() => onOpenChange(false)} />
    </PopoverContent>
  </Popover>;
}

/**
 * CR-051: floor view — the card of the room clicked on the plan: open tickets by step (the 3 oldest → S07),
 * equipment count, and the rename form for `settings.locations.manage`.
 */
function RoomCard({ room, plan, tickets, canRename, onSave, onClose }: {
  room: PlanRoom; plan: FloorPlan; tickets: TicketSummary[] | null; canRename: boolean;
  onSave: (name: string) => Promise<void>; onClose: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const open = (tickets ?? []).filter((t) => t.room?.id === room.id && modelStep(t.step));
  const assets = plan.assets.filter((a) => a.room.id === room.id).length;
  const counts = MODEL_STEPS.map((st) => [st, open.filter((t) => modelStep(t.step) === st.key).length] as const).filter(([, n]) => n > 0);
  return <section aria-label={`ห้อง ${room.name}`} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
    className="absolute top-18.5 right-4.5 z-20 w-72 max-w-[calc(100%-2.25rem)] rounded-xl border bg-card shadow-raised">
    <div className="flex items-start gap-2 px-4 pt-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold tracking-wider text-primary">ห้องที่เลือก</p>
        <h3 className="truncate text-base font-semibold">{room.name}</h3>
        <p className="text-xs text-muted-foreground">{plan.building.name} · {floorLabel(plan.floor.name)}</p>
      </div>
      <Button type="button" size="icon" variant="ghost" aria-label="ปิด" onClick={onClose} className="-mt-1 -mr-2 size-10"><X aria-hidden /></Button>
    </div>
    <div className="space-y-3 px-4 pt-3 pb-4">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-medium">งานค้าง {tickets ? open.length : "…"}</span>
        {counts.map(([st, n]) => <span key={st.key} className={cn("inline-flex h-5 items-center gap-1 rounded-full px-1.5 font-semibold", st.soft, st.text)}>
          <i className={cn("size-1.5 rounded-full", st.dot)} />{st.label} {n}
        </span>)}
        <span className="text-muted-foreground">· อุปกรณ์ {assets} ชิ้น</span>
      </div>
      {open.length > 0 && <ul className="divide-y rounded-md border">
        {open.slice(0, 3).map((t) => <li key={t.id}>
          <Link href={ticketHref(t.id)} className="flex items-center gap-2 px-2.5 py-2 text-xs outline-none hover:bg-muted/60 focus-visible:bg-muted">
            <i aria-hidden className={cn("size-2 shrink-0 rounded-full", MODEL_STEP[modelStep(t.step)!].dot)} />
            <span className="min-w-0 flex-1 truncate font-medium">{ticketTitle(t)}</span>
            <span className="text-muted-foreground tabular-nums">{t.ticketNo.slice(-3)}</span>
          </Link>
        </li>)}
      </ul>}
      {open.length > 3 && <p className="text-xs text-muted-foreground">และอีก {open.length - 3} งาน — ดูหมุดบนแปลน</p>}
      {canRename && (renaming
        ? <RenameForm kind="room" initial={room.name} onSave={async (n) => { await onSave(n); setRenaming(false); }} onCancel={() => setRenaming(false)} />
        : <Button type="button" variant="outline" size="sm" className="h-10 w-full" onClick={() => setRenaming(true)}><Pencil aria-hidden />แก้ชื่อห้อง</Button>)}
    </div>
  </section>;
}

/** Site view (CR-033): the button on the main road at the side's edge → the other side. */
function CrossingButton({ crossing, onCross }: { crossing: SideCrossing; onCross: () => void }) {
  const to = `ไป${SITE_SIDES[crossing.to]}`;
  return <button type="button" onClick={onCross} aria-label={to} title={`ข้าม${crossing.road}`}
    className="flex items-center gap-1.5 rounded-full border-2 border-card bg-foreground py-1 pr-2 pl-3 text-xs font-semibold text-background shadow-raised outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/40 motion-reduce:transition-none">
    <span className="flex flex-col items-start leading-tight">
      <span className="whitespace-nowrap">{to}</span>
      <small className="text-[10px] font-normal whitespace-nowrap opacity-75">ข้าม{crossing.road}</small>
    </span>
    <ArrowRight className="size-3.5" aria-hidden />
  </button>;
}

/** Site view: one marker per building with floors — name + open tickets (the earliest open step's colour) → that building. */
function SiteMarker({ building, onOpen }: { building: OverviewBuilding; onOpen: () => void }) {
  const open = building.floors.reduce((n, f) => n + f.openCount, 0);
  const critical = building.floors.reduce((n, f) => n + f.criticalCount, 0);
  const top = MODEL_STEPS.find((st) => building.floors.some((f) => floorTopStep(f) === st.key));
  return <button type="button" onClick={onOpen} aria-label={`${building.name} งานค้าง ${open}${critical ? `, ฉุกเฉิน ${critical}` : ""}`}
    className="flex items-center gap-2 rounded-full border bg-card/95 py-1 pr-1.5 pl-3 text-xs shadow-raised backdrop-blur-sm outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/40 motion-reduce:transition-none">
    <b className="font-semibold whitespace-nowrap">{building.name}</b>
    <span aria-hidden className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-semibold tabular-nums",
      top ? cn(MODEL_STEP[top.key].dot, "text-white") : "bg-muted text-muted-foreground")}>{open}</span>
    {critical > 0 && <span aria-hidden className="inline-flex h-5 items-center gap-1 rounded-full bg-priority-critical px-1.5 font-semibold text-white">
      <TriangleAlert className="size-3" />{critical}
    </span>}
  </button>;
}

/** Building view: floor name + open tickets per step (only the steps that have tickets). */
function FloorBadge({ floor, onOpen }: { floor: OverviewFloor; onOpen: () => void }) {
  const counts = floorStepCounts(floor).filter(([, n]) => n > 0);
  const top = floorTopStep(floor)!;
  return <button type="button" onClick={onOpen}
    aria-label={`${floorLabel(floor.name)} งานค้าง ${floor.openCount}: ${counts.map(([k, n]) => `${MODEL_STEP[k].label} ${n}`).join(", ")}${floor.criticalCount ? `, ฉุกเฉิน ${floor.criticalCount}` : ""}`}
    className="group flex items-center gap-2 rounded-full border bg-card/95 py-1 pr-1.5 pl-2.5 text-xs shadow-raised backdrop-blur-sm outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/40 motion-reduce:transition-none">
    <span className="relative flex size-2.5" aria-hidden>
      <span className={cn("absolute inline-flex size-full rounded-full opacity-60 motion-safe:animate-ping", MODEL_STEP[top].dot)} />
      <span className={cn("relative inline-flex size-2.5 rounded-full", MODEL_STEP[top].dot)} />
    </span>
    <b className="font-semibold">{floorLabel(floor.name)}</b>
    <span className="flex gap-1" aria-hidden>
      {counts.map(([k, n]) => <span key={k} className={cn("inline-flex h-5 min-w-5 items-center justify-center gap-1 rounded-full px-1.5 font-semibold", MODEL_STEP[k].soft, MODEL_STEP[k].text)}>
        <i className={cn("size-1.5 rounded-full", MODEL_STEP[k].dot)} />{n}
      </span>)}
      {floor.criticalCount > 0 && <span className="inline-flex h-5 items-center gap-1 rounded-full bg-priority-critical px-1.5 font-semibold text-white">
        <TriangleAlert className="size-3" />{floor.criticalCount}
      </span>}
    </span>
  </button>;
}

/** Floor view: the label over a ticket's 3D pin (last digits of its number) → details popover → S07. */
function TicketPinLabel({ ticket, step }: { ticket: TicketSummary; step: ModelStepKey }) {
  const st = MODEL_STEP[step];
  const critical = ticket.priority === "critical";
  return <Popover>
    <PopoverTrigger asChild>
      <button type="button" aria-label={`${ticket.ticketNo} ${ticketTitle(ticket)} · ${st.label}${critical ? " · ฉุกเฉิน" : ""}`}
        className={cn("inline-flex items-center gap-0.5 rounded-md border-2 px-1.5 py-0.5 text-xs leading-none font-bold text-white tabular-nums shadow-raised outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
          st.dot, critical ? "border-priority-critical ring-2 ring-priority-critical/30" : "border-card")}>
        {critical && <TriangleAlert className="size-3" aria-hidden />}{ticket.ticketNo.slice(-3)}
      </button>
    </PopoverTrigger>
    <PopoverContent className="w-72 p-0" side="top">
      <div className="space-y-1.5 p-3">
        <span className="flex flex-wrap gap-1.5">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold", st.soft, st.text)}><i className={cn("size-1.5 rounded-full", st.dot)} />{st.label}</span>
          {critical && <span className="inline-flex items-center gap-1 rounded-full bg-priority-critical/10 px-2 py-0.5 text-xs font-semibold text-priority-critical"><TriangleAlert className="size-3" aria-hidden />ฉุกเฉิน</span>}
        </span>
        <p className="font-semibold leading-snug">{ticketTitle(ticket)}</p>
        <p className="text-xs text-muted-foreground">{ticket.ticketNo} · {ticket.room?.name ?? "—"}{ticket.locationDetail ? ` · ${ticket.locationDetail}` : ""}</p>
        <p className="text-xs text-muted-foreground">แจ้ง {listDate(ticket.createdAt)} · {ticket.reporter.name}</p>
      </div>
      <Link href={ticketHref(ticket.id)} className="flex items-center justify-between border-t px-3 py-2 text-sm font-semibold text-primary hover:bg-muted">
        ดูรายละเอียดงาน<ArrowRight className="size-4" aria-hidden />
      </Link>
    </PopoverContent>
  </Popover>;
}

function DragGhost({ drag }: { drag: DragState }) {
  const key = drag.source.kind === "new" ? drag.source.type.key : drag.source.asset.type.key;
  const bad = !drag.room;
  return <div aria-hidden style={{ left: drag.x, top: drag.y }}
    className={cn("pointer-events-none fixed z-50 grid size-9.5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 bg-card shadow-raised",
      bad ? "border-destructive text-destructive" : "border-primary text-primary")}>
    {drag.source.kind === "move" ? <Move className="size-4" /> : <AssetIcon typeKey={key} className="size-4" />}
    <em className={cn("absolute top-11 left-1/2 -translate-x-1/2 rounded-sm px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-white not-italic", bad ? "bg-destructive" : "bg-foreground")}>
      {bad ? "วางในห้องเท่านั้น" : drag.room!.name}
    </em>
  </div>;
}

/** The fetched plan plus local optimistic edits (a moved chip shows at its new place at once); a new fetch wins. */
function useOptimisticPlan(fetched: FloorPlan | null) {
  const [local, setLocal] = useState<{ base: FloorPlan | null; plan: FloorPlan | null } | null>(null);
  const plan = local && local.base === fetched ? local.plan : fetched;
  const update = (fn: (p: FloorPlan | null) => FloorPlan | null) => setLocal({ base: fetched, plan: fn(plan) });
  return [plan, update] as const;
}
