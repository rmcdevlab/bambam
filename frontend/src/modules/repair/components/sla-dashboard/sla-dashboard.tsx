"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight, Building2, CalendarCheck, CalendarClock, CalendarSync, ChartColumn, ChartPie, CircleCheck, ClipboardList, Clock3, Download, HardHat,
  Hourglass, Info, LayoutGrid, ListChecks, MapPin, RotateCw, Star, Stethoscope, Table2, Target, Timer, TrendingUp, TriangleAlert,
} from "lucide-react";
import { useCurrentUser } from "@/components/shared/me-provider";
import { MascotPanel } from "@/components/shared/mascot";
import { PriorityBadge } from "@/components/shared/priority-indicator";
import { EmptyState, ErrorState, ForbiddenState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { initials } from "@/lib/platform/roles";
import { seesRepairQueue } from "@/lib/platform/permissions";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getSlaDashboard } from "../../api";
import { errorCode } from "../../errors";
import type { DashboardQuery, DashboardWatchItem, SlaDashboard } from "../../types";
import { periodSearch, type PeriodQuery } from "@/lib/dashboard-period";
import { CategoryTile } from "../category-icon";
import { dayLabel, ticketHref } from "../ticket-presentation";
import { DashboardFilters } from "./dashboard-filters";
import { AgingChart, Donut, TrendChart, type DonutPart } from "./sla-charts";

// CR-074 แดชบอร์ด (owner 2026-12-08) = mockup `docs/modules/repair/ui/mockups/dashboard-sla.html`: page heading +
// รีเฟรช / ส่งออก · filter bar (owner 2026-12-11, `dashboard-filters.tsx`; was a FilterPill row) · 3 KPI panels · แนวโน้ม / สถานะ /
// อายุงาน charts · SLA Watchlist + ความพึงพอใจ + BAM Smart Insights. Every number comes from #44. For whoever sees S11.
// CR-076 (owner 2026-12-09): SLA = the expected date the technician set (no settings); filter การแก้ไข (ส่งช่าง / ทีมแก้เอง);
// rankings โซน (อาคาร · ชั้น) / หมวดงาน / อาการ; the SLA Watchlist carries the underlined SLA explanation → settings อีเมลแจ้งเตือน (owner 2026-12-09).
// Order (owner 2026-12-09): KPIs · charts · Watchlist + ความพึงพอใจ · the three rankings · BAM Smart Insights last (full width).

const QUEUE = "/repair/admin/queue";
/** S11 status chips for every open step (งานคงค้าง). */
const OPEN_STATUSES = "assess,date,repair,rating,team";

/**
 * repair CR-099 (owner 2026-12-24): every link to งานทั้งหมด (S11) carries the dashboard's filters, so the list shows the
 * tickets the number counted — วันที่แจ้ง = the period, อาคาร / ชั้น / ประเภทงาน / ผู้รับผิดชอบ / ประเภทช่าง / การแก้ไข —
 * plus the figure's own status (`status`) or SLA state (`due`).
 */
export function queueHref(data: Pick<SlaDashboard, "period">, q: DashboardQuery, extra: Record<string, string> = {}) {
  const p = new URLSearchParams();
  p.set("reported", `${data.period.from}..${data.period.to}`);
  if (q.buildingId) p.set("building", q.buildingId);
  if (q.buildingId && q.floorId) p.set("floor", q.floorId);
  if (q.categoryId) p.set("category", q.categoryId);
  if (q.adminId) p.set("owner", q.adminId);
  if (q.workBy) p.set("workBy", q.workBy);
  if (q.source) p.set("source", q.source);
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return `${QUEUE}?${p.toString().replaceAll("%2C", ",")}`;
}
const QueueQuery = createContext<DashboardQuery>({});
/** The S11 link for this dashboard view (the filters as picked). */
function useQueueHref(data: SlaDashboard) {
  const q = useContext(QueueQuery);
  return (extra?: Record<string, string>) => queueHref(data, q, extra);
}
/** CR-076: the SLA e-mail conditions on settings อีเมลแจ้งเตือน. */
export const SLA_RULES_HREF = "/settings/email#sla-reminder";
const SLA_EXPLAINED = "SLA = รับเคสภายใน 24 ชม. ทำการ และซ่อมเสร็จภายในวันที่คาดว่าจะเสร็จที่ช่างกำหนด · นับเฉพาะวันทำการ (จันทร์–ศุกร์ ไม่รวมวันหยุด)"; // CR-095
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const pctText = (met: number, of: number) => (of ? `${((met / of) * 100).toFixed(1)}%` : "—");
/** Thai runs into a Thai label, but a number gets a space before it ("ใน 30 วันล่าสุด"). */
const gap = (label: string) => (/^\d/.test(label) ? ` ${label}` : label);
const pctNum = (met: number, of: number) => (of ? (met / of) * 100 : 0);

