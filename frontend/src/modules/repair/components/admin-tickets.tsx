"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftRight, Check, ChevronDown, CircleX, RotateCcw, X } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { ErrorState, ForbiddenState } from "@/components/shared/states";
import { useCurrentUser } from "@/components/shared/me-provider";
import { can, PERM, seesRepairQueue } from "@/lib/platform/permissions";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { getBuildings, getCategories, getTicketCounts, getTickets } from "../api";
import { errorCode } from "../errors";
import { CLOSED_REASONS, PRIORITIES, type Building, type Category, type ClosedReason, type Priority, type TicketCounts, type TicketCountsQuery, type TicketSort, type TicketStep, type TicketSummary } from "../types";
import { DataTable, ListCard, ListFooter, ListSkeleton, ListTabs, ListToolbar, ResultBar, type Column, type FilterDef } from "./list-ui";
import { CloseTicketDialog, CLOSED_TOAST, HandoverButton, HandoverDialog } from "./ticket-actions";
import { autoCloseText } from "./ticket-progress";
import { ownsAlone, TransferMenu, useTransferActions } from "./ticket-transfer";
import { OpenTicketLink, summaryRow, TicketCard, ticketColumns, type TicketRow } from "./ticket-table";
import { addDays, CLOSED_LABELS, dateTime, dayLabel, listDate, ownerAdminText, PRIORITY_LABELS, todayBangkok } from "./ticket-presentation";

// S11 งานทั้งหมด (Stage 3 re-spec, CR-005 + CR-015): repair managers (D-050) see every ticket by step, filter by
// category / building / priority (information only) / closed reason, search by ticket no or place. Open tabs list
// the oldest report first (BR-F22-1); closed lists the newest closed first. `close_any` closes an open ticket
// (F08-B), `handover_any` hands a team job over (F05) — permissions, not role names (CR-007 A).
// CR-046: the S09 list layout (list-ui / ticket-table) — same columns, priority pill, ระยะเวลาที่แจ้ง with a clock,
// filters in the sheet (+ ระยะเวลาที่แจ้ง on open tabs, เหตุผลที่ปิด incl. ทีมดำเนินการเอง on the closed tab), cards
// below `lg`. Per-tab facts (ผู้แจ้ง / ผู้ซ่อม / คาดว่าจะเสร็จ / ส่งกลับ / ปิดอัตโนมัติ / เหตุผล / คะแนน) sit under the status.
// CR-054: its own เรียงลำดับ button beside ตัวกรอง (as S09 / S06, CR-050); the first option of each list is the default.
// CR-065 (F32): a first tab `รอคุณรับ` (moves waiting for this Admin; `transfer` permission) with รับงาน / ไม่รับ per
// row; open tabs add โยกงาน, or the chip `รอ {B} รับ` while a move waits. The default tab stays รับเรื่อง.
// CR-075 (owner 2026-12-08): filter `งานที่ดูแล` (Admins only) — only the tickets this Admin looks after (owner Admin of a
// moved job, else an Admin of its category, set on หมวดงานและอาการ); applies to every tab and its count.
// CR-083 (owner 2026-12-09): column `Admin ผู้ดูแล` (cards: one meta line) on every tab but รอคุณรับ / ทีมกำลังแก้.

