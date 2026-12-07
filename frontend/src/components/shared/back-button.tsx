"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

// CR-066: one left arrow replaces the page path (`หน้าแรก › …`) on every page. It goes to the previous page when
// the user got here inside BAMBAM; opened directly (link, e-mail, QR, reload) it goes to `href`, the page the
// path used to link to. It is a real link to `href`, so middle-click / no-JS / the unsaved-changes guard
// (which intercepts link clicks on a dirty form) all still land somewhere sensible.

let pagesSeen = 0;

/** Counts client-side page changes; mounted once in the app shell. */
export function useTrackNavigation() {
  const pathname = usePathname();
  useEffect(() => { pagesSeen += 1; }, [pathname]);
}

export function BackButton({ href, className, label = "ย้อนกลับ" }: { href: string; className?: string; label?: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      data-back-button
      onClick={(event) => {
        if (pagesSeen > 1 && !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
          event.preventDefault();
          router.back();
        }
      }}
      className={cn(
        "inline-grid size-11 shrink-0 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/30 motion-reduce:transition-none",
        className,
      )}
    >
      <ArrowLeft className="size-5" aria-hidden />
    </Link>
  );
}