// repair CR-092 (owner 2026-12-18): the page sits in the แดชบอร์ด frame (heading + service tabs, `DashboardFrame`) as
// the แจ้งซ่อม tab (/dashboard/repair). CR-091: the period comes from and goes back to the URL, so the tabs keep it.
export function SlaDashboardScreen({ initialPeriod = { period: "30d" } }: { initialPeriod?: PeriodQuery }) {
  const me = useCurrentUser();
  const [query, setQuery] = useState<DashboardQuery>({ ...initialPeriod });
  const [data, setData] = useState<SlaDashboard | null>(null);
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  // The request being shown; `loading` while the latest one (query + revision) has not answered yet.
  const key = `${JSON.stringify(query)}#${revision}`;
  const [answered, setAnswered] = useState<string | null>(null);
  const loading = answered !== key;
  const allowed = seesRepairQueue(me);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    getSlaDashboard(query).then(
      (r) => { if (active) { setData(r); setError(undefined); setAnswered(key); } },
      (err: unknown) => { if (active) { setError(err); setAnswered(key); } },
    );
    return () => { active = false; };
  }, [query, key, allowed]);

  const set = useCallback((patch: Partial<DashboardQuery>) => setQuery((q) => ({ ...q, ...patch })), []);
  const { period, month, from, to } = query;
  useEffect(() => {
    // CR-091: keep the period in the address (the service tabs and a reload read it); the App Router picks up replaceState.
    const search = periodSearch({ period, month, from, to });
    if (window.location.search.replace(/^\?/, "") !== search) window.history.replaceState(window.history.state, "", `${window.location.pathname}${search ? `?${search}` : ""}`);
  }, [period, month, from, to]);

  if (!allowed || errorCode(error) === "FORBIDDEN") return <ForbiddenState reason="แดชบอร์ดสำหรับผู้ที่ดูแลงานแจ้งซ่อมทั้งหมด" />;
  return (
    <div>
      <div className="mb-4.5 flex flex-wrap items-center gap-x-6 gap-y-3.5">
        <div className="min-w-64 flex-1">
          <p className="text-sm text-muted-foreground">ภาพรวมงานบริการพื้นที่สำนักงาน และประสิทธิภาพการให้บริการ (SLA)</p>
        </div>
        {data && <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground"><Clock3 className="size-3.75" aria-hidden />อัปเดตล่าสุด {formatDateTime(data.generatedAt)} น.</span>}
        <div className="flex gap-2">
          <Button variant="outline" className="h-11" onClick={() => setRevision((r) => r + 1)} disabled={loading}><RotateCw className={cn(loading && "animate-spin motion-reduce:animate-none")} aria-hidden />รีเฟรช</Button>
          <Button variant="outline" className="h-11" onClick={() => data && exportCsv(data)} disabled={!data}><Download aria-hidden />ส่งออก</Button>
        </div>
      </div>

      <DashboardFilters data={data} query={query} set={set} />

      {error && !data ? <div className="rounded-2xl border bg-card shadow-card"><ErrorState onRetry={() => setRevision((r) => r + 1)} /></div>
        : !data ? <DashboardSkeleton />
          : <div className={cn("transition-opacity", loading && "opacity-60")} aria-busy={loading}>
            <QueueQuery.Provider value={query}>
            <Kpis data={data} />
            <section aria-label="แนวโน้มและงานคงค้าง" className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <TrendPanel data={data} />
              <StatusPanel data={data} />
              <AgingPanel data={data} />
            </section>
            {/* owner 2026-12-09: Watchlist + ratings · the zone / category / symptom rankings · Insights last */}
            {/* owner 2026-12-11: the ratings panel stretches to the Watchlist's height (no empty space under it) */}
            <section className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
              <WatchPanel data={data} />
              <RatingPanel data={data} />
            </section>
            <section aria-label="พื้นที่ หมวดงาน และอาการที่แจ้งบ่อย" className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <ZonesPanel data={data} />
              <CategoriesPanel data={data} />
              <SymptomsPanel data={data} />
            </section>
            <InsightsPanel data={data} />
            </QueueQuery.Provider>
          </div>}
    </div>
  );
}

// ---- building blocks ----

function Panel({ icon: Icon, tone = "primary", title, sub, end, children, className, id }: {
  icon: typeof Star; tone?: "primary" | "attention" | "success" | "gold"; title: string; sub?: string; end?: ReactNode; children: ReactNode; className?: string; id: string;
}) {
  const tile = { primary: "bg-primary/10 text-primary", attention: "bg-attention/10 text-attention", success: "bg-success/10 text-success", gold: "bg-gold/15 text-warning" }[tone];
  return <article aria-labelledby={id} className={cn("min-w-0 overflow-hidden rounded-2xl border bg-card shadow-card", className)}>
    <div className="flex flex-wrap items-center gap-2.5 px-4.5 pt-4.5 pb-3">
      <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-[10px]", tile)}><Icon className="size-4.5" /></span>
      <h2 id={id} className="min-w-0 flex-1 text-base leading-6 font-semibold">{title}{sub && <span className="block text-xs leading-4.5 font-normal text-muted-foreground">{sub}</span>}</h2>
      {end}
    </div>
    {children}
  </article>;
}

function Metric({ icon: Icon, label, value, unit, foot, meter, tone }: {
  icon?: typeof Star; label: string; value: string | number; unit?: string; foot?: ReactNode; meter?: number; tone?: "primary" | "attention" | "success";
}) {
  const ink = tone === "primary" ? "text-primary" : tone === "attention" ? "text-attention" : tone === "success" ? "text-success" : "";
  const track = tone === "success" ? "bg-success/15" : tone === "attention" ? "bg-attention/15" : "bg-primary/15";
  const fill = tone === "success" ? "bg-success" : tone === "attention" ? "bg-attention" : "bg-primary";
  // Rows label · value · meter · foot sit on the panel's subgrid, so values line up even when one label wraps (owner 2026-12-09).
  return <div className="row-span-4 grid min-w-0 grid-rows-subgrid content-start border-r px-4.5 last:border-r-0 xl:px-3.5 xl:first:pl-4.5 xl:last:pr-4.5 max-sm:px-3.5 max-sm:nth-[2n]:border-r-0 max-sm:nth-3:pt-4">
    <span className="flex items-center gap-1.5 text-[13px] leading-5 text-muted-foreground">{Icon && <Icon className="size-3.5" aria-hidden />}{label}</span>
    <span className={cn("mt-1 text-[28px] leading-tight font-semibold tracking-tight tabular-nums sm:text-[34px]", ink)}>
      {value}{unit && <small className="ml-1 text-[15px] font-medium tracking-normal text-muted-foreground">{unit}</small>}
    </span>
    {meter !== undefined ? <div className={cn("mt-2 h-1.5 self-start overflow-hidden rounded-full", track)} role="img" aria-label={`${meter.toFixed(1)} เปอร์เซ็นต์`}>
      <i className={cn("block h-full rounded-full", fill)} style={{ width: `${Math.min(100, meter)}%` }} />
    </div> : <span aria-hidden />}
    {foot ? <span className="mt-0.5 text-xs leading-4.5 text-muted-foreground">{foot}</span> : <span aria-hidden />}
  </div>;
}

