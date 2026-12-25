"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowLeftRight, Check, ChevronRight, CircleCheck, CircleX, HardHat, Hourglass, Inbox, RotateCcw, X } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { ErrorState, ForbiddenState } from "@/components/shared/states";
import { useCurrentUser } from "@/components/shared/me-provider";
import { can, PERM, seesRepairQueue } from "@/lib/platform/permissions";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { getAdmins, getBuildings, getCategories, getTicketCounts, getTickets } from "../api";
import { isDay, rangeLabel } from "@/lib/dashboard-period";
import { errorCode } from "../errors";
import { CLOSED_REASONS, PRIORITIES, type Building, type Category, type ClosedReason, type DashboardSource, type DashboardWorkBy, type Priority, type TicketCounts, type TicketCountsQuery, type TicketSort, type TicketStep, type TicketSummary, type TransferTarget } from "../types";
import { DataTable, ListCard, ListChips, ListFooter, ListSkeleton, ListToolbar, ResultBar, type Column, type FilterDef } from "./list-ui";
import { CloseTicketDialog, CLOSED_TOAST, HandoverDialog } from "./ticket-actions";
import { autoCloseText } from "./ticket-progress";
import { ownsAlone, TransferMenu, useTransferActions } from "./ticket-transfer";
import { OpenTicketLink, summaryRow, TicketCard, ticketColumns, type TicketRow } from "./ticket-table";
import { addDays, CLOSED_LABELS, dateTime, dayLabel, listDate, ownerAdminText, PRIORITY_LABELS, todayBangkok } from "./ticket-presentation";

// S11 งานทั้งหมด (Stage 3 re-spec, CR-005 + CR-015): repair managers (D-050) see every ticket, filter by
// category / building / priority (information only) / closed reason, search by ticket no or place. `close_any` closes
// an open ticket (F08-B), `handover_any` hands a team job over (F05) — permissions, not role names (CR-007 A).
// CR-046: the S09 list layout (list-ui / ticket-table) — same columns, priority pill, ระยะเวลาที่แจ้ง with a clock,
// filters in the sheet, cards below `lg`. Per-row facts (ผู้แจ้ง / ผู้ซ่อม / คาดว่าจะเสร็จ / ส่งกลับ / ปิดอัตโนมัติ /
// เหตุผล / คะแนน) sit under the status. CR-054: its own เรียงลำดับ button beside ตัวกรอง.
// CR-065 (F32) โยกงาน; CR-075 filter `งานที่ดูแล` (Admins only); CR-083 column `Admin ผู้ดูแล`; CR-084 โยกมาที่ฉัน.
// CR-085 (owner 2026-12-10):
//   - no step tabs: the list opens on every ticket (closed too, newest first) with a multi-select chip row `สถานะ`
//     (counts on every chip). Only open statuses → oldest first (BR-F22-1); only ปิดแล้ว → the closed sorts + เหตุผลที่ปิด.
//   - `รอคุณรับ` is a strip above the chips (Admins, while a move waits for them) that opens the รอคุณรับ view.
//   - จัดการงาน = one connected group with fixed slots, ดูงาน always last: [move | ปิดงาน | ดูงาน]. The move slot is
//     โยกงาน (menu), or — while a move waits — รอคุณรับ (menu รับงาน / ไม่รับ), รอ {B} รับ (the sender cancels) or a
//     plain waiting mark; team jobs put ส่งต่อให้ช่าง there. So nothing shifts when a move starts or ends.
// URL: `status=a,b` (none = ทั้งหมด) · `view=transfer` · the old `tab=` links (bookmarks) are rewritten once.
// CR-099 (owner 2026-12-24): the แดชบอร์ด / Home numbers open this list with their filters — `reported=from..to` (วันที่แจ้ง,
// Bangkok days), `floor`, `owner=<Admin id>` (besides `me`), `workBy`, `source`, `due` (overdue / soon / watch) — each one
// in the filter sheet and a removable chip, so the list shows the tickets the number counted.

