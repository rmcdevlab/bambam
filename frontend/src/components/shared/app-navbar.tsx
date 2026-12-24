"use client";

import { appPath } from "@/lib/app-path";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeftRight, ChartColumn, ChevronDown, Home, Loader2, LogOut, QrCode, Settings, UserRound, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/http";
import { setAokViewRole } from "@/lib/platform/api";
import { rememberRoleSwitchToast } from "./role-switcher";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { canAnySettings, canReport, repairHome, seesRepairQueue, usesService, type ServiceKey } from "@/lib/platform/permissions";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { Me } from "@/lib/platform/types";
import { cn } from "@/lib/utils";
import { useCanScanInApp } from "@/modules/repair/qr";
import { TransferBell } from "@/modules/repair/components/transfer-bell";
import { SettingsMenuDesktop, SettingsMenuMobile } from "@/modules/settings/components/settings-menu";
import { LogoutDialog } from "./logout-dialog";
import { SERVICES, type Service } from "./service-icon";

// Top navigation on every page, settings included (_common.md §1, CR-010; settings CR-006 layout from
// mockups/CR-006-design/App.tsx, flush with the top and side edges — owner 2026-11-01). repair CR-034 (D-138,
// `changes/CR-034/navbar.html`): stacked BAMBAM / WORKPLACE lock-up (option B) close to the left edge · หน้าแรก · the
// services the user may use (`usesService`; a technician sees only แจ้งซ่อม) · on the right the "ตั้งค่าระบบ" gear
// (option A, any `settings.*` permission) and the account menu (no bell, repair CR-024 — except repair CR-066: the transfer bell for whoever can move jobs). Repair tracking and staff tools live in the repair
// section nav (modules/repair/components/repair-nav.tsx). Desktop: sticky full-width bar. Phone / tablet: brand row
// (+ settings sheet, account) that scrolls away; repair CR-040 moved หน้าแรก and the services to a fixed bottom tab bar
// (`AppBottomNav`), hidden while the keyboard is up; CR-090: แดชบอร์ด is a top-bar icon there. Route-local sticky / fixed bottom bars sit on `--app-bottom`.

type ServiceLink = { service: Service & ServiceKey; href: string; match: string };

function serviceLinks(me: Me): ServiceLink[] {
  const links: ServiceLink[] = [
    // Whoever works tickets starts at the work list (CR-005, `repair.ticket.work`); everyone else tracks their own.
    { service: "repair", href: repairHome(me), match: "/repair" },
    { service: "car", href: "/car-booking", match: "/car-booking" },
    { service: "room", href: "/room-booking", match: "/room-booking" },
  ];
  return links.filter((l) => usesService(me, l.service));
}

// bottom tab bar: หน้าแรก + one column per visible service (+ สแกน QR, + an empty column when needed) (static classes for Tailwind)
const TAB_COLS = ["grid-cols-1", "grid-cols-2", "grid-cols-3", "grid-cols-4", "grid-cols-5", "grid-cols-6"];

/** repair CR-074: แดชบอร์ด, for whoever sees งานทั้งหมด (S11). */
const DASHBOARD = "/dashboard";

const within = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

