import { HolidaysScreen } from "@/modules/settings/components/holidays/holidays-screen";

// repair CR-095: ปฏิทินวันหยุด — the holidays SLA does not count (`settings.repair_options.manage`).
export default function Page() {
  return <HolidaysScreen />;
}
