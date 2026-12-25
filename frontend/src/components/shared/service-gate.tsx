"use client";

import type { ReactNode } from "react";
import { useCurrentUser } from "@/components/shared/me-provider";
import { ForbiddenState } from "@/components/shared/states";
import { usesService } from "@/lib/platform/permissions";
import { SERVICES, type Service } from "./service-icon";

/** The forbidden text for a service the account may not use (role-permission matrix, CR-099). */
export const serviceForbidden = (service: Exclude<Service, "repair">) => `บัญชีนี้ไม่มีสิทธิ์ใช้ระบบ${SERVICES[service].label} กรุณาติดต่อผู้ดูแลระบบ`;

/**
 * repair CR-099 (owner 2026-12-24): a service page opened by URL without that service's permission
 * (`car_booking.use` / `room_booking.use`) shows the forbidden state; menus and links to it are hidden elsewhere.
 */
export function ServiceGate({ service, children }: { service: Exclude<Service, "repair">; children: ReactNode }) {
  const me = useCurrentUser();
  if (!usesService(me, service)) return <ForbiddenState reason={serviceForbidden(service)} />;
  return <>{children}</>;
}