export function AppNavbar({ me }: { me: Me }) {
  const pathname = usePathname();
  const links = serviceLinks(me);
  const home = pathname === "/";
  const settings = canAnySettings(me);

  return (
    <header className="border-b bg-card print:hidden lg:sticky lg:top-0 lg:z-[49]">
      <div className="flex h-15 items-center gap-2 pr-2 pl-3 lg:h-20 lg:gap-0 lg:pr-4 lg:pl-5">
        <Link
          href="/"
          aria-label="BAMBAM หน้าแรก"
          className="flex shrink-0 flex-col items-start gap-0.75 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/30 lg:mr-14"
        >
          <Image src={appPath("/brand/bam-logo.webp")} alt="BAMBAM" width={96} height={31} className="h-7 w-auto lg:h-7.5" priority />
          <span className="pl-0.5 text-[9px] leading-none font-semibold tracking-[0.32em] text-muted-foreground">WORKPLACE</span>
        </Link>

        <nav aria-label="บริการหลัก" className="hidden h-full min-w-0 flex-1 items-center gap-1 lg:flex">
          <Link href="/" aria-current={home ? "page" : undefined} className={desktopItem(home)}>
            <Home className="size-4.5" aria-hidden />
            หน้าแรก
          </Link>
          {links.map(({ service, href, match }) => {
            const s = SERVICES[service];
            const active = within(pathname, match);
            return (
              <Link key={service} href={href} aria-current={active ? "page" : undefined} className={desktopItem(active)}>
                <s.icon className="size-4.5" aria-hidden />
                {s.label}
              </Link>
            );
          })}
          {/* CR-082: แดชบอร์ด is the last item */}
          {seesRepairQueue(me) && (
            <Link href={DASHBOARD} aria-current={within(pathname, DASHBOARD) ? "page" : undefined} className={desktopItem(within(pathname, DASHBOARD))}>
              <ChartColumn className="size-4.5" aria-hidden />
              แดชบอร์ด
            </Link>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-0.5 lg:gap-1.5">
          {/* repair CR-090: on phones / tablets แดชบอร์ด lives here, so the tab bar stays symmetric around สแกน QR */}
          {seesRepairQueue(me) && (
            <Link href={DASHBOARD} aria-label="แดชบอร์ด" aria-current={within(pathname, DASHBOARD) ? "page" : undefined} data-testid="header-dashboard"
              className={cn("grid size-11 place-items-center rounded-xl outline-none hover:bg-muted hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/30 lg:hidden",
                within(pathname, DASHBOARD) ? "bg-secondary text-primary" : "text-muted-foreground")}>
              <ChartColumn className="size-5.5" aria-hidden />
            </Link>
          )}
          <TransferBell me={me} />
          {settings && (
            <>
              <div className="lg:hidden">
                <SettingsMenuMobile me={me} />
              </div>
              <div className="hidden lg:block">
                <SettingsMenuDesktop me={me} />
              </div>
            </>
          )}
          <AccountMenu me={me} />
        </div>
      </div>

    </header>
  );
}

type Tab = { key: string; label: string; href: string; icon: LucideIcon; active: boolean; raised?: boolean; disabled?: boolean };

/**
 * Phone / tablet tab bar (repair CR-040): icon in a pill over the label, like a native app. Fixed to the bottom.
 * สแกน QR (F13-B, CR-036) is the raised round button, for whoever may report on a phone with a camera
 * (`useCanScanInApp` + `repair.ticket.report`); it replaces the scan buttons on Home and S06.
 * repair CR-090 (owner 2026-12-18): symmetric — every column the same width and สแกน QR in the middle column with the
 * same number of tabs on each side. The bar holds หน้าแรก + the services only (2 or 4 tabs); แดชบอร์ด moved to the top
 * bar on phones / tablets. A role with an odd number of services (custom roles) gets an empty column at the end, so
 * widths and the centre still hold.
 * repair CR-097 (owner 2026-12-24): settings ตั้งค่างานซ่อม can turn สแกน QR off (`me.features.qrScan`); it then stays in
 * its place, greyed, and cannot be pressed.
 */
export function AppBottomNav({ me }: { me: Me }) {
  const pathname = usePathname();
  const scan = useCanScanInApp() && usesService(me, "repair") && canReport(me);
  const tabs: (Tab | null)[] = [
    { key: "home", label: "หน้าแรก", href: "/", icon: Home, active: pathname === "/" },
    ...serviceLinks(me).map(({ service, href, match }) => ({
      key: service, label: SERVICES[service].label, href, icon: SERVICES[service].icon,
      active: within(pathname, match) && !(scan && within(pathname, "/repair/scan")),
    })),
  ];
  if (scan) {
    if (tabs.length % 2) tabs.push(null); // keep both sides even
    tabs.splice(tabs.length / 2, 0, { key: "scan", label: "สแกน QR", href: "/repair/scan", icon: QrCode, active: within(pathname, "/repair/scan"), raised: true,
      disabled: me.features?.qrScan === false });
  }
  return (
    <nav
      aria-label="บริการหลัก"
      data-testid="bottom-nav"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-nav backdrop-blur-md transition-transform duration-200 group-data-typing/shell:pointer-events-none group-data-typing/shell:translate-y-full lg:hidden print:hidden"
    >
      <ul className={cn("mx-auto grid h-16 max-w-140 px-1", TAB_COLS[tabs.length - 1])}>
        {tabs.map((tab, i) => tab
          ? <li key={tab.key} className="min-w-0"><TabLink tab={tab} /></li>
          : <li key={`empty-${i}`} aria-hidden className="min-w-0" />)}
      </ul>
    </nav>
  );
}

function TabLink({ tab: { label, href, icon: Icon, active, raised, disabled } }: { tab: Tab }) {
  if (disabled) {
    // CR-097: switched off in settings — same place and shape, muted, not a link.
    return (
      <button type="button" disabled aria-label={`${label} (ปิดใช้งานอยู่)`} title="ปิดใช้งานอยู่" data-testid="scan-disabled"
        className="flex h-full w-full min-w-0 cursor-not-allowed flex-col items-center justify-center gap-1 rounded-lg">
        <span className="-mt-6 grid size-14 place-items-center rounded-full bg-muted text-muted-foreground/70 ring-4 ring-card">
          <Icon className="size-6.5" strokeWidth={2} aria-hidden />
        </span>
        <span className="max-w-full truncate px-0.5 text-[11.5px] leading-4 font-medium text-muted-foreground/70">{label}</span>
      </button>
    );
  }
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className="group/tab flex h-full min-w-0 flex-col items-center justify-center gap-1 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:ring-inset"
    >
      {raised ? (
        <span className="-mt-6 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_18px_-6px_color-mix(in_srgb,var(--primary)_70%,transparent)] ring-4 ring-card transition-transform group-active/tab:scale-95">
          <Icon className="size-6.5" strokeWidth={2} aria-hidden />
        </span>
      ) : (
        <span className={cn("grid h-8 w-14 max-w-full place-items-center rounded-full transition-colors", active ? "bg-secondary text-primary" : "text-muted-foreground")}>
          <Icon className="size-5.5" strokeWidth={active ? 2.2 : 1.8} aria-hidden />
        </span>
      )}
      <span className={cn("max-w-full truncate px-0.5 text-[11.5px] leading-4", active || raised ? "font-semibold text-primary" : "font-medium text-muted-foreground")}>{label}</span>
    </Link>
  );
}

const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]';

