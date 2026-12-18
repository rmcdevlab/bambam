import { redirect } from "next/navigation";

// repair CR-092: /dashboard opens the แจ้งซ่อม tab, keeping the query (e.g. a period).
export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) for (const one of [v].flat()) if (one !== undefined) params.append(k, one);
  const search = params.toString();
  redirect(`/dashboard/repair${search ? `?${search}` : ""}`);
}
