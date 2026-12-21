import { EmailSettingsScreen } from "@/modules/settings/components/email/email-settings-screen";

// repair CR-072: อีเมลแจ้งเตือน — who gets each e-mail type and the CC per category (`settings.repair_options.manage`).
export default function Page() {
  return <EmailSettingsScreen />;
}