type StatusKey = "assess" | "date" | "repair" | "rating" | "team" | "closed";
type View = "all" | "transfer";
const OPEN_STEPS: TicketStep[] = ["awaiting_assessment", "awaiting_date", "in_repair", "reworking", "awaiting_rating"];
const STATUSES: Record<StatusKey, { label: string; steps: TicketStep[]; count: (c: TicketCounts) => number; dot: string; empty: string }> = {
  assess: { label: "รับเคส", steps: ["awaiting_assessment"], count: (c) => c.awaitingAssessment, dot: "bg-status-new", empty: "ไม่มีงานที่รอช่างเริ่มดำเนินการ" },
  date: { label: "รอประเมินงาน", steps: ["awaiting_date"], count: (c) => c.awaitingDate ?? 0, dot: "bg-status-awaiting-date", empty: "ไม่มีงานที่รอประเมินงาน · งานที่ช่างเริ่มโดยยังไม่ระบุวันที่คาดว่าจะเสร็จจะขึ้นที่นี่" },
  repair: { label: "รับเรื่อง/กำลังดำเนินการ", steps: ["in_repair", "reworking"], count: (c) => c.inRepair, dot: "bg-status-in-progress", empty: "ไม่มีงานในสถานะรับเรื่อง/กำลังดำเนินการ" },
  rating: { label: "รอประเมินความพึงพอใจ", steps: ["awaiting_rating"], count: (c) => c.resolved, dot: "bg-status-resolved", empty: "ไม่มีงานที่รอผู้แจ้งประเมินความพึงพอใจ" },
  team: { label: "ทีมกำลังแก้", steps: ["team_working"], count: (c) => c.teamWorking ?? 0, dot: "bg-status-in-progress", empty: "ไม่มีงานทีมที่เปิดเคสไว้ · หัวหน้าทีมเปิดเคสไว้ก่อนแล้วปิดงานภายหลังได้" },
  closed: { label: "ปิดแล้ว", steps: ["closed"], count: (c) => c.closed, dot: "bg-status-closed", empty: "ยังไม่มีงานที่ปิดแล้ว" },
};
const STATUS_KEYS = Object.keys(STATUSES) as StatusKey[];
const TRANSFER_EMPTY = "ไม่มีงานที่โยกมาให้คุณ · เมื่อ Admin คนอื่นโยกงานมาให้ งานจะขึ้นที่นี่";
/** Steps where the priority still matters (information only, as before CR-085). */
const PRIORITY_STEPS = new Set<TicketStep>(["awaiting_assessment", "awaiting_date", "in_repair", "reworking"]);
const PAGE_SIZE = 20;
const AGES = [{ value: "all", label: "ทั้งหมด" }, { value: "5", label: "5 วันขึ้นไป" }, { value: "7", label: "7 วันขึ้นไป" }];
const FILTER_KEYS = ["owner", "reported", "building", "floor", "category", "priority", "age", "reason", "source", "workBy", "due"] as const;
const WORK_BY = [{ value: "all", label: "ทุกประเภท" }, { value: "in_house", label: "ช่างของบริษัท" }, { value: "outside", label: "ช่างภายนอก / CPO" }];
const SOURCES = [{ value: "all", label: "ทั้งหมด" }, { value: "technician", label: "ส่งช่าง" }, { value: "team", label: "ทีมแก้เอง" }];
const DUES = [{ value: "all", label: "ทั้งหมด" }, { value: "overdue", label: "เลยวันที่คาดว่าจะเสร็จ" }, { value: "soon", label: "ใกล้ครบกำหนด" }, { value: "watch", label: "เลยกำหนด หรือใกล้ครบกำหนด" }];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** CR-099 วันที่แจ้ง: `from..to` (Bangkok days, from ≤ to), else all. */
const readRange = (v: string | null) => { const [from, to] = (v ?? "").split(".."); return isDay(from ?? "") && isDay(to ?? "") && from <= to ? `${from}..${to}` : "all"; };
function reportedOptions(today: string, current: string) {
  const presets = [
    { value: `${today}..${today}`, label: "วันนี้" }, { value: `${addDays(today, -6)}..${today}`, label: "7 วันล่าสุด" },
    { value: `${addDays(today, -29)}..${today}`, label: "30 วันล่าสุด" }, { value: `${today.slice(0, 8)}01..${today}`, label: "เดือนนี้" },
  ];
  const custom = current !== "all" && !presets.some((p) => p.value === current) ? [{ value: current, label: rangeLabel(...(current.split("..") as [string, string])) }] : [];
  return [{ value: "all", label: "ทุกวัน" }, ...presets.filter((p, i) => presets.findIndex((x) => x.value === p.value) === i), ...custom];
}
type SortOption = { value: string; label: string; sort: TicketSort };
const OPEN_SORTS: SortOption[] = [{ value: "oldest", label: "งานเก่าสุดก่อน", sort: "createdAt:asc" }, { value: "newest", label: "งานใหม่สุดก่อน", sort: "createdAt:desc" }];
const ALL_SORTS: SortOption[] = [OPEN_SORTS[1], OPEN_SORTS[0]];
const CLOSED_SORTS: SortOption[] = [
  { value: "closed", label: "ปิดล่าสุดก่อน", sort: "closedAt:desc" },
  { value: "newest", label: "แจ้งล่าสุดก่อน", sort: "createdAt:desc" },
  { value: "oldest", label: "แจ้งเก่าสุดก่อน", sort: "createdAt:asc" },
];
const TRANSFER_SORTS: SortOption[] = [{ value: "moved", label: "โยกมาก่อน", sort: "transferAt:asc" }, ...OPEN_SORTS];
type FilterKey = (typeof FILTER_KEYS)[number];
type Change = (values: Record<string, string | null>) => void;