// CR-079: tab `ทีมกำลังแก้` — team jobs opened to close later (team_working); no โยกงาน there (nobody to move it from).
// CR-081: tab `รอประเมินงาน` — started without an expected date (awaiting_date), between รับเรื่อง and กำลังดำเนินการ.
type Tab = "transfer" | "assess" | "date" | "repair" | "rating" | "team" | "closed";
const OPEN_STEPS: TicketStep[] = ["awaiting_assessment", "awaiting_date", "in_repair", "reworking", "awaiting_rating"];
const TABS: Record<Tab, { label: string; short?: string; steps: TicketStep[]; count: (c: TicketCounts) => number; empty: string }> = {
  transfer: { label: "รอคุณรับ", steps: OPEN_STEPS, count: (c) => c.transferToMe ?? 0, empty: "ไม่มีงานที่โยกมาให้คุณ · เมื่อ Admin คนอื่นโยกงานมาให้ งานจะขึ้นที่นี่" },
  assess: { label: "รับเรื่อง", steps: ["awaiting_assessment"], count: (c) => c.awaitingAssessment, empty: "ไม่มีงานที่รอช่างเริ่มดำเนินการ" },
  date: { label: "รอประเมินงาน", steps: ["awaiting_date"], count: (c) => c.awaitingDate ?? 0, empty: "ไม่มีงานที่รอประเมินงาน · งานที่ช่างเริ่มโดยยังไม่ระบุวันที่คาดว่าจะเสร็จจะขึ้นที่นี่" },
  repair: { label: "กำลังดำเนินการ", short: "กำลังซ่อม", steps: ["in_repair", "reworking"], count: (c) => c.inRepair, empty: "ไม่มีงานที่ช่างกำลังดำเนินการ" },
  rating: { label: "รอประเมินความพึงพอใจ", short: "รอประเมิน", steps: ["awaiting_rating"], count: (c) => c.resolved, empty: "ไม่มีงานที่รอผู้แจ้งประเมินความพึงพอใจ" },
  team: { label: "ทีมกำลังแก้", steps: ["team_working"], count: (c) => c.teamWorking ?? 0, empty: "ไม่มีงานทีมที่เปิดเคสไว้ · หัวหน้าทีมเปิดเคสไว้ก่อนแล้วปิดงานภายหลังได้" },
  closed: { label: "ปิดแล้ว", steps: ["closed"], count: (c) => c.closed, empty: "ยังไม่มีงานที่ปิดแล้ว" },
};
const TAB_KEYS = Object.keys(TABS) as Tab[];
const PAGE_SIZE = 20;
const AGES = [{ value: "all", label: "ทั้งหมด" }, { value: "5", label: "5 วันขึ้นไป" }, { value: "7", label: "7 วันขึ้นไป" }];
const FILTER_KEYS = ["owner", "category", "building", "priority", "age", "reason"] as const;
type SortOption = { value: string; label: string; sort: TicketSort };
const OPEN_SORTS: SortOption[] = [{ value: "oldest", label: "งานเก่าสุดก่อน", sort: "createdAt:asc" }, { value: "newest", label: "งานใหม่สุดก่อน", sort: "createdAt:desc" }];
const CLOSED_SORTS: SortOption[] = [
  { value: "closed", label: "ปิดล่าสุดก่อน", sort: "closedAt:desc" },
  { value: "newest", label: "แจ้งล่าสุดก่อน", sort: "createdAt:desc" },
  { value: "oldest", label: "แจ้งเก่าสุดก่อน", sort: "createdAt:asc" },
];
const TRANSFER_SORTS: SortOption[] = [{ value: "moved", label: "โยกมาก่อน", sort: "transferAt:asc" }, ...OPEN_SORTS];
const sortsOf = (tab: Tab) => (tab === "closed" ? CLOSED_SORTS : tab === "transfer" ? TRANSFER_SORTS : OPEN_SORTS);
type FilterKey = (typeof FILTER_KEYS)[number];

type Change = (values: Record<string, string | null>) => void;

const oneOf = <T extends string>(list: readonly T[], value: string | null, fallback: T): T => (list.includes(value as T) ? (value as T) : fallback);

