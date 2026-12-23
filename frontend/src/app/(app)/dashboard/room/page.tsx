import type { Metadata } from "next";
import { ServiceDashboardPending } from "@/components/shared/dashboard-frame";

export const metadata: Metadata = { title: "แดชบอร์ด · จองห้องประชุม" };

// repair CR-092: แดชบอร์ด จองห้องประชุม — empty until room booking is built.
export default function RoomDashboardPage() {
  return <ServiceDashboardPending service="room" />;
}
