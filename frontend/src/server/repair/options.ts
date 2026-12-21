import "server-only";
import { transaction } from "../platform/db";
import { rows, query, invalid, type DB, type Row } from "../platform/query";
import { audit, actor, version } from "../platform/audit";
import type { User } from "../platform/service";

// repair CR-066 (item 8): ตั้งค่างานซ่อม — one system switch `repair.send_back_enabled` (platform.app_settings, default
// on). Off → reporters can only rate a repaired job: no `send_back` in allowedActions and #12 send-back answers 409
// SEND_BACK_DISABLED. Jobs already being reworked carry on. Read per request; changed through the settings controller
// (`settings.repair_options.manage` checked there), audited as `update` on `repair_option`.

const SEND_BACK = "repair.send_back_enabled";

/** Whether reporters may send a repaired job back (missing row = on). */
export async function sendBackEnabled(db?: DB) {
  const r = (await rows("platform.GetAppSetting", { key: SEND_BACK }, db))[0];
  return r ? r.value !== false : true;
}

/** settings #60 GET /settings/repair-options */
export async function get(db?: DB) {
  const r = (await rows("platform.GetAppSetting", { key: SEND_BACK }, db))[0];
  return { sendBackEnabled: r ? r.value !== false : true, updatedAt: r?.updated_at ?? null, updatedBy: r ? actor(r) : null };
}

/** settings #61 PUT /settings/repair-options `{ sendBackEnabled, updatedAt }` */
export async function save(u: User, b: Row) {
  if (typeof b.sendBackEnabled !== "boolean") invalid({ sendBackEnabled: b.sendBackEnabled == null ? "REQUIRED" : "INVALID" });
  await transaction(async (db) => {
    const old = (await rows("platform.LockAppSetting", { key: SEND_BACK }, db))[0];
    if (old) version(old, b);
    const before = old ? old.value !== false : true;
    if (before === b.sendBackEnabled) return;
    await query("platform.SaveAppSetting", { key: SEND_BACK, value: JSON.stringify(b.sendBackEnabled), actor_id: u.id }, db);
    const label = (on: boolean) => (on ? "เปิด" : "ปิด");
    await audit(db, u, "update", "repair_option", SEND_BACK, "ตั้งค่างานซ่อม", [{ field: "sendBackEnabled", before: label(before), after: label(b.sendBackEnabled) }]);
  });
  return get();
}
