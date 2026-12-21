"use client";

import { stripBasePath } from "@/lib/app-path";

import Link from "next/link";
import type { ComponentProps } from "react";

const origins = new Map<string, string>();

// List pages S07 returns to with their filters: S06, S09, S11 (Stage 3).
const LISTS = new Set(["/repair/my", "/repair/admin/queue"]); // CR-066: S09 /repair/work removed

export function rememberTicketOrigin(href: string) {
  if (LISTS.has(stripBasePath(window.location.pathname))) {
    origins.set(href.split("?")[0], stripBasePath(window.location.pathname) + window.location.search);
  }
}

export function ticketReturnHref(id: string, fallback = "/repair/my") {
  return origins.get(`/repair/tickets/${encodeURIComponent(id)}`) ?? fallback;
}

export function TicketLink({ href, onClick, ...props }: ComponentProps<typeof Link>) {
  return <Link {...props} href={href} onClick={(event) => {
    if (typeof href === "string") rememberTicketOrigin(href);
    onClick?.(event);
  }} />;
}