/** CR-096 เลื่อนแผน: how many of the card's jobs had their expected date moved (at least once), as a row under the figures. */
function RescheduledRow({ count, of, ofLabel }: { count: number; of: number; ofLabel: string }) {
  return <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t px-4.5 py-2.75 text-[13px] leading-5">
    <CalendarSync className="size-3.75 shrink-0 text-muted-foreground" aria-hidden />
    <span className="text-muted-foreground">เลื่อนแผน</span>
    <b className="font-semibold tabular-nums">{count} งาน</b>
    {of > 0 && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{pctText(count, of)} ของ{ofLabel}</span>}
  </p>;
}

const Metrics = ({ children, cols }: { children: ReactNode; cols: 2 | 3 }) =>
  <div className={cn("grid gap-y-0 pt-0.5 pb-4.5", cols === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2")}>{children}</div>;

const GoLink = ({ href, label }: { href: string; label: string }) =>
  <Button asChild variant="ghost" size="icon" className="size-9 text-muted-foreground"><Link href={href} aria-label={label}><ArrowRight aria-hidden /></Link></Button>;

function ViewToggle({ table, onChange }: { table: boolean; onChange: (t: boolean) => void }) {
  return <Button variant="ghost" size="icon" className={cn("size-11 text-muted-foreground", table && "bg-secondary text-primary")} aria-pressed={table}
    aria-label={table ? "ดูเป็นกราฟ" : "ดูเป็นตาราง"} title={table ? "ดูเป็นกราฟ" : "ดูเป็นตาราง"} onClick={() => onChange(!table)}>
    {table ? <ChartColumn aria-hidden /> : <Table2 aria-hidden />}
  </Button>;
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return <table className="w-full border-collapse text-[13px] tabular-nums">
    <thead><tr>{head.map((h, i) => <th key={h} scope="col" className={cn("border-b px-1 py-1.75 text-xs font-semibold text-muted-foreground", i ? "text-right" : "text-left")}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr key={String(r[0])}>{r.map((c, i) => <td key={i} className={cn("border-b px-1 py-1.75", i ? "text-right" : "text-left")}>{c}</td>)}</tr>)}</tbody>
  </table>;
}

// ---- KPI row ----

function Kpis({ data }: { data: SlaDashboard }) {
  // owner 2026-12-09: no foot under จำนวนงาน (change vs previous period / ทีมแก้เอง) or รับเคสภายใน SLA (average hours · m of n). CR-095: 24 working hours.
  const k = data.kpis, href = useQueueHref(data);
  const of = (m: { met: number; measured: number }) => (m.measured ? `${m.met} จาก ${m.measured} งาน` : "ยังไม่มีงานที่วัดได้");
  return <section aria-label="ตัวชี้วัดหลัก" className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-[1.08fr_1fr_1.25fr]">
    <Panel id="kpi-reported" icon={ClipboardList} title="งานแจ้งทั้งหมด" sub={`งานที่แจ้งใน${gap(data.period.label)}`} end={<GoLink href={href()} label="ดูรายการงานแจ้งทั้งหมด" />}>
      <Metrics cols={2}>
        <Metric label="จำนวนงาน" value={k.reported} unit="งาน" />
        <Metric icon={Timer} label="รับเคสภายใน 24 ชม. ทำการ" tone="primary" value={pctText(k.response.met, k.response.measured)}
          meter={k.response.measured ? pctNum(k.response.met, k.response.measured) : undefined} />
      </Metrics>
    </Panel>
    {/* CR-096: งานคงค้าง = reported in the period and still open (a month without reports has none) · + เลื่อนแผน */}
    <Panel id="kpi-open" icon={Hourglass} tone="attention" title="งานคงค้าง" sub={`งานที่แจ้งใน${gap(data.period.label)} ที่ยังไม่ปิดงาน`} className="flex flex-col" end={<GoLink href={href({ status: OPEN_STATUSES })} label="ดูงานคงค้าง" />}>
      <Metrics cols={2}>
        <Metric label="จำนวนงาน" value={k.open} unit="งาน" foot={k.oldestOpenDays === null ? "ไม่มีงานคงค้าง" : `เก่าสุด ${k.oldestOpenDays < 1 ? "วันนี้" : `${k.oldestOpenDays} วัน`}`} />
        <Metric icon={TriangleAlert} label="เลยวันที่คาดว่าจะเสร็จ" tone="attention" value={k.overdueOpen} unit="งาน"
          foot={k.open ? <span className="inline-flex h-5.5 items-center rounded-full bg-attention/10 px-2 font-semibold text-attention">{pctText(k.overdueOpen, k.open)} ของงานคงค้าง</span> : undefined} />
      </Metrics>
      <RescheduledRow count={k.rescheduledOpen} of={k.open} ofLabel="งานคงค้าง" />
    </Panel>
    <Panel id="kpi-closed" icon={CircleCheck} tone="success" title="งานปิดแล้ว" sub={`งานที่แจ้งใน${gap(data.period.label)} ที่ปิดงานแล้ว`} className="flex flex-col md:col-span-2 xl:col-span-1" end={<GoLink href={href({ status: "closed" })} label="ดูงานปิดแล้ว" />}>
      <Metrics cols={3}>
        <Metric label="จำนวนงาน" value={k.closed} unit="งาน" />
        <Metric icon={Target} label="อัตราการปิดงาน" tone="success" value={pctText(k.closed, k.reported)} meter={k.reported ? pctNum(k.closed, k.reported) : undefined} foot={`${k.closed} จาก ${k.reported} งาน`} />
        <Metric icon={CalendarCheck} label="ปิดงานตามแผน" tone="success" value={pctText(k.resolution.met, k.resolution.measured)}
          meter={k.resolution.measured ? pctNum(k.resolution.met, k.resolution.measured) : undefined} foot={`เสร็จภายในวันที่คาดว่าจะเสร็จ · ${of(k.resolution)}`} />
      </Metrics>
      <RescheduledRow count={k.rescheduledClosed} of={k.closed} ofLabel="งานปิดแล้ว" />
    </Panel>
  </section>;
}

// ---- charts row ----

/** CR-091: the trend ends in the period's last month — this month for the presets, else e.g. "6 เดือน ถึง ก.ย. 2569". */
function trendSub(data: SlaDashboard) {
  const last = data.trend.at(-1)?.month;
  if (!last || last === data.today.slice(0, 7)) return "6 เดือนล่าสุด · เดือนนี้นับถึงวันนี้";
  const [y, m] = last.split("-").map(Number);
  return `6 เดือน ถึง ${MONTHS[m - 1]} ${y + 543}`;
}

function TrendPanel({ data }: { data: SlaDashboard }) {
  const [table, setTable] = useState(false);
  const points = data.trend.map((t, i) => {
    const [y, m] = t.month.split("-").map(Number), last = i === data.trend.length - 1;
    return { label: MONTHS[m - 1], tipLabel: `${MONTHS[m - 1]} ${y + 543}${last && data.period.to === data.today ? ` (ถึง ${dayLabel(data.today)})` : ""}`, reported: t.reported, closed: t.closed };
  });
  return <Panel id="chart-trend" icon={TrendingUp} title="แนวโน้มงานแจ้งซ่อมและปิดงาน" sub={trendSub(data)} className="md:col-span-2 xl:col-span-1" end={<ViewToggle table={table} onChange={setTable} />}>
    {!table && <div className="flex flex-wrap gap-x-4 gap-y-1 px-4.5 pb-2 text-[12.5px]">
      <span className="inline-flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-[3px] bg-primary" />รับแจ้ง</span>
      <span className="inline-flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-[3px] bg-primary/55" />ปิดงานแล้ว</span>
      {/* owner 2026-12-09: the % ปิดงาน trend line (right axis) */}
      <span className="inline-flex items-center gap-1.5"><i aria-hidden className="relative h-0.5 w-4 rounded-full bg-success after:absolute after:top-1/2 after:left-1/2 after:size-2 after:-translate-1/2 after:rounded-full after:bg-success" />% ปิดงาน (แกนขวา)</span>
    </div>}
    <div className="px-4.5 pb-4">
      {table ? <DataTable head={["เดือน", "รับแจ้ง", "ปิดงานแล้ว", "% ปิดงาน"]} rows={points.map((p) => [p.tipLabel, p.reported, p.closed, pctText(p.closed, p.reported)])} />
        : <TrendChart data={points} />}
    </div>
  </Panel>;
}

function StatusPanel({ data }: { data: SlaDashboard }) {
  const s = data.steps, now = Date.parse(data.generatedAt), href = useQueueHref(data);
  const oldest = s.oldestAwaitingAssessmentAt ? Math.floor((now - Date.parse(s.oldestAwaitingAssessmentAt)) / 86_400_000) : null;
  const close = s.nextAutoCloseAt ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(s.nextAutoCloseAt)) : null;
  const parts: (DonutPart & { sub: string; dot: string; href: string })[] = [
    { key: "assess", label: "รับเคส", count: s.awaitingAssessment, fill: "fill-status-new", dot: "bg-status-new", href: href({ status: "assess" }),
      sub: oldest === null ? "รอช่างเริ่มดำเนินการ" : `รอช่างเริ่มดำเนินการ · เก่าสุด ${oldest < 1 ? "วันนี้" : `${oldest} วัน`}` },
    { key: "date", label: "รอประเมินงาน", count: s.awaitingDate ?? 0, fill: "fill-status-awaiting-date", dot: "bg-status-awaiting-date", href: href({ status: "date" }),
      sub: "ยังไม่ระบุวันที่คาดว่าจะเสร็จ" }, // CR-081
    { key: "repair", label: "รับเรื่อง/กำลังดำเนินการ", count: s.inRepair + s.reworking, fill: "fill-status-in-progress", dot: "bg-status-in-progress", href: href({ status: "repair" }),
      sub: `รวมส่งกลับให้แก้ ${s.reworking} งาน` },
    // CR-079 open team jobs (owner 2026-12-11): counted in งานคงค้าง, so the donut shows them too.
    { key: "team", label: "ทีมกำลังแก้ไข", count: s.teamWorking ?? 0, fill: "fill-status-in-progress/45", dot: "bg-status-in-progress/45", href: href({ status: "team" }),
      sub: "หัวหน้าทีมเปิดเคสไว้ · ไม่ส่งถึงช่าง" },
    { key: "rating", label: "รอประเมินความพึงพอใจ", count: s.awaitingRating, fill: "fill-status-resolved", dot: "bg-status-resolved", href: href({ status: "rating" }),
      sub: close ? `ปิดอัตโนมัติเร็วสุด${close <= data.today ? "วันนี้" : dayLabel(close)}` : "ไม่มีงานรอประเมิน" },
  ];
  const total = parts.reduce((n, p) => n + p.count, 0);
  return <Panel id="chart-status" icon={ChartPie} title="สถานะงานคงค้าง" sub="แยกตามขั้นตอนงาน" end={<GoLink href={href({ status: OPEN_STATUSES })} label="ดูงานคงค้าง" />}>
    <div className="grid items-center gap-4 px-4.5 pt-1.5 pb-4 min-[480px]:grid-cols-[148px_minmax(0,1fr)]">
      <div className="justify-self-center" role="img" aria-label={`งานคงค้าง ${total} งาน: ${parts.map((p) => `${p.label} ${p.count} งาน`).join(", ")}`}>
        <Donut parts={parts} centerLabel="งานคงค้าง" />
      </div>
      <div className="min-w-0">
        {parts.map((p) => <Link key={p.key} href={p.href} className="group flex items-center gap-2 border-t py-2.25 outline-none first:border-t-0 focus-visible:ring-3 focus-visible:ring-ring/40">
          <span aria-hidden className={cn("mt-2 size-2 shrink-0 self-start rounded-xs", p.dot)} />
          <span className="min-w-0 flex-1 text-[13px] leading-5 group-hover:text-primary">{p.label}<small className="block text-[11.5px] leading-4.25 text-muted-foreground">{p.sub}</small></span>
          <span className="text-right leading-tight"><span className="block text-lg font-semibold tabular-nums">{p.count}</span><span className="block text-xs text-muted-foreground tabular-nums">{pctText(p.count, total)}</span></span>
        </Link>)}
      </div>
    </div>
  </Panel>;
}

function AgingPanel({ data }: { data: SlaDashboard }) {
  const [table, setTable] = useState(false);
  const total = data.aging.reduce((n, a) => n + a.count, 0), href = useQueueHref(data);
  return <Panel id="chart-aging" icon={CalendarClock} tone="attention" title="อายุงานคงค้าง" sub="นับจากวันที่แจ้งถึงวันนี้"
    end={<div className="flex items-center gap-1"><ViewToggle table={table} onChange={setTable} /><GoLink href={href({ status: OPEN_STATUSES, sort: "oldest" })} label="ดูงานคงค้าง เก่าสุดก่อน" /></div>}>
    <div className="px-4.5 pb-4">
      {table ? <DataTable head={["อายุงาน", "จำนวน", "สัดส่วน"]} rows={data.aging.map((a) => [a.label, a.count, pctText(a.count, total)])} />
        : <AgingChart data={data.aging} total={total} />}
    </div>
  </Panel>;
}

// ---- rankings (CR-076) ----

type RankRow = { key: string; label: ReactNode; sub?: ReactNode; count: number; share: number; lead?: ReactNode };

/** A ranked list: one bar per row in the primary hue (magnitude only), the count and share as text beside it. */
function RankList({ rows, label, empty }: { rows: RankRow[]; label: string; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  if (!rows.length) return <p className="border-t px-4.5 py-6 text-sm text-muted-foreground">{empty}</p>;
  return <ol aria-label={label} className="grid gap-0.5 px-4.5 pb-4">
    {rows.map((r, i) => <li key={r.key} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2.5 border-t py-2.25 first:border-t-0">
      <span className="text-xs font-semibold text-muted-foreground tabular-nums">{i + 1}</span>
      <span className="flex min-w-0 items-center gap-2.5">
        {r.lead}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] leading-5 font-semibold">{r.label}</span>
          {r.sub && <small className="block truncate text-[11.5px] leading-4.25 text-muted-foreground">{r.sub}</small>}
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-primary/12" aria-hidden><i className="block h-full rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} /></span>
        </span>
      </span>
      <span className="text-right leading-tight"><span className="block text-base font-semibold tabular-nums">{r.count}</span><span className="block text-xs text-muted-foreground tabular-nums">{r.share}%</span></span>
    </li>)}
  </ol>;
}

