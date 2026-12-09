"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// CR-074 แดชบอร์ด charts (mockup `ui/mockups/dashboard-sla.html`; dataviz rules): one y-axis, thin columns with a 4px
// rounded top on a square baseline, a 2px surface gap between parts, recessive grid, a hover / focus tooltip on every
// mark, and a table view for every chart (the toggle lives in the panel). Colours = app tokens (CSS variables), checked
// with the palette validator: primary / success and status-new / in-progress / resolved all pass in light mode.

/** Width of a box (ResizeObserver) so the SVG draws at 1:1 and the text keeps its size. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Column with a 4px rounded top and a square base. */
const colPath = (x: number, y: number, w: number, h: number) => {
  if (h <= 0) return "";
  const r = Math.min(4, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};
/** A round axis maximum and 4 ticks. */
function scale(max: number) {
  const raw = Math.max(1, max) * 1.1, pow = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => raw / s <= 4) ?? pow * 10;
  const top = Math.ceil(raw / step) * step;
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) };
}

type Tip = { x: number; y: number; body: ReactNode } | null;

function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return <div role="tooltip" className="pointer-events-none absolute z-20 min-w-36 -translate-x-1/2 -translate-y-full rounded-lg border bg-card px-2.5 py-2 text-[12.5px] leading-5 shadow-raised"
    style={{ left: tip.x, top: tip.y - 8 }}>{tip.body}</div>;
}
export function TipRow({ swatch, label, value }: { swatch?: string; label: string; value: ReactNode }) {
  return <div className="flex items-center gap-1.5">
    <i aria-hidden className={cn("size-2 rounded-xs", swatch ?? "bg-transparent")} /><span>{label}</span>
    <span className="ml-auto pl-3 font-semibold tabular-nums">{value}</span>
  </div>;
}

export type TrendPoint = { label: string; tipLabel: string; reported: number; closed: number };

/** แนวโน้ม: รับแจ้ง / ปิดงาน grouped columns per month, % ปิดงาน as text under each month (no second axis). */
export function TrendChart({ data }: { data: TrendPoint[] }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip>(null);
  const [hover, setHover] = useState<number | null>(null);
  const H = 236, L = 34, R = 4, T = 14, B = 52, ph = H - T - B, pw = Math.max(0, W - L - R);
  const { top, ticks } = scale(Math.max(...data.map((d) => d.reported)));
  const y = (v: number) => T + ph - (v / top) * ph;
  const slot = pw / Math.max(1, data.length), bw = Math.max(4, Math.min(18, (slot - 18) / 2));
  const pct = (d: TrendPoint) => (d.reported ? (d.closed / d.reported) * 100 : 0);
  return <div ref={ref} className="relative" onMouseLeave={() => { setTip(null); setHover(null); }}>
    {W > 0 && <svg width={W} height={H} role="img" aria-label={`กราฟแนวโน้มงานรับแจ้งและปิดงาน ${data.length} เดือน`}>
      {ticks.map((t) => <g key={t}>
        <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={t ? "stroke-border" : "stroke-input"} />
        <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={11.5} className="fill-muted-foreground tabular-nums">{t}</text>
      </g>)}
      <text x={L - 8} y={H - 10} textAnchor="end" fontSize={11} className="fill-muted-foreground">%ปิด</text>
      {data.map((d, i) => {
        const cx = L + slot * i + slot / 2;
        const show = (e: { clientX: number; clientY: number } | null) => {
          const box = ref.current!.getBoundingClientRect();
          setHover(i);
          setTip({ x: e ? e.clientX - box.left : cx, y: e ? e.clientY - box.top : T + 30, body: <>
            <b className="mb-0.5 block font-semibold">{d.tipLabel}</b>
            <TipRow swatch="bg-primary" label="รับแจ้ง" value={d.reported} />
            <TipRow swatch="bg-success" label="ปิดงานแล้ว" value={d.closed} />
            <TipRow label="% ปิดงาน" value={`${pct(d).toFixed(1)}%`} />
          </> });
        };
        return <g key={d.label}>
          {hover === i && <rect x={L + slot * i} y={T} width={slot} height={ph} className="fill-muted" opacity={0.6} />}
          <path d={colPath(cx - bw - 1, y(d.reported), bw, y(0) - y(d.reported))} className="fill-primary" />
          <path d={colPath(cx + 1, y(d.closed), bw, y(0) - y(d.closed))} className="fill-success" />
          <text x={cx} y={H - B + 18} textAnchor="middle" fontSize={12} className="fill-muted-foreground">{d.label}</text>
          <text x={cx} y={H - 10} textAnchor="middle" fontSize={12} fontWeight={600} className="fill-foreground tabular-nums">{d.reported ? `${pct(d).toFixed(0)}%` : "—"}</text>
          <rect x={L + slot * i} y={T} width={slot} height={ph + 22} fill="transparent" tabIndex={0} className="outline-none focus-visible:stroke-ring"
            aria-label={`${d.tipLabel} รับแจ้ง ${d.reported} ปิดงาน ${d.closed}`}
            onMouseMove={(e) => show(e)} onFocus={() => show(null)} onBlur={() => { setTip(null); setHover(null); }} />
        </g>;
      })}
    </svg>}
    <Tooltip tip={tip} />
  </div>;
}

