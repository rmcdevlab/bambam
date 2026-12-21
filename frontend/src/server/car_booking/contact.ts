import "server-only";
import type { User } from "../platform/repository";
import { bookingEmail } from "../platform/booking-defaults";
import { requirePermission } from "../platform/permissions";
import { ApiError } from "../platform/errors";
import { invalid, query, text, type DB } from "../platform/query";

function ownEmail(user: User) {
  requirePermission(user.permissions, "car_booking.use");
  const email = bookingEmail(user.email);
  if (!email) throw new ApiError("business_rule", "CONTACT_EMAIL_REQUIRED", "Authenticated email is required");
  return email;
}

export async function getContact(user: User, db?: DB) {
  const email = ownEmail(user);
  const { rows } = await query("platform.GetBookingDefaults", { email }, db);
  return { phoneNumber: rows[0]?.phone_number ?? null, costCenter: rows[0]?.cost_center ?? null };
}

export async function saveContactPhone(user: User, body: unknown, db?: DB) {
  const email = ownEmail(user);
  if (!body || Array.isArray(body) || typeof body !== "object" || Object.keys(body).some(key => key !== "phoneNumber")) {
    invalid({ body: "INVALID" });
  }
  const phoneNumber = text((body as { phoneNumber?: unknown }).phoneNumber, "phoneNumber", 100, true);
  const { rows } = await query("platform.SaveBookingPhone", { email, phone_number: phoneNumber }, db);
  return { phoneNumber: rows[0].phone_number as string };
}
