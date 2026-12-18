import type { ReactNode } from "react";
import { DashboardFrame } from "@/components/shared/dashboard-frame";

// repair CR-092: แดชบอร์ด frame — heading + one tab per service (แจ้งซ่อม · จองรถ · จองห้องประชุม).
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <DashboardFrame>{children}</DashboardFrame>;
}