export function AdminTicketsScreen() {
  const me = useCurrentUser();
  const params = useSearchParams();
  const q = (params.get("q") ?? "").slice(0, 50);
  const tabs = can(me, PERM.ticketTransfer) ? TAB_KEYS : TAB_KEYS.filter((t) => t !== "transfer");
  const tab = oneOf(tabs, params.get("tab"), "assess");
  const isAdmin = can(me, PERM.ticketTransfer);
  const values: Record<FilterKey, string> = {
    owner: isAdmin && params.get("owner") === "me" ? "me" : "all",
    category: params.get("category") ?? "all",
    building: params.get("building") ?? "all",
    priority: oneOf(["all", ...PRIORITIES], params.get("priority"), "all"),
    age: tab === "closed" ? "all" : oneOf(["all", "5", "7"], params.get("age"), "all"),
    reason: tab === "closed" ? oneOf(["all", ...CLOSED_REASONS], params.get("reason"), "all") : "all",
  };
  const sorts = sortsOf(tab);
  const sort = sorts.find((s) => s.value === params.get("sort")) ?? sorts[0];
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const [draft, setDraft] = useState({ query: q, value: q });
  if (draft.query !== q) setDraft({ query: q, value: q });
  const text = draft.query === q ? draft.value : q;
  const [categories, setCategories] = useState<Category[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  useEffect(() => {
    getCategories().then(setCategories, () => setCategories([]));
    getBuildings().then(setBuildings, () => setBuildings([]));
  }, []);
  // Every filter change starts again at page 1; tab / filters / search / page live in the URL.
  const change: Change = useCallback((next) => {
    const url = new URL(window.location.href);
    if (!("page" in next)) url.searchParams.delete("page");
    for (const [k, v] of Object.entries(next)) { if (v === null || v === "" || v === "all") url.searchParams.delete(k); else url.searchParams.set(k, v); }
    window.history.replaceState(null, "", url.pathname + url.search);
  }, []);
  useEffect(() => {
    if (text === q) return;
    const timer = window.setTimeout(() => change({ q: text.trim() }), 300);
    return () => window.clearTimeout(timer);
  }, [text, q, change]);

  if (!seesRepairQueue(me)) {
    return <><PageHeader title="งานทั้งหมด" variant="bar" /><ForbiddenState reason="หน้านี้สำหรับ Admin เท่านั้น" /></>;
  }
  const allow = { close: can(me, PERM.ticketCloseAny), handover: can(me, PERM.ticketHandoverAny), transfer: can(me, PERM.ticketTransfer) };
  const defs: FilterDef[] = [
    ...(isAdmin ? [{ key: "owner", label: "งานที่ดูแล", options: [{ value: "all", label: "ทุกงาน" }, { value: "me", label: "เฉพาะงานที่ฉันดูแล" }] }] : []),
    { key: "building", label: "อาคาร", options: [{ value: "all", label: "ทุกอาคาร" }, ...buildings.map((b) => ({ value: b.id, label: b.name }))] },
    { key: "category", label: "หมวดงาน", options: [{ value: "all", label: "ทุกหมวดงาน" }, ...categories.map((c) => ({ value: c.id, label: c.name }))] },
    { key: "priority", label: "ความเร่งด่วน", options: [{ value: "all", label: "ทุกระดับ" }, ...PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABELS[p] }))] },
    ...(tab === "closed"
      ? [{ key: "reason", label: "เหตุผลที่ปิด", options: [{ value: "all", label: "ทุกเหตุผล" }, ...CLOSED_REASONS.map((r) => ({ value: r, label: CLOSED_LABELS[r] }))] }]
      : [{ key: "age", label: "ระยะเวลาที่แจ้ง", options: AGES }]),
  ];
  const filtered = q !== "" || FILTER_KEYS.some((k) => values[k] !== "all");
  const reset = () => { setDraft({ query: q, value: "" }); change({ q: null, owner: null, category: null, building: null, priority: null, age: null, reason: null }); };

  return <>
    <PageHeader title="งานทั้งหมด" variant="service" service="repair" hideTitle />
    <div className="px-4 py-4 lg:px-0 lg:py-0">
      <Board tabs={tabs} tab={tab} q={q} values={values} sort={sort} page={page} allow={allow} filtered={filtered} change={change} reset={reset}
        toolbar={<ListToolbar search={{ label: "ค้นหาเลขงาน หรือสถานที่", value: text, onChange: (v) => setDraft({ query: q, value: v }) }}
          sort={{ value: sort.value, options: sorts, onChange: (v) => change({ sort: v === sorts[0].value ? null : v }) }}
          filters={{ title: "ตัวกรองงานทั้งหมด", defs, values, onApply: (v) => change(v) }} />} />
    </div>
  </>;
}

/** A table row: the shared ticket cells + the #6 row for the per-tab facts and the actions. */
type Row = TicketRow & { src: TicketSummary };

type BoardProps = {
  tabs: Tab[]; tab: Tab; q: string; values: Record<FilterKey, string>; sort: SortOption; page: number; allow: { close: boolean; handover: boolean; transfer: boolean };
  filtered: boolean; change: Change; reset: () => void; toolbar: ReactNode;
};

