"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { useCurrentUser } from "@/components/shared/me-provider";
import { EmptyState, ForbiddenState } from "@/components/shared/states";
import { seesRepairQueue, usesService } from "@/lib/platform/permissions";
import { serviceForbidden } from "./service-gate";
import { periodSearch, readPeriod } from "@/lib/dashboard-period";
import { cn } from "@/lib/utils";
import { SERVICES, type Service } from "./service-icon";
import { CarBookingDashboard } from "./car-booking-dashboard";

// repair CR-092 (owner 2026-12-18): แดชบอร์ด has one tab per service — แจ้งซ่อม | จองรถ | จองห้องประชุม
// (/dashboard/repair · /car · /room; /dashboard opens แจ้งซ่อม). The tabs carry the picked period (CR-091) from one
// service to the next. Who may open it is unchanged (`seesRepairQueue`, CR-074) for every tab. จองรถ / จองห้องประชุม
// have no server data yet (car bookings live in the browser, room booking is not built) → an empty state until they do.

export const DASHBOARD_TABS: { service: Service; href: string }[] = [
  { service: "repair", href: "/dashboard/repair" },
  { service: "car", href: "/dashboard/car" },
  { service: "room", href: "/dashboard/room" },
];

export function DashboardFrame({ children }: { children: ReactNode }) {
  const me = useCurrentUser();
  if (!seesRepairQueue(me)) return <ForbiddenState reason="แดชบอร์ดสำหรับผู้ที่ดูแลงานแจ้งซ่อมทั้งหมด" />;
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-4 pb-12 lg:px-8 lg:pt-6">
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <h1 className="flex-1 font-heading text-2xl leading-9 font-semibold lg:text-[28px] lg:leading-10">แดชบอร์ด</h1>
        <ServiceTabs />
      </div>
      {children}
    </div>
  );
}

/**
 * The period lives in the address and the repair tab rewrites it with history.replaceState (CR-091), which the
 * layout's hooks do not see: each tab reads the address when it is clicked and carries the period along.
 */
function ServiceTabs() {
  const me = useCurrentUser();
  const pathname = usePathname();
  const router = useRouter();
  const go = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const search = periodSearch(readPeriod(new URLSearchParams(window.location.search)));
    router.push(search ? `${href}?${search}` : href);
  };
  // CR-099: only the services this account may use (role-permission matrix); one service → no tab row.
  const tabs = DASHBOARD_TABS.filter((t) => t.service === "repair" || usesService(me, t.service));
  if (tabs.length < 2) return null;
  return (
    <nav aria-label="แดชบอร์ดตามบริการ" className="w-full sm:w-auto">
      <ul className={cn("grid gap-1 rounded-2xl border bg-card p-1 shadow-card sm:inline-grid", tabs.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {tabs.map(({ service, href }) => {
          const { label, icon: Icon } = SERVICES[service];
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={service} className="min-w-0">
              <Link href={href} onClick={(e) => go(e, href)} aria-current={active ? "page" : undefined}
                className={cn("flex h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/30 sm:px-4",
                  active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                <Icon className="size-4.5 shrink-0" aria-hidden />
                <span className="truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** จองรถ / จองห้องประชุม tab until that service keeps its records on the server. */
export function ServiceDashboardPending({ service }: { service: Exclude<Service, "repair"> }) {
  const me = useCurrentUser();
  if (!usesService(me, service)) return <ForbiddenState reason={serviceForbidden(service)} />; // CR-099
  if (service === "car") return <CarBookingDashboard />;
  const name = SERVICES[service].label;
  return (
    <div className="rounded-2xl border bg-card p-3 shadow-card sm:p-4" data-testid={`dashboard-${service}`}>
      <EmptyState title={`ยังไม่มีข้อมูลแดชบอร์ด${name}`}
        hint={`แดชบอร์ดนี้จะแสดงตัวเลขเมื่อระบบ${name}เก็บข้อมูลการจองบนเซิร์ฟเวอร์ ระหว่างนี้ดูภาพรวมงานแจ้งซ่อมได้ที่แท็บแจ้งซ่อม`} />
    </div>
  );
}
