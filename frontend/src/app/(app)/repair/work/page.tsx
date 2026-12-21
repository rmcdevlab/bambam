import { redirect } from "next/navigation";

// repair CR-066: the technician work list (S09) is gone — technicians are Admins and work from งานทั้งหมด (S11).
// Old links and bookmarks land there.
export default function TechnicianWorkPage() {
  redirect("/repair/admin/queue");
}