/** True while a text field has focus (the on-screen keyboard is up on phones): the tab bar steps aside. */
export function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const update = () => setTyping(document.activeElement instanceof HTMLElement && document.activeElement.matches(TYPING));
    // focusout fires before the next element gets focus: read the new focus on the next tick
    const later = () => window.setTimeout(update, 0);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", later);
    };
  }, []);
  return typing;
}

function desktopItem(active: boolean) {
  return cn(
    "flex min-h-11 items-center gap-2 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/30",
    active ? "bg-secondary font-semibold text-primary" : "text-muted-foreground hover:bg-muted hover:text-primary",
  );
}

/**
 * Local API mode only (is_aok, CR-088): view the app as พนักงานทั่วไป with the own account, and back.
 * Production applies the role to data and permissions; the hard reload drops every cached piece of data.
 */
function AokRoleSwitchItem({ me, className, onDone }: { me: Me; className: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const viewing = me.aokRoleSwitch?.viewing ?? false;
  async function onClick() {
    setBusy(true);
    try {
      const next = await setAokViewRole(viewing ? null : "employee");
      rememberRoleSwitchToast(`กำลังดูในบทบาท ${next.roleName}`);
      onDone();
      window.location.assign(appPath("/"));
    } catch (e) {
      toast.error(e instanceof ApiError && e.code === "AOK_VIEW_ROLE_UNSUPPORTED"
        ? "ระบบหลักยังไม่รองรับการสลับบทบาท"
        : "สลับบทบาทไม่สำเร็จ ลองอีกครั้ง");
      setBusy(false);
    }
  }
  const Icon = busy ? Loader2 : ArrowLeftRight;
  return (
    <button type="button" role="menuitem" className={className} disabled={busy} aria-busy={busy || undefined} onClick={onClick}>
      <Icon className={cn("size-4.5 text-muted-foreground", busy && "animate-spin")} aria-hidden />
      {viewing ? `กลับเป็น ${me.aokRoleSwitch?.realRoleName}` : "สลับเป็นพนักงานทั่วไป"}
    </button>
  );
}

/** Avatar → โปรไฟล์ · ออกจากระบบ (CR-066: the ธีมสี choice of D-069 is gone) (logout keeps the S14 confirm). Escape and outside click close it; focus returns to the trigger. */
function AccountMenu({ me }: { me: Me }) {
  const [open, setOpen] = useState(false);
  const [logout, setLogout] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  }

  const item = "flex min-h-11 w-full items-center gap-2.5 rounded-sm px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:bg-muted";
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            ref={trigger}
            type="button"
            aria-label={`เมนูบัญชี ${me.name}`}
            aria-haspopup="menu"
            className="flex min-h-11 items-center gap-2.5 rounded-full outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/30 lg:rounded-xl lg:py-1 lg:pr-2 lg:pl-1"
          >
            <UserAvatar name={me.name} pictureUrl={me.pictureUrl} className="size-10 bg-secondary text-[13px] font-semibold text-primary ring-4 ring-secondary/50" />
            <span className="hidden max-w-40 min-w-0 text-left leading-tight lg:block">
              <b className="block truncate text-sm font-semibold">{me.name}</b>
              <span className="block truncate text-xs text-muted-foreground">{me.roleName}</span>
            </span>
            <ChevronDown className="hidden size-4 text-muted-foreground lg:block" aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-64 rounded-xl p-1.5"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
          }}
        >
          <div className="border-b px-3 pt-1.5 pb-2.5 lg:hidden">
            <b className="block truncate text-sm font-semibold">{me.name}</b>
            <span className="block truncate text-xs text-muted-foreground">{me.roleName}</span>
          </div>
          <div ref={menu} role="menu" aria-label="เมนูบัญชี" onKeyDown={onMenuKey} className="pt-1 lg:pt-0">
            <Link href="/profile" role="menuitem" className={item} onClick={() => setOpen(false)}>
              <UserRound className="size-4.5 text-muted-foreground" aria-hidden />
              โปรไฟล์
            </Link>
            {canAnySettings(me) && (
              <Link href="/settings" role="menuitem" className={item} onClick={() => setOpen(false)}>
                <Settings className="size-4.5 text-muted-foreground" aria-hidden />
                ตั้งค่าระบบ
              </Link>
            )}
            {me.aokRoleSwitch && (me.aokRoleSwitch.viewing || me.role !== "employee") && (
              <AokRoleSwitchItem me={me} className={item} onDone={() => setOpen(false)} />
            )}
            <div role="none" className="my-1 border-t" />
            <button
              type="button"
              role="menuitem"
              className={item}
              onClick={() => {
                setOpen(false);
                setLogout(true);
              }}
            >
              <LogOut className="size-4.5 text-muted-foreground" aria-hidden />
              ออกจากระบบ
            </button>
          </div>
        </PopoverContent>
      </Popover>
      <LogoutDialog
        open={logout}
        onOpenChange={setLogout}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          trigger.current?.focus();
        }}
      />
    </>
  );
}
