import type { Metadata } from "next";
import { ServiceDashboardPending } from "@/components/shared/dashboard-frame";

export const metadata: Metadata = { title: "แดชบอร์ด · จองรถ" };

// repair CR-092: แดชบอร์ด จองรถ — empty until car bookings are kept on the server.
export default function CarDashboardPage() {
  return <ServiceDashboardPending service="car" />;
}
