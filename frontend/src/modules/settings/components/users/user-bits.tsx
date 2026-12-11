"use client";

import { Lock } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

// Small pieces shared by S25 (and S26 actors): initials avatar, last-login lines, role-lock copy.

/** First letter of the first and last name (Thai as written), e.g. "ณัฐพล อินทรวงศ์" → "ณอ". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** The SSO picture when there is one, else the initials (owner 2026-12-11). */
export function Initials({ name, pictureUrl, size = "md" }: { name: string; pictureUrl?: string | null; size?: "md" | "lg" }) {
  return (
    <UserAvatar
      name={name}
      pictureUrl={pictureUrl}
      className={cn("bg-secondary font-semibold text-secondary-foreground", size === "lg" ? "size-14 text-base" : "size-10 text-sm")}
    />
  );
}

/** "26 ต.ค. 2569" and "09:12" (list date format, repair _common.md §3); null → "—". */
export function dateAndTime(iso: string | null): [string, string] | null {
  if (!iso) return null;
  const s = formatDateTime(iso);
  const i = s.lastIndexOf(" ");
  return [s.slice(0, i), s.slice(i + 1)];
}

export const LOCK_COPY = {
  SELF: "เปลี่ยน Role ของตัวเองไม่ได้",
  LOCKED_BY_ENV: "Role นี้กำหนดโดยระบบ (ตั้งค่าใน server)",
  // CR-006 (Claude placeholder so the build stays green; copy from HANDOFF Stage R1)
  READ_ONLY: "บัญชีนี้ดูรายชื่อได้อย่างเดียว เปลี่ยน Role ไม่ได้",
  SUPER_ADMIN: "เปลี่ยน Role ของ Superadmin ได้เฉพาะ Superadmin",
} as const;

export function FixedRoleNote({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground", className)}>
      <Lock className="size-3" aria-hidden />
      กำหนดโดยระบบ
    </span>
  );
}