const oneOf = <T extends string>(list: readonly T[], value: string | null, fallback: T): T => (list.includes(value as T) ? (value as T) : fallback);
const onlyClosed = (s: StatusKey[]) => s.length === 1 && s[0] === "closed";
const hasClosed = (s: StatusKey[]) => s.length === 0 || s.includes("closed");
const sortsOf = (view: View, s: StatusKey[]) => (view === "transfer" ? TRANSFER_SORTS : onlyClosed(s) ? CLOSED_SORTS : hasClosed(s) ? ALL_SORTS : OPEN_SORTS);

export function AdminTicketsScreen() {
  const me = useCurrentUser();
  const params = useSearchParams();
  const q = (params.get("q") ?? "").slice(0, 50);
  const isAdmin = can(me, PERM.ticketTransfer);
  const legacy = params.get("tab");
  const view: View = isAdmin && (params.get("view") ?? (legacy === "transfer" ? "transfer" : null)) === "transfer" ? "transfer" : "all";
  const picked = (params.get("status") ?? (legacy && legacy !== "transfer" ? legacy : "")).split(",");
  const statuses = view === "transfer" ? [] : STATUS_KEYS.filter((k) => picked.includes(k));
  const closedOnly = onlyClosed(statuses);
  const owner = params.get("owner") ?? "";
  const building = params.get("building") ?? "all";
  const values: Record<FilterKey, string> = {
    owner: isAdmin && owner === "me" ? "me" : UUID.test(owner) ? owner : "all",
    reported: readRange(params.get("reported")),
    category: params.get("category") ?? "all",
    building,
    // ชั้น only with one อาคาร picked (CR-099; the dashboard's ชั้น needs its อาคาร too)
    floor: building !== "all" && !building.includes(",") && UUID.test(params.get("floor") ?? "") ? params.get("floor")! : "all",
    source: oneOf(["all", "technician", "team"], params.get("source"), "all"),
    workBy: oneOf(["all", "in_house", "outside"], params.get("workBy"), "all"),
    due: closedOnly ? "all" : oneOf(["all", "overdue", "soon", "watch"], params.get("due"), "all"),
    priority: oneOf(["all", ...PRIORITIES], params.get("priority"), "all"),
    age: closedOnly ? "all" : oneOf(["all", "5", "7"], params.get("age"), "all"),
    reason: closedOnly ? oneOf(["all", ...CLOSED_REASONS], params.get("reason"), "all") : "all",
  };
  const sorts = sortsOf(view, statuses);
  const sort = sorts.find((s) => s.value === params.get("sort")) ?? sorts[0];
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const [draft, setDraft] = useState({ query: q, value: q });
  if (draft.query !== q) setDraft({ query: q, value: q });
  const text = draft.query === q ? draft.value : q;
  const [categories, setCategories] = useState<Category[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [admins, setAdmins] = useState<TransferTarget[]>([]);
  const viewer = seesRepairQueue(me);
  useEffect(() => {
    getCategories().then(setCategories, () => setCategories([]));
    getBuildings().then(setBuildings, () => setBuildings([]));
  }, []);
  useEffect(() => { if (viewer) getAdmins().then(setAdmins, () => setAdmins([])); }, [viewer]);
  // Every filter change starts again at page 1; view / status / filters / search / page live in the URL.
  const change: Change = useCallback((next) => {
    const url = new URL(window.location.href);
    if (!("page" in next)) url.searchParams.delete("page");
    for (const [k, v] of Object.entries(next)) { if (v === null || v === "" || v === "all") url.searchParams.delete(k); else url.searchParams.set(k, v); }
    window.history.replaceState(null, "", url.pathname + url.search);
  }, []);
  // CR-085: an old `tab=` link (dashboard / bell bookmarks) becomes `view=transfer` or `status=…` once.
  useEffect(() => {
    if (legacy) change({ tab: null, ...(legacy === "transfer" ? { view: "transfer" } : { status: legacy }), page: params.get("page") });
  }, [legacy, change, params]);
  useEffect(() => {
    if (text === q) return;
    const timer = window.setTimeout(() => change({ q: text.trim() }), 300);
    return () => window.clearTimeout(timer);
  }, [text, q, change]);

  if (!seesRepairQueue(me)) {
    return <><PageHeader title="งานทั้งหมด" variant="bar" /><ForbiddenState reason="หน้านี้สำหรับ Admin เท่านั้น" /></>;
  }
  const allow = { close: can(me, PERM.ticketCloseAny), handover: can(me, PERM.ticketHandoverAny), transfer: isAdmin };
  const others = admins.filter((a) => !isAdmin || a.id !== me.id);
  const floors = values.building === "all" || values.building.includes(",") ? [] : buildings.find((b) => b.id === values.building)?.floors ?? [];
  const defs: FilterDef[] = [
    ...(isAdmin || others.length || values.owner !== "all" ? [{ key: "owner", label: "งานที่ดูแล", options: [{ value: "all", label: "ทุกงาน" },
      ...(isAdmin ? [{ value: "me", label: "เฉพาะงานที่ฉันดูแล" }] : []),
      ...others.map((a) => ({ value: a.id, label: `งานของ ${a.name}` })),
      ...(values.owner !== "all" && values.owner !== "me" && !others.some((a) => a.id === values.owner) ? [{ value: values.owner, label: "Admin ที่เลือก" }] : [])] }] : []),
    { key: "reported", label: "วันที่แจ้ง", options: reportedOptions(todayBangkok(), values.reported) },
    { key: "building", label: "อาคาร", options: [{ value: "all", label: "ทุกอาคาร" }, ...buildings.map((b) => ({ value: b.id, label: b.name }))] },
    ...(floors.length || values.floor !== "all" ? [{ key: "floor", label: "ชั้น", options: [{ value: "all", label: "ทุกชั้น" }, ...floors.map((f) => ({ value: f.id, label: `ชั้น ${f.name}` })),
      ...(values.floor !== "all" && !floors.some((f) => f.id === values.floor) ? [{ value: values.floor, label: "ชั้นที่เลือก" }] : [])] }] : []),
    { key: "category", label: "หมวดงาน", options: [{ value: "all", label: "ทุกหมวดงาน" }, ...categories.map((c) => ({ value: c.id, label: c.name }))] },
    { key: "priority", label: "ความเร่งด่วน", options: [{ value: "all", label: "ทุกระดับ" }, ...PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))] },
    ...(closedOnly
      ? [{ key: "reason", label: "เหตุผลที่ปิด", options: [{ value: "all", label: "ทุกเหตุผล" }, ...CLOSED_REASONS.map((r) => ({ value: r, label: CLOSED_LABELS[r] }))] }]
      : [{ key: "age", label: "ระยะเวลาที่แจ้ง", options: AGES }, { key: "due", label: "กำหนดเสร็จ", options: DUES }]),
    { key: "source", label: "การแก้ไข", options: SOURCES },
    { key: "workBy", label: "ประเภทช่าง", options: WORK_BY },
  ];
  const filtered = q !== "" || FILTER_KEYS.some((k) => values[k] !== "all");
  const reset = () => { setDraft({ query: q, value: "" }); change({ q: null, ...Object.fromEntries(FILTER_KEYS.map((k) => [k, null])) }); };

  return <>
    <PageHeader title="งานทั้งหมด" variant="service" service="repair" hideTitle />
    <div className="px-4 py-4 lg:px-0 lg:py-0">
      <Board view={view} statuses={statuses} q={q} values={values} sort={sort} page={page} allow={allow} filtered={filtered} change={change} reset={reset}
        toolbar={<ListToolbar search={{ label: "ค้นหาเลขงาน หรือสถานที่", value: text, onChange: (v) => setDraft({ query: q, value: v }) }}
          sort={{ value: sort.value, options: sorts, onChange: (v) => change({ sort: v === sorts[0].value ? null : v }) }}
          filters={{ title: "ตัวกรองงานทั้งหมด", defs, values, onApply: (v) => change(v) }} />} />
    </div>
  </>;
}