function ZonesPanel({ data }: { data: SlaDashboard }) {
  return <Panel id="rank-zones" icon={MapPin} title="โซนที่แจ้งซ่อมมากที่สุด" sub={`อาคาร · ชั้น · งานที่แจ้งใน${gap(data.period.label)}`}>
    <RankList label="โซนที่แจ้งซ่อมมากที่สุด" empty="ยังไม่มีงานแจ้งในช่วงนี้"
      rows={data.breakdown.zones.map((z) => ({ key: `${z.building}|${z.floor}`, label: `${z.building} · ชั้น ${z.floor}`, count: z.count, share: z.share,
        sub: z.topRoom ? `แจ้งบ่อย: ${z.topRoom.name} (${z.topRoom.count})` : undefined }))} />
  </Panel>;
}

function CategoriesPanel({ data }: { data: SlaDashboard }) {
  return <Panel id="rank-categories" icon={LayoutGrid} title="หมวดงานที่แจ้งบ่อย" sub={`พร้อมอาการที่พบบ่อยของแต่ละหมวด · ${data.period.label}`}>
    <RankList label="หมวดงานที่แจ้งบ่อย" empty="ยังไม่มีงานแจ้งในช่วงนี้"
      rows={data.breakdown.categories.map((c) => ({ key: c.name, label: c.name, count: c.count, share: c.share,
        lead: <CategoryTile icon={c.icon ?? undefined} className="size-7.5 rounded-lg" iconClassName="size-4" />,
        sub: c.topSymptom ? `อาการที่พบบ่อย: ${c.topSymptom.name} (${c.topSymptom.count})` : undefined }))} />
  </Panel>;
}

