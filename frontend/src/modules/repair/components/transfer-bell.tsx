"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Bell } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { can, PERM } from "@/lib/platform/permissions";
import type { Me } from "@/lib/platform/types";
import { cn } from "@/lib/utils";
import { getTickets, TRANSFERS_CHANGED } from "../api";
import type { TicketSummary } from "../types";
import { dateTime, ticketHref, ticketTitle } from "./ticket-presentation";

// CR-066 (item 1): the transfer bell in the navbar, only for people who can move jobs (`repair.ticket.transfer`).
// Badge = transfers waiting for me; the popover lists the oldest five → S07, `ดูทั้งหมด` → S11 รอคุณรับ. While something
// is waiting, the bell rings and the badge pulses on every page change (owner 2026-12-07; was once per session; no
// motion with prefers-reduced-motion). Refreshes on page change, tab focus, every minute and after a transfer action.

const OPEN_STEPS = ["awaiting_assessment", "awaiting_date", "in_repair", "reworking", "awaiting_rating"] as const;
const SHOWN = 5;
const QUEUE_HREF = "/repair/admin/queue?view=transfer";

export function TransferBell({ me }: { me: Me }) {
  if (!can(me, PERM.ticketTransfer)) return null;
  return <TransferBellButton />;
}

function TransferBellButton() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ items: TicketSummary[]; total: number } | null>(null);
  // 0 = still; each ring gets a new number, used as a React key so a ring restarts its animation.
  const [ring, setRing] = useState(0);
  const rangFor = useRef<string | null>(null);
  const ringing = ring > 0;

  const load = useCallback(() => {
    getTickets({ scope: "all", transfer: "to_me", step: [...OPEN_STEPS], sort: "transferAt:asc", page: 1, pageSize: SHOWN })
      .then((list) => setData({ items: list.items, total: list.meta.total }), () => { /* keep the last count; the bell is a hint, not a page */ });
  }, []);

  useEffect(() => { load(); }, [load, pathname]);
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === "visible") load(); };
    const timer = window.setInterval(onFocus, 60_000);
    window.addEventListener("focus", onFocus);
    window.addEventListener(TRANSFERS_CHANGED, load);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); window.removeEventListener(TRANSFERS_CHANGED, load); };
  }, [load]);

  const total = data?.total ?? 0;
  // Every page change with something waiting → ring once for that page.
  useEffect(() => {
    if (total < 1 || rangFor.current === pathname) return;
    rangFor.current = pathname;
    window.setTimeout(() => setRing((n) => n + 1), 0);
  }, [pathname, total]);
  useEffect(() => {
    if (!ring) return;
    const stop = window.setTimeout(() => setRing(0), 4_000);
    return () => window.clearTimeout(stop);
  }, [ring]);

  const label = total > 0 ? `งานที่โยกมาให้คุณ รอคุณรับ ${total} งาน` : "งานที่โยกมาให้คุณ ไม่มีงานรอรับ";
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) { setRing(0); load(); } }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          data-testid="transfer-bell"
          data-ringing={ringing || undefined}
          className="relative grid size-11 place-items-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/30 motion-reduce:transition-none"
        >
          <Bell key={ring} className={cn("size-5.5 origin-top", ringing && "animate-bell-ring text-primary motion-reduce:animate-none")} aria-hidden />
          {total > 0 && (
            <span aria-hidden className="absolute top-1 right-0.5 grid min-w-5 place-items-center">
              {ringing && <span key={ring} className="absolute inset-0 animate-ping rounded-full bg-destructive/60 motion-reduce:hidden" />}
              <span data-testid="transfer-bell-count" className="relative h-5 min-w-5 rounded-full bg-destructive px-1.5 text-center text-[11px] leading-5 font-semibold text-white ring-2 ring-card tabular-nums">
                {total > 99 ? "99+" : total}
              </span>
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] rounded-xl p-0">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <ArrowLeftRight className="size-4 text-primary" aria-hidden />
          <h2 className="flex-1 text-sm font-semibold">งานที่โยกมาให้คุณ</h2>
          {total > 0 && <span className="rounded-full bg-destructive/10 px-2 text-xs leading-5 font-semibold text-destructive">รอรับ {total}</span>}
        </div>
        {!data ? <p className="px-4 py-6 text-center text-sm text-muted-foreground">กำลังโหลด…</p>
          : data.items.length === 0 ? <p className="px-4 py-6 text-center text-sm text-muted-foreground">ไม่มีงานที่รอคุณรับ</p>
            : <ul className="max-h-[min(24rem,60vh)] divide-y overflow-y-auto">
              {data.items.map((t) => (
                <li key={t.id}>
                  <Link href={ticketHref(t.id)} onClick={() => setOpen(false)}
                    className="block px-4 py-3 outline-none hover:bg-muted focus-visible:bg-muted">
                    <span className="block truncate text-sm font-semibold">{t.ticketNo} · {ticketTitle(t)}</span>
                    {t.pendingTransfer && <>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">โยกจาก {t.pendingTransfer.from.name} · {dateTime(t.pendingTransfer.at)}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">เหตุผล: {t.pendingTransfer.reason}</span>
                    </>}
                  </Link>
                </li>
              ))}
            </ul>}
        <div className="border-t p-1.5">
          <Link href={QUEUE_HREF} onClick={() => setOpen(false)}
            className="flex min-h-11 items-center justify-center rounded-lg text-sm font-semibold text-primary outline-none hover:bg-muted focus-visible:bg-muted">
            ดูทั้งหมด{total > 0 ? ` (${total})` : ""}
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
