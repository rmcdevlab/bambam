"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HardHat, ListChecks, ListOrdered, type LucideIcon } from "lucide-react";
import { useCurrentUser } from "@/components/shared/me-provider";
import { can, PERM, seesRepairQueue } from "@/lib/platform/permissions";
import type { Me } from "@/lib/platform/types";
import { cn } from "@/lib/utils";

// Repair section nav (_common.md §1, CR-010): the staff tools that used to sit in the sidebar, same destinations;
// items follow the permission rules of D-050 (settings CR-007 A). Shown on the repair list pages only for roles with more than one destination; employees reach
// แจ้งซ่อมใหม่ from S06 itself. Pending pages (Stage 3 / 7) keep their links, as the sidebar did.

type Item = { label: string; href: string; icon: LucideIcon };

const TRACK: Item = { label: "ติดตามงานซ่อม", href: "/repair/my", icon: ListChecks };
const CONTRACTORS: Item = { label: "ช่างภายนอก", href: "/repair/contractors", icon: HardHat };
const QUEUE: Item = { label: "งานทั้งหมด", href: "/repair/admin/queue", icon: ListOrdered };

/**
 * D-050: ช่างภายนอก = `contractor.manage` or the manager queue.
 * CR-034: ติดตามงานซ่อม = `report`. CR-053: ภาพรวมอาคาร removed (the building overview lives on the admin home, S29).
 * CR-066: the technician list งานซ่อม (S09) is gone; technicians are Admins and work from งานทั้งหมด.
 */
function itemsFor(me: Me): Item[] {
  const items = can(me, PERM.ticketReport) ? [TRACK] : [];
  if (seesRepairQueue(me)) items.push(QUEUE);
  if (can(me, PERM.contractorManage) || seesRepairQueue(me)) items.push(CONTRACTORS);
  return items.length > 1 ? items : [];
}

const within = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function RepairNav() {
  const pathname = usePathname();
  const me = useCurrentUser();
  const items = itemsFor(me);
  if (!items.some((i) => within(pathname, i.href))) return null;
  return (
    // Owner 2026-12-21: on phones the bar fills the width with equal centred columns (icon over label) instead of
    // a sideways-scrolling strip; ≥ sm keeps the compact inline bar.
    <nav aria-label="เมนูงานซ่อม" className="px-4 pt-3 print:hidden lg:px-0 lg:pt-0 lg:pb-4">
      <ul className="flex w-full gap-1 rounded-xl border bg-card p-1 shadow-card sm:w-max">
        {items.map((item) => {
          const active = within(pathname, item.href);
          return (
            <li key={item.href} className="min-w-0 flex-1 sm:flex-none">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-center text-xs leading-tight font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/30 sm:min-h-10 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-0 sm:text-sm sm:whitespace-nowrap",
                  active ? "bg-secondary font-semibold text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <item.icon className="size-4" aria-hidden />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