function SymptomsPanel({ data }: { data: SlaDashboard }) {
  return <Panel id="rank-symptoms" icon={Stethoscope} tone="attention" title="อาการที่พบบ่อยที่สุด" sub={`อาการที่ผู้แจ้งเลือก · ${data.period.label}`}>
    <RankList label="อาการที่พบบ่อยที่สุด" empty="ยังไม่มีอาการที่ถูกเลือกในช่วงนี้"
      rows={data.breakdown.symptoms.map((x) => ({ key: `${x.category}|${x.name}`, label: x.name, sub: x.category, count: x.count, share: x.share }))} />
  </Panel>;
}

// ---- watchlist ----

type WatchTab = "all" | "overdue" | "soon";

function slaBadge(w: DashboardWatchItem) {
  if (w.status === "overdue") return <span className="inline-flex h-6 items-center gap-1.25 rounded-full bg-attention/10 px-2.25 text-[12.5px] font-semibold whitespace-nowrap text-attention"><TriangleAlert className="size-3.25" aria-hidden />เลยกำหนด {w.daysLate} วันทำการ</span>;
  return <span className="inline-flex h-6 items-center gap-1.25 rounded-full bg-status-new/10 px-2.25 text-[12.5px] font-semibold whitespace-nowrap text-status-new"><Clock3 className="size-3.25" aria-hidden />ครบกำหนด{w.daysLate === 0 ? "วันนี้" : w.daysLate === -1 ? "พรุ่งนี้" : " " + dayLabel(w.expectedDoneOn)}</span>;
}