/** A table row: the shared ticket cells + the #6 row for the per-row facts and the actions. */
type Row = TicketRow & { src: TicketSummary };

type BoardProps = {
  view: View; statuses: StatusKey[]; q: string; values: Record<FilterKey, string>; sort: SortOption; page: number;
  allow: { close: boolean; handover: boolean; transfer: boolean }; filtered: boolean; change: Change; reset: () => void; toolbar: ReactNode;
};

function Board({ view, statuses, q, values, sort, page, allow, filtered, change, reset, toolbar }: BoardProps) {
  const me = useCurrentUser();
  const key = JSON.stringify({ view, statuses, q, page, sort: sort.sort, ...values });
  const [data, setData] = useState<{ key: string; counts?: TicketCounts; items?: TicketSummary[]; total?: number; error?: unknown }>();
  const [revision, setRevision] = useState(0);
  const [closing, setClosing] = useState<TicketSummary | null>(null);
  const [handingOver, setHandingOver] = useState<TicketSummary | null>(null);
  // CR-065: every result refetches the list and the counts.
  const transfer = useTransferActions(null, () => setRevision((r) => r + 1), () => setRevision((r) => r + 1), me.id);
  useEffect(() => {
    let active = true;
    const f = JSON.parse(key) as { view: View; statuses: StatusKey[]; q: string; page: number; sort: TicketSort } & Record<FilterKey, string>;
    const [from, to] = f.reported === "all" ? [] : f.reported.split("..");
    const base: TicketCountsQuery = {
      scope: "all",
      adminOwner: f.owner === "all" ? undefined : f.owner,
      q: f.q || undefined,
      categoryId: f.category === "all" ? undefined : f.category,
      buildingId: f.building === "all" ? undefined : f.building,
      floorId: f.floor === "all" ? undefined : f.floor,
      priority: f.priority === "all" ? undefined : (f.priority as Priority),
      source: f.source === "all" ? undefined : (f.source as DashboardSource),
      workBy: f.workBy === "all" ? undefined : (f.workBy as DashboardWorkBy),
      dueState: f.due === "all" ? undefined : (f.due as TicketCountsQuery["dueState"]),
      createdFrom: from ? new Date(`${from}T00:00:00+07:00`).toISOString() : undefined,
    };
    // "n วันขึ้นไป" = reported on or before the end of (today − n), Asia/Bangkok (#6 createdTo is inclusive). CR-099: and วันที่แจ้ง.
    const ends = [f.age === "all" ? null : addDays(todayBangkok(), -Number(f.age)), to ?? null].filter((d): d is string => !!d).sort();
    const createdTo = ends.length ? new Date(`${ends[0]}T23:59:59.999+07:00`).toISOString() : undefined;
    // No status picked = every step, closed included (an empty `step` list).
    const step = f.view === "transfer" ? OPEN_STEPS : f.statuses.flatMap((s) => STATUSES[s].steps);
    Promise.all([
      getTicketCounts({ ...base, createdTo }),
      getTickets({
        ...base, createdTo, step: step.length > 0 ? step : undefined, page: f.page, pageSize: PAGE_SIZE,
        closedReason: onlyClosed(f.statuses) && f.reason !== "all" ? (f.reason as ClosedReason) : undefined,
        sort: f.sort, transfer: f.view === "transfer" ? "to_me" : undefined,
      }),
    ]).then(([counts, list]) => { if (active) setData({ key, counts, items: list.items, total: list.meta.total }); },
      (error: unknown) => { if (active) setData((d) => ({ key, counts: d?.counts, error })); });
    return () => { active = false; };
  }, [key, revision]);
  useEffect(() => {
    const reload = () => setRevision((r) => r + 1);
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, []);

  const current = data?.key === key ? data : undefined;
  const ready = !!current?.items && current.error === undefined;
  const counts = data?.counts;
  const total = current?.total ?? 0;
  const toMe = view === "transfer";
  const closedOnly = onlyClosed(statuses);
  const rows: Row[] = (current?.items ?? []).map((t) => ({ ...summaryRow(t), priority: PRIORITY_STEPS.has(t.step) ? t.priority : undefined, createdAt: t.createdAt, src: t }));
  const goTo = (p: number) => { change({ page: p > 1 ? String(p) : null }); window.scrollTo({ top: 0, behavior: "smooth" }); };

  // ---- จัดการงาน: one group, fixed slots (CR-085) ----
  const tip = (label: string, button: ReactNode) => <Tooltip><TooltipTrigger asChild>{button}</TooltipTrigger><TooltipContent>{label}</TooltipContent></Tooltip>;
  const seg = (dense: boolean, tone?: string) => cn("rounded-none border-0 shadow-none focus-visible:z-10 focus-visible:ring-inset", dense ? "size-9" : "size-11", tone ?? "text-muted-foreground hover:bg-secondary hover:text-primary");
  /** The first slot: โยกงาน, the state of a waiting move, or ส่งต่อให้ช่าง on a team job. */
  const moveSlot = (t: TicketSummary, dense: boolean): ReactNode => {
    if (t.status === "team_working" || (t.step === "closed" && t.closedReason === "team_handled")) {
      return allow.handover ? tip("ส่งต่อให้ช่าง (ซ่อมเองไม่ได้)", <Button type="button" variant="ghost" className={seg(dense, "text-destructive hover:bg-destructive/5 hover:text-destructive")}
        onClick={() => setHandingOver(t)} aria-label={`ส่งต่อให้ช่าง ${t.ticketNo}`}><HardHat aria-hidden /></Button>) : null;
    }
    if (t.step === "closed" || !allow.transfer) return null;
    const pending = t.pendingTransfer;
    if (pending?.to.id === me.id) {
      return <Tooltip><DropdownMenu modal={false}><DropdownMenuTrigger asChild><TooltipTrigger asChild>
        <Button type="button" variant="ghost" className={seg(dense, "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")} disabled={transfer.busy}
          aria-label={`${pending.from.name} โยกงาน ${t.ticketNo} มาให้คุณ`}><Inbox aria-hidden /></Button>
      </TooltipTrigger></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 p-1.5">
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{pending.from.name} โยกงานนี้มาให้คุณ</DropdownMenuLabel>
          <DropdownMenuItem className="min-h-11 cursor-pointer" onSelect={() => transfer.accept(t)}><Check className="stroke-primary" aria-hidden />รับงาน</DropdownMenuItem>
          <DropdownMenuItem className="min-h-11 cursor-pointer" onSelect={() => transfer.decline(t)}><X aria-hidden />ไม่รับ</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu><TooltipContent>รอคุณรับงาน</TooltipContent></Tooltip>;
    }
    if (pending?.from.id === me.id) {
      return tip(`รอ ${pending.to.name} รับงาน · กดเพื่อยกเลิกการโยก`, <Button type="button" variant="ghost" className={seg(dense, "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary")}
        disabled={transfer.busy} onClick={() => transfer.cancel(t)} aria-label={`ยกเลิกการโยกงาน ${t.ticketNo} (รอ ${pending.to.name} รับงาน)`}><Hourglass aria-hidden /></Button>);
    }
    if (pending) {
      return tip(`รอ ${pending.to.name} รับงาน`, <Button type="button" variant="ghost" aria-disabled className={seg(dense, "cursor-default bg-muted/60 text-muted-foreground hover:bg-muted/60 hover:text-muted-foreground")}
        aria-label={`งาน ${t.ticketNo} รอ ${pending.to.name} รับงาน`}><Hourglass aria-hidden /></Button>);
    }
    return <Tooltip><TransferMenu canTake={!ownsAlone(t, me.id)} onTake={() => transfer.take(t)} onSend={() => transfer.send(t)}><TooltipTrigger asChild>
      <Button type="button" variant="ghost" className={seg(dense)} aria-label={`โยกงาน ${t.ticketNo}`}><ArrowLeftRight aria-hidden /></Button>
    </TooltipTrigger></TransferMenu><TooltipContent>โยกงาน</TooltipContent></Tooltip>;
  };
  const actions = (row: Row, dense: boolean) => {
    const t = row.src;
    const h = dense ? "h-9" : "h-11";
    const slots: ReactNode[] = toMe
      ? [<Button key="decline" type="button" variant="ghost" className={cn(seg(dense), "w-auto px-3 text-foreground")} disabled={transfer.busy} onClick={() => transfer.decline(t)} aria-label={`ไม่รับงาน ${t.ticketNo}`}><X aria-hidden />ไม่รับ</Button>,
        <Button key="accept" type="button" className={cn(seg(dense, "bg-primary text-primary-foreground hover:bg-primary/90"), "w-auto px-3")} disabled={transfer.busy} onClick={() => transfer.accept(t)} aria-label={`รับงาน ${t.ticketNo}`}><Check aria-hidden />รับงาน</Button>]
      : [moveSlot(t, dense),
        allow.close && t.step !== "closed" ? tip("ปิดงาน", <Button type="button" variant="ghost" onClick={() => setClosing(t)} aria-label={`ปิดงาน ${t.ticketNo}`}
          className={seg(dense, "text-destructive hover:bg-destructive/5 hover:text-destructive")}><CircleX aria-hidden /></Button>) : null];
    return <div role="group" aria-label={`จัดการงาน ${t.ticketNo}`} className="inline-flex shrink-0 items-stretch divide-x overflow-hidden rounded-lg border bg-card shadow-xs">
      {slots.filter(Boolean).map((s, i) => <span key={i} className="flex">{s}</span>)}
      <OpenTicketLink ticket={row} dense={dense} className={cn(h, "rounded-none border-0 bg-transparent focus-visible:ring-inset")} />
    </div>;
  };

  // CR-083: column `Admin ผู้ดูแล` — not on รอคุณรับ (the caption names who moved it) or when only ทีมกำลังแก้ is picked.
  const owners = !toMe && !(statuses.length === 1 && statuses[0] === "team");
  // Priority only where it still matters (รับเรื่อง / รอประเมินงาน / กำลังดำเนินการ), as before CR-085.
  const priorities = !toMe && (statuses.length === 0 || statuses.some((s) => s === "assess" || s === "date" || s === "repair"));
  // Widths (%): the action group needs ~180 px with its padding, so it takes 19 % at 1024 px; the rest give way.
  // Literal classes (Tailwind only sees whole names).
  const w = toMe ? ["w-[23%]", "w-[13%]", "w-[19%]", "w-[15%]", "", "", "w-[30%]"]
    : priorities && owners ? ["w-[20%]", "w-[11%]", "w-[17%]", "w-[12%]", "w-[9%]", "w-[12%]", "w-[19%]"]
    : owners ? ["w-[23%]", "w-[13%]", "w-[18%]", "w-[12%]", "", "w-[14%]", "w-[20%]"]
    : priorities ? ["w-[23%]", "w-[13%]", "w-[18%]", "w-[13%]", "w-[9%]", "", "w-[24%]"]
    : ["w-[26%]", "w-[15%]", "w-[20%]", "w-[14%]", "", "", "w-[25%]"];
  const pct = (i: number) => w[i];
  const columns: Column<Row>[] = [
    { ...ticketColumns.title<Row>(), className: pct(0) },
    { ...ticketColumns.place<Row>(), className: pct(1) },
    { ...ticketColumns.status<Row>((t) => withTransfer(view, t.src)), className: pct(2) },
    { key: "elapsed", header: closedOnly ? "ปิดเมื่อ" : "ระยะเวลาที่แจ้ง", className: pct(3), cell: (t) => <WhenCell row={t} /> },
    ...(priorities ? [{ ...ticketColumns.priority<Row>(), className: pct(4) }] : []),
    ...(owners ? [{ key: "ownerAdmin", header: "Admin ผู้ดูแล", className: pct(5), cell: (t: Row) => <OwnerAdminCell ticket={t.src} meId={me.id} /> }] : []),
    ticketColumns.action<Row>((t) => actions(t, true), "จัดการงาน", cn("text-right", pct(6))),
  ];

  const emptyHint = toMe ? TRANSFER_EMPTY : statuses.length === 0 ? "ยังไม่มีงานแจ้งซ่อม" : statuses.length === 1 ? STATUSES[statuses[0]].empty : "ไม่มีงานในสถานะที่เลือก";
  const waiting = counts?.transferToMe ?? 0;
  const all = counts ? STATUS_KEYS.reduce((n, k) => n + STATUSES[k].count(counts), 0) : undefined;

  return <>
    <ListCard title={toMe ? "งานที่รอคุณรับ" : "งานแจ้งซ่อม"} count={ready ? total : undefined}>
      {allow.transfer && (toMe || waiting > 0) && <TransferStrip toMe={toMe} count={waiting}
        onOpen={() => change({ view: "transfer", status: null, reason: null, age: null, sort: null })}
        onBack={() => change({ view: null, sort: null })} />}
      {!toMe && <ListChips label="สถานะ" all={{ label: "ทั้งหมด", count: all }} value={statuses}
        chips={STATUS_KEYS.map((k) => ({ value: k, label: STATUSES[k].label, dot: STATUSES[k].dot, count: counts ? STATUSES[k].count(counts) : undefined }))}
        onChange={(next) => change({ status: next.join(",") || null, sort: null, reason: null, ...(onlyClosed(next as StatusKey[]) ? { age: null } : {}) })} />}
      {toolbar}
      {ready && <ResultBar>พบ {total} งาน</ResultBar>}
      {current?.error !== undefined
        ? (errorCode(current.error) === "FORBIDDEN" ? <ForbiddenState /> : <div className="border-t px-4 py-6 lg:px-6"><ErrorState variant="inline" title="โหลดงานทั้งหมดไม่สำเร็จ" onRetry={() => setRevision((r) => r + 1)} /></div>)
        : !ready ? <ListSkeleton label="กำลังโหลดงาน" />
        : <>
          <DataTable caption="งานแจ้งซ่อมทั้งหมด" rows={rows} rowKey={(t) => t.id} columns={columns}
            empty={page > 1 ? { hint: "ไม่มีงานในหน้านี้", action: <Button variant="outline" onClick={() => goTo(1)}><RotateCcw aria-hidden />กลับหน้าแรก</Button> }
              : filtered ? { hint: q ? `ไม่พบงานที่ตรงกับ "${q}"` : "ไม่พบงานตามตัวกรองนี้", action: <Button variant="outline" onClick={reset}><RotateCcw aria-hidden />ล้างตัวกรอง</Button> }
              : { hint: emptyHint }}
            card={(t) => <TicketCard ticket={t} caption={withTransfer(view, t.src)}
              meta={t.src.closedAt || owners && t.src.ownerAdmin && t.src.status !== "team_working" ? <>
                {t.src.closedAt && <span className="block">ปิดเมื่อ {listDate(t.src.closedAt)}</span>}
                {owners && t.src.ownerAdmin && t.src.status !== "team_working" && <span className="block truncate">Admin ผู้ดูแล <span className="font-medium text-foreground">{ownerAdminText(t.src.ownerAdmin, me.id).names}</span></span>}
              </> : undefined}
              action={actions(t, false)} />} />
          {rows.length > 0 && <ListFooter page={page} pageSize={PAGE_SIZE} total={total} unit="งาน" onPage={goTo} />}
        </>}
    </ListCard>
    {closing && <CloseTicketDialog ticket={closing} open onOpenChange={(o) => { if (!o) setClosing(null); }}
      onDone={() => { setClosing(null); toast.success(CLOSED_TOAST); setRevision((r) => r + 1); }} />}
    {handingOver && <HandoverDialog ticket={handingOver} open onOpenChange={(o) => { if (!o) setHandingOver(null); }}
      onDone={() => { setHandingOver(null); toast.success("ส่งต่อให้ช่างแล้ว"); setRevision((r) => r + 1); }}
      onStale={() => { setHandingOver(null); setRevision((r) => r + 1); }} />}
    {transfer.dialogs}
  </>;
}

/** CR-085: รอคุณรับ — a strip above the chips while moves wait for this Admin; in the view it leads back. */
function TransferStrip({ toMe, count, onOpen, onBack }: { toMe: boolean; count: number; onOpen: () => void; onBack: () => void }) {
  return <div className="px-3 pt-3 sm:px-4 lg:px-6">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5 sm:px-4">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"><Inbox className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-6 font-semibold">{toMe ? `งานที่ Admin คนอื่นโยกมาให้คุณ ${count} งาน` : `มี ${count} งานที่โยกมาให้คุณ`}</p>
        <p className="text-[13px] leading-5 text-muted-foreground">{toMe ? "กดรับงานเพื่อเป็น Admin ผู้ดูแล หรือไม่รับพร้อมบอกเหตุผล" : "Admin คนอื่นรอให้คุณกดรับงาน หรือไม่รับ"}</p>
      </div>
      {toMe
        ? <Button type="button" variant="outline" className="h-11 bg-card max-sm:w-full" onClick={onBack}><ArrowLeft aria-hidden />กลับไปดูงานทั้งหมด</Button>
        : <Button type="button" className="h-11 max-sm:w-full" onClick={onOpen}>ดูงานที่รอคุณรับ<ChevronRight aria-hidden /></Button>}
    </div>
  </div>;
}

/** ระยะเวลาที่แจ้ง on open rows; a closed row shows when it closed instead. */
function WhenCell({ row }: { row: Row }) {
  const t = row.src;
  if (t.step === "closed") return <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground">
    <CircleCheck className="size-4 shrink-0" aria-hidden />{t.closedAt ? `ปิด ${listDate(t.closedAt)}` : "ปิดแล้ว"}
  </span>;
  return ticketColumns.elapsed<Row>().cell(row);
}

/** CR-083: who looks after the job (owner Admin → category Admins → every Admin), the caller first as `(คุณ)`. */
function OwnerAdminCell({ ticket, meId }: { ticket: TicketSummary; meId: string }) {
  if (!ticket.ownerAdmin || ticket.status === "team_working") return <span className="text-sm text-muted-foreground">–</span>;
  const { names, source } = ownerAdminText(ticket.ownerAdmin, meId);
  return <>
    <span className={cn("block truncate text-sm", ticket.ownerAdmin.kind === "all" ? "text-muted-foreground" : "font-medium")} title={names}>{names}</span>
    <span className="block truncate text-xs leading-5 text-muted-foreground" title={source}>{source}</span>
  </>;
}

/** CR-065: a waiting move reads as one more line under the status (the move slot shows it too). */
function withTransfer(view: View, t: TicketSummary): ReactNode {
  const pending = view === "all" && t.step !== "closed" ? t.pendingTransfer : null;
  if (!pending) return caption(view, t);
  return <>
    {caption(view, t)}
    <span className="mt-1 flex items-center gap-1 truncate font-medium text-primary"><ArrowLeftRight className="size-3.5 shrink-0" aria-hidden /><span className="truncate">รอ {pending.to.name} รับงาน</span></span>
  </>;
}

/** The per-row facts by step (ผู้แจ้ง · ผู้ซ่อม · คาดว่าจะเสร็จ · ส่งกลับ · ปิดอัตโนมัติ · เหตุผล · คะแนน). */
function caption(view: View, t: TicketSummary): ReactNode {
  if (view === "transfer") return t.pendingTransfer ? <>
    <span className="block truncate">โยกจาก {t.pendingTransfer.from.name} · {dateTime(t.pendingTransfer.at)}</span>
    <span className="block truncate" title={t.pendingTransfer.reason}>เหตุผล: {t.pendingTransfer.reason}</span>
  </> : null;
  const fixer = t.technician?.name;
  switch (t.step) {
    case "awaiting_assessment": case "team_working": return `ผู้แจ้ง ${t.reporter.name}`;
    case "awaiting_date": case "in_repair": case "reworking": {
      const late = !!t.expectedDoneOn && t.expectedDoneOn < todayBangkok();
      return <>
        {fixer && <span className="block truncate">ผู้ซ่อม {fixer}</span>}
        {t.expectedDoneOn && <span className={cn("block truncate", late && "font-semibold text-destructive")}>{late ? "เลยกำหนด" : "คาดว่าเสร็จ"} {dayLabel(t.expectedDoneOn)}{t.sendBackCount > 0 && <span className="font-normal text-muted-foreground"> · ส่งกลับ {t.sendBackCount} ครั้ง</span>}</span>}
        {!t.expectedDoneOn && t.workBy && <span className="block truncate font-medium text-warning">ยังไม่ระบุวันเสร็จ</span>}{/* CR-072 */}
      </>;
    }
    case "awaiting_rating": return <>
      {fixer && <span className="block truncate">ผู้ซ่อม {fixer}</span>}
      {t.autoCloseAt && <span className="block truncate">{autoCloseText(t.autoCloseAt)}</span>}
    </>;
    case "closed": return [t.closedReason ? CLOSED_LABELS[t.closedReason] : null, t.rating ? `★ ${t.rating}` : null].filter(Boolean).join(" · ");
  }
}
