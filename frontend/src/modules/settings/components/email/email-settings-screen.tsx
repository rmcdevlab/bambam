"use client";

import { SettingsHeading } from "../settings-heading";
import { settingsHeading } from "../../nav";
import { EmailCcSection } from "./email-cc-section";
import { EmailRulesSection } from "./email-rules-section";
import { SlaReminderSection } from "./sla-reminder-section";

// repair CR-072 (3): every e-mail setting on one page — ผู้รับอีเมลแต่ละประเภท (CR-067 matrix, incl. the CR-072 24 h
// reminder row), then สำเนาอีเมล (CC) ตามหมวดงาน. Each section keeps its own save bar. CR-076: the SLA reminder
// conditions (read-only) first — แดชบอร์ด links here, and the sections below load data and would move the anchor.
export function EmailSettingsScreen() {
  return (
    <>
      <SettingsHeading {...settingsHeading("email")} />
      <div className="space-y-4">
        <SlaReminderSection />
        <EmailRulesSection />
        <EmailCcSection />
      </div>
    </>
  );
}