function WatchPanel({ data }: { data: SlaDashboard }) {
  const [tab, setTab] = useState<WatchTab>("all");
  const list = useMemo(() => data.watch.items.filter((w) => tab === "all" || w.status === tab), [data, tab]);
  const total = tab === "all" ? data.watch.overdue + data.watch.soon : tab === "overdue" ? data.watch.overdue : data.watch.soon;
  const shown = list.slice(0, 6), href = useQueueHref(data);
  const tabs: { key: WatchTab; label: string; n: number; tone?: string }[] = [
    { key: "all", label: "ทั้งหมด", n: data.watch.overdue + data.watch.soon },
    { key: "overdue", label: "เลยกำหนด", n: data.watch.overdue, tone: "bg-attention/10 text-attention" },
    { key: "soon", label: "ใกล้ครบกำหนด", n: data.watch.soon, tone: "bg-status-new/10 text-status-new" },
  ];
  return <Panel id="watch-title" icon={ListChecks} tone="attention" title="SLA Watchlist" sub="งานที่ใกล้ถึงหรือเลยวันที่คาดว่าจะเสร็จ เรียงจากเร่งด่วนที่สุด" className="flex flex-col"
    end={<div role="tablist" aria-label="กรองงานที่ต้องติดตาม" className="flex w-full gap-1 overflow-x-auto rounded-xl border bg-card p-1 sm:w-auto">
      {tabs.map((t) => <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
        className={cn("inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium whitespace-nowrap text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30",
          tab === t.key && "bg-secondary font-semibold text-secondary-foreground hover:bg-secondary")}>
        {t.label}<span className={cn("grid h-5 min-w-5.5 place-items-center rounded-md px-1.5 text-xs font-semibold tabular-nums", t.tone ?? "bg-muted text-muted-foreground")}>{t.n}</span>
      </button>)}
    </div>}>
    <p className="-mt-1 flex items-center gap-1.5 px-4.5 pb-3 text-[13px] text-muted-foreground">
      <Info className="size-3.75 shrink-0" aria-hidden />
      {data.canSeeEmailRules
        ? <Link href={SLA_RULES_HREF} className="rounded-sm underline underline-offset-3 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30">{SLA_EXPLAINED}</Link>
        : SLA_EXPLAINED}
    </p>
    {shown.length === 0 ? <EmptyState className="border-t py-8" title={tab === "soon" ? "ไม่มีงานใกล้ครบกำหนด" : tab === "overdue" ? "ไม่มีงานเลยกำหนด" : "ไม่มีงานที่ต้องติดตาม"} hint="งานทุกงานยังอยู่ภายในวันที่คาดว่าจะเสร็จ" />
        : <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13.5px] max-md:block">
            <thead className="max-md:hidden"><tr className="border-y bg-muted/60 text-left text-[12.5px] text-muted-foreground">
              {["เลขที่งาน", "เรื่อง / ประเภทงาน", "พื้นที่", "ผู้รับผิดชอบ", "ความเร่งด่วน", "สถานะ SLA"].map((h, i) => <th key={h} scope="col" className={cn("px-2.5 py-2.5 font-semibold whitespace-nowrap", i === 0 && "pl-4.5", i === 5 && "pr-4.5")}>{h}</th>)}
            </tr></thead>
            <tbody className="max-md:block">{shown.map((w) => <WatchRow key={w.id} w={w} />)}</tbody>
          </table>
        </div>}
    <Link href={href({ due: tab === "all" ? "watch" : tab })} className="mt-auto flex items-center gap-1.5 border-t px-4.5 py-3 text-[13px] font-semibold text-primary outline-none hover:bg-muted/50 focus-visible:bg-muted">
      <span className="mr-auto font-normal text-muted-foreground">แสดง {shown.length} จาก {total} งาน</span>
      ดูรายการทั้งหมด<ArrowRight className="size-3.5" aria-hidden />
    </Link>
  </Panel>;
}