function Board({ tabs, tab, q, values, sort, page, allow, filtered, change, reset, toolbar }: BoardProps) {
  const me = useCurrentUser();
  const key = JSON.stringify({ tab, q, page, sort: sort.sort, ...values });
  const [data, setData] = useState<{ key: string; counts?: TicketCounts; items?: TicketSummary[]; total?: number; error?: unknown }>();
  const [revision, setRevision] = useState(0);
  const [closing, setClosing] = useState<TicketSummary | null>(null);
  const [handingOver, setHandingOver] = useState<TicketSummary | null>(null);
  // CR-065: every result refetches the list and the counts.
  const transfer = useTransferActions(null, () => setRevision((r) => r + 1), () => setRevision((r) => r + 1), me.id);
  useEffect(() => {
    let active = true;
    const f = JSON.parse(key) as { tab: Tab; q: string; page: number; sort: TicketSort } & Record<FilterKey, string>;
    const base: TicketCountsQuery = {
      scope: "all",
      adminOwner: f.owner === "me" ? "me" : undefined,
      q: f.q || undefined,
      categoryId: f.category === "all" ? undefined : f.category,
      buildingId: f.building === "all" ? undefined : f.building,
      priority: f.priority === "all" ? undefined : (f.priority as Priority),
    };
    // Open tabs: "n วันขึ้นไป" = reported on or before the end of (today − n), Asia/Bangkok (#6 createdTo is inclusive).
    const createdTo = f.age === "all" ? undefined : new Date(`${addDays(todayBangkok(), -Number(f.age))}T23:59:59+07:00`).toISOString();
    Promise.all([
      getTicketCounts({ ...base, createdTo }),
      getTickets({
        ...base, createdTo, step: TABS[f.tab].steps, page: f.page, pageSize: PAGE_SIZE,
        closedReason: f.tab === "closed" && f.reason !== "all" ? (f.reason as ClosedReason) : undefined,
        sort: f.sort, transfer: f.tab === "transfer" ? "to_me" : undefined,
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
  const canClose = allow.close && tab !== "closed" && tab !== "transfer";
  const open = tab !== "closed";
  // Priority is information only on the open work tabs (as before); closed rows show when they closed instead.
  const rows: Row[] = (current?.items ?? []).map((t) => ({ ...summaryRow(t), priority: tab === "assess" || tab === "repair" ? t.priority : undefined, createdAt: open ? t.createdAt : undefined, src: t }));
  const size = (dense: boolean): "sm" | "default" => (dense ? "sm" : "default");
  const actions = (t: TicketSummary, dense: boolean) => <>
    {/* CR-065: the receiver decides here; open tabs move a job or show who it waits for */}
    {tab === "transfer" && <>
      <Button type="button" variant="outline" size={size(dense)} className={cn(!dense && "h-11")} disabled={transfer.busy} onClick={() => transfer.decline(t)} aria-label={`ไม่รับงาน ${t.ticketNo}`}><X aria-hidden />ไม่รับ</Button>
      <Button type="button" size={size(dense)} className={cn(!dense && "h-11")} disabled={transfer.busy} onClick={() => transfer.accept(t)} aria-label={`รับงาน ${t.ticketNo}`}><Check aria-hidden />รับงาน</Button>
    </>}
    {/* owner 2026-12-02: in the table it is an icon with a tooltip, so the action column never spills over ความเร่งด่วน */}
    {/* CR-084: โยกงาน opens a menu — โยกมาที่ฉัน / โยกให้ Admin คนอื่น */}
    {tab !== "transfer" && tab !== "closed" && tab !== "team" && allow.transfer && !t.pendingTransfer && (dense
      ? <Tooltip><TransferMenu canTake={!ownsAlone(t, me.id)} onTake={() => transfer.take(t)} onSend={() => transfer.send(t)}><TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon-lg" aria-label={`โยกงาน ${t.ticketNo}`}><ArrowLeftRight aria-hidden /></Button>
        </TooltipTrigger></TransferMenu><TooltipContent>โยกงาน</TooltipContent></Tooltip>
      : <TransferMenu canTake={!ownsAlone(t, me.id)} onTake={() => transfer.take(t)} onSend={() => transfer.send(t)}>
          <Button type="button" variant="ghost" className="h-11" aria-label={`โยกงาน ${t.ticketNo}`}><ArrowLeftRight aria-hidden />โยกงาน<ChevronDown className="opacity-60" aria-hidden /></Button>
        </TransferMenu>)}
    {canClose && (dense
      ? <Tooltip><TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon-lg" onClick={() => setClosing(t)} aria-label={`ปิดงาน ${t.ticketNo}`}
            className="text-destructive hover:bg-destructive/5 hover:text-destructive"><CircleX aria-hidden /></Button>
        </TooltipTrigger><TooltipContent>ปิดงาน</TooltipContent></Tooltip>
      : <Button type="button" variant="ghost" onClick={() => setClosing(t)} aria-label={`ปิดงาน ${t.ticketNo}`}
          className="h-11 text-destructive hover:bg-destructive/5 hover:text-destructive"><CircleX aria-hidden />ปิดงาน</Button>)}
    {allow.handover && (t.closedReason === "team_handled" || t.status === "team_working") && <HandoverButton size={dense ? "sm" : "default"} className={cn(!dense && "h-11")} onClick={() => setHandingOver(t)} />}
  </>;
  const goTo = (p: number) => { change({ page: p > 1 ? String(p) : null }); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const toMe = tab === "transfer";
  // CR-083: column `Admin ผู้ดูแล` — not on รอคุณรับ (the caption names who moved it) or ทีมกำลังแก้ (no Admin works a team job).
  const owners = !toMe && tab !== "team";
  const columns: Column<Row>[] = [
    // owner 2026-12-02: on รอคุณรับ (no priority column) ไม่รับ · รับงาน · ดูงาน sit on one line — the action column takes the room
    { ...ticketColumns.title<Row>(), className: toMe ? "w-[23%]" : owners ? "w-[21%]" : "w-[26%]" }, { ...ticketColumns.place<Row>(), className: toMe ? "w-[13%]" : owners ? "w-[12%]" : "w-[15%]" },
    { ...ticketColumns.status<Row>((t) => withTransfer(tab, t.src)), ...(owners ? { className: "w-[17%]" } : {}) },
    open ? { ...ticketColumns.elapsed<Row>(), ...(toMe ? { className: "w-[14%]" } : owners ? { className: "w-[13%]" } : {}) }
      : { key: "closedAt", header: "ปิดเมื่อ", className: "w-[13%]", cell: (t) => <span className="text-sm">{t.src.closedAt ? listDate(t.src.closedAt) : "–"}</span> },
    ...(tab === "assess" || tab === "repair" ? [ticketColumns.priority<Row>()] : []),
    ...(owners ? [{ key: "ownerAdmin", header: "Admin ผู้ดูแล", className: "w-[13%]", cell: (t: Row) => <OwnerAdminCell ticket={t.src} meId={me.id} /> }] : []),
    ticketColumns.action<Row>((t) => <div className={cn("flex items-center justify-end gap-1", toMe ? "flex-nowrap" : "flex-wrap")}>{actions(t.src, true)}<OpenTicketLink ticket={t} dense /></div>, "จัดการงาน", toMe ? "w-[31%] text-right" : owners ? "w-[14%] text-right" : "w-[20%] text-right"),
  ];

  return <>
    <ListCard title="งานแจ้งซ่อม" count={ready ? total : undefined}>
      <ListTabs label="ขั้นของงาน" value={tab} fill onChange={(v) => change({ tab: v === "assess" ? null : v, reason: null, age: null, sort: null })}
        tabs={tabs.map((t) => ({ value: t, label: TABS[t].label, short: TABS[t].short, count: counts && t !== "closed" ? TABS[t].count(counts) : undefined, alert: t === "transfer" && !!counts && TABS[t].count(counts) > 0 }))} />
      {toolbar}
      {ready && <ResultBar>พบ {total} งาน</ResultBar>}
      {current?.error !== undefined
        ? (errorCode(current.error) === "FORBIDDEN" ? <ForbiddenState /> : <div className="border-t px-4 py-6 lg:px-6"><ErrorState variant="inline" title="โหลดงานทั้งหมดไม่สำเร็จ" onRetry={() => setRevision((r) => r + 1)} /></div>)
        : !ready ? <ListSkeleton label="กำลังโหลดงาน" />
        : <>
          <DataTable caption="งานแจ้งซ่อมทั้งหมด" rows={rows} rowKey={(t) => t.id} columns={columns}
            empty={page > 1 ? { hint: "ไม่มีงานในหน้านี้", action: <Button variant="outline" onClick={() => goTo(1)}><RotateCcw aria-hidden />กลับหน้าแรก</Button> }
              : filtered ? { hint: q ? `ไม่พบงานที่ตรงกับ "${q}"` : "ไม่พบงานตามตัวกรองนี้", action: <Button variant="outline" onClick={reset}><RotateCcw aria-hidden />ล้างตัวกรอง</Button> }
              : { hint: TABS[tab].empty }}
            card={(t) => <TicketCard ticket={t} caption={withTransfer(tab, t.src)}
              meta={!open && t.src.closedAt || owners && t.src.ownerAdmin ? <>
                {!open && t.src.closedAt && <span className="block">ปิดเมื่อ {listDate(t.src.closedAt)}</span>}
                {owners && t.src.ownerAdmin && <span className="block truncate">Admin ผู้ดูแล <span className="font-medium text-foreground">{ownerAdminText(t.src.ownerAdmin, me.id).names}</span></span>}
              </> : undefined}
              action={<>{actions(t.src, false)}<OpenTicketLink ticket={t} /></>} />} />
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

/** CR-083: who looks after the job (owner Admin → category Admins → every Admin), the caller first as `(คุณ)`. */
function OwnerAdminCell({ ticket, meId }: { ticket: TicketSummary; meId: string }) {
  if (!ticket.ownerAdmin) return <span className="text-sm text-muted-foreground">–</span>;
  const { names, source } = ownerAdminText(ticket.ownerAdmin, meId);
  return <>
    <span className={cn("block truncate text-sm", ticket.ownerAdmin.kind === "all" ? "text-muted-foreground" : "font-medium")} title={names}>{names}</span>
    <span className="block truncate text-xs leading-5 text-muted-foreground" title={source}>{source}</span>
  </>;
}

/** CR-065: on the open tabs a waiting move reads as one more line under the status (not in the narrow action column). */
function withTransfer(tab: Tab, t: TicketSummary): ReactNode {
  const pending = tab !== "transfer" && tab !== "closed" ? t.pendingTransfer : null;
  if (!pending) return caption(tab, t);
  return <>
    {caption(tab, t)}
    <span className="mt-1 flex items-center gap-1 truncate font-medium text-primary"><ArrowLeftRight className="size-3.5 shrink-0" aria-hidden /><span className="truncate">รอ {pending.to.name} รับงาน</span></span>
  </>;
}

/** The per-tab facts the old table columns held (ผู้แจ้ง · ผู้ซ่อม · คาดว่าจะเสร็จ · ส่งกลับ · ปิดอัตโนมัติ · เหตุผล · คะแนน). */
function caption(tab: Tab, t: TicketSummary): ReactNode {
  const fixer = t.technician?.name;
  switch (tab) {
    case "transfer": return t.pendingTransfer ? <>
      <span className="block truncate">โยกจาก {t.pendingTransfer.from.name} · {dateTime(t.pendingTransfer.at)}</span>
      <span className="block truncate" title={t.pendingTransfer.reason}>เหตุผล: {t.pendingTransfer.reason}</span>
    </> : null;
    case "assess": return `ผู้แจ้ง ${t.reporter.name}`;
    case "repair": {
      const late = !!t.expectedDoneOn && t.expectedDoneOn < todayBangkok();
      return <>
        {fixer && <span className="block truncate">ผู้ซ่อม {fixer}</span>}
        {t.expectedDoneOn && <span className={cn("block truncate", late && "font-semibold text-destructive")}>{late ? "เลยกำหนด" : "คาดว่าเสร็จ"} {dayLabel(t.expectedDoneOn)}{t.sendBackCount > 0 && <span className="font-normal text-muted-foreground"> · ส่งกลับ {t.sendBackCount} ครั้ง</span>}</span>}
        {!t.expectedDoneOn && t.workBy && <span className="block truncate font-medium text-warning">ยังไม่ระบุวันเสร็จ</span>}{/* CR-072 */}
      </>;
    }
    case "rating": return <>
      {fixer && <span className="block truncate">ผู้ซ่อม {fixer}</span>}
      {t.autoCloseAt && <span className="block truncate">{autoCloseText(t.autoCloseAt)}</span>}
    </>;
    case "closed": return [t.closedReason ? CLOSED_LABELS[t.closedReason] : null, t.rating ? `★ ${t.rating}` : null].filter(Boolean).join(" · ");
  }
}