/** อายุงานคงค้าง: one series, the value on each column's cap. */
export function AgingChart({ data, total }: { data: { label: string; count: number }[]; total: number }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip>(null);
  const H = 236, L = 28, R = 4, T = 22, B = 30, ph = H - T - B, pw = Math.max(0, W - L - R);
  const { top, ticks } = scale(Math.max(...data.map((d) => d.count)));
  const y = (v: number) => T + ph - (v / top) * ph;
  const slot = pw / Math.max(1, data.length), bw = Math.max(4, Math.min(24, slot - 16));
  return <div ref={ref} className="relative" onMouseLeave={() => setTip(null)}>
    {W > 0 && <svg width={W} height={H} role="img" aria-label="อายุงานคงค้าง">
      {ticks.map((t) => <g key={t}>
        <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={t ? "stroke-border" : "stroke-input"} />
        <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={11.5} className="fill-muted-foreground tabular-nums">{t}</text>
      </g>)}
      {data.map((d, i) => {
        const cx = L + slot * i + slot / 2;
        const show = (e: { clientX: number; clientY: number } | null) => {
          const box = ref.current!.getBoundingClientRect();
          setTip({ x: e ? e.clientX - box.left : cx, y: e ? e.clientY - box.top : y(d.count), body: <>
            <b className="mb-0.5 block font-semibold">อายุ {d.label}</b>
            <TipRow swatch="bg-primary" label="งานคงค้าง" value={`${d.count} งาน`} />
            <TipRow label="สัดส่วน" value={total ? `${((d.count / total) * 100).toFixed(1)}%` : "—"} />
          </> });
        };
        return <g key={d.label}>
          <path d={colPath(cx - bw / 2, y(d.count), bw, y(0) - y(d.count))} className="fill-primary" />
          <text x={cx} y={y(d.count) - 6} textAnchor="middle" fontSize={12.5} fontWeight={600} className="fill-foreground tabular-nums">{d.count}</text>
          <text x={cx} y={H - 10} textAnchor="middle" fontSize={11.5} className="fill-muted-foreground">{d.label.replace("มากกว่า ", "> ")}</text>
          <rect x={L + slot * i} y={T - 16} width={slot} height={ph + 16} fill="transparent" tabIndex={0} className="outline-none"
            aria-label={`${d.label} ${d.count} งาน`} onMouseMove={(e) => show(e)} onFocus={() => show(null)} onBlur={() => setTip(null)} />
        </g>;
      })}
    </svg>}
    <Tooltip tip={tip} />
  </div>;
}

export type DonutPart = { key: string; label: string; count: number; fill: string };

/** สถานะงานคงค้าง donut (always shown with the list of counts and % beside it). */
export function Donut({ parts, centerLabel }: { parts: DonutPart[]; centerLabel: string }) {
  const [on, setOn] = useState<string | null>(null);
  const total = parts.reduce((n, p) => n + p.count, 0);
  const S = 148, c = S / 2, R = 72, r = 50, gap = total ? 2 / ((R + r) / 2) : 0;
  const pt = (rad: number, a: number) => [c + rad * Math.cos(a), c + rad * Math.sin(a)];
  const shown = parts.filter((p) => p.count > 0);
  const starts = shown.map((_, i) => -Math.PI / 2 + shown.slice(0, i).reduce((n, q) => n + (q.count / total) * Math.PI * 2, 0));
  return <svg viewBox={`0 0 ${S} ${S}`} className="block size-37" aria-hidden onMouseLeave={() => setOn(null)}>
    {!total && <circle cx={c} cy={c} r={(R + r) / 2} strokeWidth={R - r} className="fill-none stroke-muted" />}
    {shown.map((p, i) => {
      if (shown.length === 1) return <circle key={p.key} cx={c} cy={c} r={(R + r) / 2} strokeWidth={R - r} className={cn("fill-none", p.fill.replace("fill-", "stroke-"))} />;
      const sweep = (p.count / total) * Math.PI * 2, a0 = starts[i] + gap / 2, a1 = starts[i] + sweep - gap / 2;
      const big = a1 - a0 > Math.PI ? 1 : 0, [x0, y0] = pt(R, a0), [x1, y1] = pt(R, a1), [x2, y2] = pt(r, a1), [x3, y3] = pt(r, a0);
      return <path key={p.key} d={`M${x0},${y0}A${R},${R} 0 ${big} 1 ${x1},${y1}L${x2},${y2}A${r},${r} 0 ${big} 0 ${x3},${y3}Z`}
        className={cn(p.fill, "transition-opacity", on && on !== p.key && "opacity-35")} onMouseEnter={() => setOn(p.key)} />;
    })}
    <text x={c} y={c + 4} textAnchor="middle" fontSize={30} fontWeight={600} className="fill-foreground tabular-nums">{total}</text>
    <text x={c} y={c + 24} textAnchor="middle" fontSize={12} className="fill-muted-foreground">{centerLabel}</text>
  </svg>;
}
