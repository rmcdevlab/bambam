import { http } from "@/lib/http";
import type { BookingContact } from "./types";

export function getBookingContact() {
  return http.get<BookingContact>("/car-booking/contact", { cache: "no-store" });
}

export function saveBookingPhone(phoneNumber: string) {
  return http.patch<{ phoneNumber: string }>("/car-booking/contact", { phoneNumber });
}
