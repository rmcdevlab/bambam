import type { ReactNode } from "react";
import { ServiceGate } from "@/components/shared/service-gate";

// repair CR-099: every จองรถ page needs `car_booking.use` (role-permission matrix, group services.booking).
export default function CarBookingLayout({ children }: { children: ReactNode }) {
  return <ServiceGate service="car">{children}</ServiceGate>;
}