function WatchRow({ w }: { w: DashboardWatchItem }) {
  const place = [w.floor && `ชั้น ${w.floor}`, w.room].filter(Boolean).join(" · ");
  const href = ticketHref(w.id);
  return <tr className="relative border-b transition-colors last:border-b-0 hover:bg-secondary/55 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1.5 max-md:px-4 max-md:py-3.5">
    <td className="py-3 pr-2.5 pl-4.5 align-middle max-md:p-0">
      <Link href={href} className="text-[13.5px] font-semibold tracking-wide whitespace-nowrap text-primary outline-none after:absolute after:inset-0 focus-visible:underline">{w.ticketNo}</Link>
    </td>
    <td className="px-2.5 py-3 align-middle max-md:col-span-2 max-md:row-start-2 max-md:p-0">
      <div className="flex min-w-40 items-center gap-2.5">
        <CategoryTile icon={w.category?.icon} className="size-7.5 rounded-lg" iconClassName="size-4" />
        <span className="min-w-0"><b className="block leading-5 font-semibold">{w.title}</b><small className="block text-xs leading-4.5 text-muted-foreground">{w.category?.name ?? "อื่น ๆ"}</small></span>
      </div>
    </td>
    <td className="min-w-30 px-2.5 py-3 align-middle max-md:col-span-2 max-md:p-0 max-md:text-[12.5px]">
      {w.building}<small className="block text-xs text-muted-foreground max-md:inline max-md:before:content-['_·_']">{place}</small>
    </td>
    <td className="px-2.5 py-3 align-middle max-md:col-span-2 max-md:p-0 max-md:text-[12.5px]">
      <div className="flex items-center gap-2 whitespace-nowrap">
        <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold", w.responsible.kind === "in_house" ? "bg-secondary text-primary" : "bg-muted text-muted-foreground")}>
          {w.responsible.kind === "in_house" ? initials(w.responsible.name) : <HardHat className="size-3.5" />}
        </span>
        <span className="leading-4.5">{w.responsible.name}<small className="block text-[11.5px] text-muted-foreground">{w.responsible.kind === "in_house" ? "ช่างของบริษัท" : w.responsible.kind === "outside" ? "ช่างภายนอก" : "รอช่างเริ่มดำเนินการ"}</small></span>
      </div>
    </td>
    <td className="px-2.5 py-3 align-middle max-md:col-span-2 max-md:p-0"><PriorityBadge priority={w.priority} /></td>
    <td className="py-3 pr-4.5 pl-2.5 align-middle whitespace-nowrap max-md:col-start-2 max-md:row-start-1 max-md:p-0 max-md:text-right">
      {slaBadge(w)}<span className="mt-1 block text-xs text-muted-foreground tabular-nums">คาดว่าเสร็จ {dayLabel(w.expectedDoneOn, true)}</span>
    </td>
  </tr>;
}

// ---- side ----

/**
 * Owner 2026-12-11: same figures (average, 5→1 distribution, rating rate), laid out to fill the panel. Beside the Watchlist (xl)
 * it stretches to the Watchlist's height: score · distribution rows (spread over the free height) · rate. Full width (below xl)
 * it reads left to right: score | distribution | rate (container query, so it follows the panel's width, not the screen).
 */
function RatingPanel({ data }: { data: SlaDashboard }) {
  const r = data.rating, max = Math.max(1, ...r.distribution.map((d) => d.count));
  const rounded = r.average === null ? 0 : Math.round(r.average);
  return <Panel id="rating-title" icon={Star} tone="gold" title="ความพึงพอใจของผู้ใช้งาน" sub="คะแนนที่ผู้แจ้งให้หลังปิดงาน" className="flex flex-col">
    <div className="@container flex flex-1 flex-col px-4.5 pb-4.5">
      <div className="flex flex-1 flex-col gap-4 @2xl:grid @2xl:grid-cols-[13rem_minmax(0,1fr)_14rem] @2xl:items-stretch @2xl:gap-0">
        <div className="flex items-center gap-4 rounded-xl bg-gold/10 px-4 py-3.5 @2xl:flex-col @2xl:items-start @2xl:justify-center @2xl:gap-2 @2xl:px-5">
          <p className="text-5xl leading-none font-semibold tracking-tight tabular-nums">{r.average?.toFixed(1) ?? "—"}<small className="ml-1.5 text-lg font-medium tracking-normal text-muted-foreground">/ 5</small></p>
          <div className="grid gap-1">
            <span className="flex gap-0.5 text-gold" role="img" aria-label={r.average === null ? "ยังไม่มีคะแนน" : `คะแนนเฉลี่ย ${r.average.toFixed(1)} จาก 5 ดาว`}>
              {[1, 2, 3, 4, 5].map((i) => <Star key={i} aria-hidden className={cn("size-4.5", i <= rounded && "fill-current")} strokeWidth={1.5} />)}
            </span>
            <span className="text-xs text-muted-foreground">คะแนนเฉลี่ย</span>
          </div>
        </div>
        <ul aria-label="การกระจายคะแนน" className="flex flex-1 flex-col justify-evenly gap-2.5 @2xl:justify-center @2xl:px-8">
          {r.distribution.map((d) => <li key={d.stars} className="grid gap-1.5">
            <span className="flex items-center gap-1.5 text-[13px] leading-5">
              <Star aria-hidden className="size-3.5 fill-gold text-gold" strokeWidth={1.5} />
              <span className="flex-1">{d.stars} ดาว</span>
              <span className={cn("font-semibold tabular-nums", !d.count && "font-normal text-muted-foreground")}>{d.count}</span>
            </span>
            <span aria-hidden className="h-2 overflow-hidden rounded-full bg-gold/15"><i className="block h-full rounded-full bg-gold" style={{ width: `${(d.count / max) * 100}%` }} /></span>
          </li>)}
        </ul>
        <div className="grid content-center gap-2 border-t pt-3.5 @2xl:border-t-0 @2xl:border-l @2xl:pt-0 @2xl:pl-8">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-[13px] leading-5">อัตราการประเมิน</span>
            <b className="text-[22px] leading-none font-semibold tabular-nums">{pctText(r.rated, r.closed)}</b>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-primary/12" role="img" aria-label={`ประเมินแล้ว ${pctText(r.rated, r.closed)}`}>
            <i className="block h-full rounded-full bg-primary" style={{ width: `${pctNum(r.rated, r.closed)}%` }} />
          </span>
          <small className="text-xs text-muted-foreground">{r.rated} จาก {r.closed} งานที่ปิดแล้ว</small>
        </div>
      </div>
    </div>
  </Panel>;
}

