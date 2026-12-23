import type { Metadata } from "next";
import { SlaDashboardScreen } from "@/modules/repair/components/sla-dashboard/sla-dashboard";
import { rangeError, readPeriod } from "@/lib/dashboard-period";

export const metadata: Metadata = { title: "แดชบอร์ด · แจ้งซ่อม" };

// repair CR-074 / CR-092: แดชบอร์ด แจ้งซ่อม — repair work and SLA at a glance (whoever sees งานทั้งหมด S11).
// CR-091: the period from the address; a custom range the server would refuse falls back to 30 วันล่าสุด.
export default async function RepairDashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const k of ["period", "month", "from", "to"]) { const v = raw[k]; if (typeof v === "string") params.set(k, v); }
  let period = readPeriod(params);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  if (period.period === "custom" && rangeError(period.from!, period.to!, today)) period = { period: "30d" };
  if (period.period === "month" && period.month && period.month > today.slice(0, 7)) period = { period: "month" };
  return <SlaDashboardScreen initialPeriod={period} />;
}
