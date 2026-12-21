import "server-only";
import { query, type DB } from "./query";

export function bookingEmail(value: string | null | undefined): string | null {
  const email = value?.trim().toLowerCase();
  return email && email.length <= 320 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
}

/** Called only with verified SSO UserInfo / signed claims, never request-body claims. */
export function costCenterPaymentClaim(info: Record<string, unknown>, claims: Record<string, unknown>): string | null {
  for (const source of [info, claims]) {
    const value = source.COSTCENTER_PAYMENT;
    if (typeof value === "string" && value.trim() && [...value.trim()].length <= 100) return value.trim();
  }
  return null;
}

export async function fillBookingCostCenterFromSSO(email: string | null, costCenter: string | null, db: DB) {
  const normalized = bookingEmail(email);
  if (!normalized || !costCenter) return;
  await query("platform.FillBookingCostCenterFromSSO", { email: normalized, cost_center: costCenter }, db);
}