function InsightsPanel({ data }: { data: SlaDashboard }) {
  const k = data.kpis, i = data.insights;
  const items: { icon: typeof Star; body: ReactNode }[] = [];
  if (k.overdueOpen) items.push({ icon: TriangleAlert, body: <>มี<b className="font-semibold">งานเลยกำหนด {k.overdueOpen} งาน</b> แนะนำให้ติดตามเร่งด่วน</> });
  if (data.watch.soon) items.push({ icon: Clock3, body: <><b className="font-semibold">ใกล้ครบกำหนด {data.watch.soon} งาน</b> ภายในวันนี้และวันทำการถัดไป</> });
  if (i.topCategory) items.push({ icon: LayoutGrid, body: <>ประเภทที่แจ้งมากที่สุดคือ<b className="font-semibold"> {i.topCategory.name}</b> {i.topCategory.count} งาน ({i.topCategory.share}%)</> });
  if (i.topSymptom) items.push({ icon: Stethoscope, body: <>อาการที่พบบ่อยที่สุดคือ<b className="font-semibold"> {i.topSymptom.name}</b> ({i.topSymptom.category}) {i.topSymptom.count} งาน</> });
  if (i.topZone) items.push({ icon: MapPin, body: <><b className="font-semibold">{i.topZone.name}</b> แจ้งซ่อมมากที่สุด {i.topZone.count} งาน</> });
  if (i.topPlace) items.push({ icon: Building2, body: <><b className="font-semibold">{i.topPlace.name}</b> มีงานคงค้างมากที่สุด {i.topPlace.count} งาน</> });
  return <MascotPanel as="section" pose="guide" size={[64, 64]} aria-label="BAM Smart Insights" className="gap-y-3 px-4.5 py-4.5 sm:px-4.5 sm:py-4.5 [&>div:last-child]:w-full"
    aside={<ul className="grid w-full gap-2 md:grid-cols-2 xl:grid-cols-3">
      {items.length === 0 ? <li className="rounded-xl border border-white/12 bg-white/9 px-3 py-2.5 text-[13.5px]">ยังไม่มีประเด็นที่ต้องติดตามในช่วงนี้</li>
        : items.map((it, n) => <li key={n} className="flex gap-2.5 rounded-xl border border-white/12 bg-white/9 px-3 py-2.5 text-[13.5px] leading-5.25">
          <it.icon className="mt-0.5 size-4.5 shrink-0 text-primary-foreground/85" aria-hidden /><span>{it.body}</span>
        </li>)}
    </ul>}>
    <h2 className="text-base leading-6 font-semibold">BAM Smart Insights</h2>
    <p className="text-xs text-primary-foreground/80">สรุปประเด็นสำคัญจากข้อมูลช่วงนี้</p>
  </MascotPanel>;
}

function DashboardSkeleton() {
  return <div aria-busy="true" aria-label="กำลังโหลดแดชบอร์ด" className="space-y-4">
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}</div>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>
    <Skeleton className="h-80 rounded-2xl" />
  </div>;
}

/** ส่งออก: the figures on screen + the watchlist as CSV (UTF-8 with BOM so Excel reads Thai). */
function exportCsv(d: SlaDashboard) {
  const k = d.kpis, cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    ["แดชบอร์ด BAMBAM", d.period.label, `${d.period.from} ถึง ${d.period.to}`],
    [], ["ตัวชี้วัด", "ค่า"],
    ["งานแจ้งทั้งหมด", k.reported], ["ทีมแก้เอง", k.teamHandled], ["รับเคสภายใน 24 ชม. ทำการ", pctText(k.response.met, k.response.measured)],
    ["เวลาเริ่มดำเนินการเฉลี่ย (ชม.)", k.response.averageHours ?? "—"],
    ["งานคงค้าง", k.open], ["เลยวันที่คาดว่าจะเสร็จ", k.overdueOpen], ["งานคงค้างที่เลื่อนแผน", k.rescheduledOpen],
    ["งานปิดแล้ว", k.closed], ["ปิดอัตโนมัติ", k.autoClosed], ["งานปิดแล้วที่เลื่อนแผน", k.rescheduledClosed],
    ["อัตราการปิดงาน", pctText(k.closed, k.reported)], ["ปิดงานตามแผน (ภายในวันที่คาดว่าจะเสร็จ)", pctText(k.resolution.met, k.resolution.measured)],
    ["คะแนนความพึงพอใจเฉลี่ย", d.rating.average ?? "—"],
    [], ["โซนที่แจ้งซ่อมมากที่สุด"], ["อาคาร", "ชั้น", "จำนวน", "สัดส่วน %", "ห้องที่แจ้งบ่อย"],
    ...d.breakdown.zones.map((z) => [z.building, z.floor, z.count, z.share, z.topRoom ? `${z.topRoom.name} (${z.topRoom.count})` : ""]),
    [], ["หมวดงานที่แจ้งบ่อย"], ["หมวดงาน", "จำนวน", "สัดส่วน %", "อาการที่พบบ่อย"],
    ...d.breakdown.categories.map((c) => [c.name, c.count, c.share, c.topSymptom ? `${c.topSymptom.name} (${c.topSymptom.count})` : ""]),
    [], ["อาการที่พบบ่อย"], ["อาการ", "หมวดงาน", "จำนวน", "สัดส่วน %"], ...d.breakdown.symptoms.map((x) => [x.name, x.category, x.count, x.share]),
    [], ["SLA Watchlist"], ["เลขที่งาน", "เรื่อง", "ประเภทงาน", "อาคาร", "ชั้น", "ห้อง", "ผู้รับผิดชอบ", "ความเร่งด่วน", "คาดว่าจะเสร็จ (SLA)", "สถานะ"],
    ...d.watch.items.map((w) => [w.ticketNo, w.title, w.category?.name ?? "อื่น ๆ", w.building, w.floor, w.room ?? "", w.responsible.name, w.priority, w.expectedDoneOn,
      w.status === "overdue" ? `เลยกำหนด ${w.daysLate} วันทำการ` : w.daysLate === 0 ? "ครบกำหนดวันนี้" : w.daysLate === -1 ? "ครบกำหนดพรุ่งนี้" : `ครบกำหนด ${dayLabel(w.expectedDoneOn)}`]),
  ];
  const blob = new Blob(["﻿" + lines.map((l) => l.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `bambam-dashboard-${d.today}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
