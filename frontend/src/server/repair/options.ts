import "server-only";
import { transaction } from "../platform/db";
import { rows, query, invalid, type DB, type Row } from "../platform/query";
import { audit, actor, version } from "../platform/audit";
import type { User } from "../platform/service";

// repair CR-066 (item 8): ตั้งค่างานซ่อม — one system switch `repair.send_back_enabled` (platform.app_settings, default
// on). Off → reporters can only rate a repaired job: no `send_back` in allowedActions and #12 send-back answers 409
// SEND_BACK_DISABLED. Jobs already being reworked carry on. Read per request; changed through the settings controller
// (`settings.repair_options.manage` checked there), audited as `update` on `repair_option`.

// repair CR-097 (owner 2026-12-24): a second switch `repair.qr_scan_enabled` (missing row = on; migration 20261224000001
// stores off). Off → the phone tab bar's สแกน QR is greyed and cannot be pressed (`Me.features.qrScan`), S16 camera scan
// shows a notice, #65 GET /repair/qr answers 409 QR_SCAN_DISABLED. Saved on its own (own `qrScanUpdatedAt` version).

const SEND_BACK = "repair.send_back_enabled";
export const QR_SCAN = "repair.qr_scan_enabled";

/** Whether reporters may send a repaired job back (missing row = on). */
export async function sendBackEnabled(db?: DB) {
  const r = (await rows("platform.GetAppSetting", { key: SEND_BACK }, db))[0];
  return r ? r.value !== false : true;
}

/** CR-097: whether the in-app สแกน QR may be used (missing row = on). */
export async function qrScanEnabled(db?: DB) {
  const r = (await rows("platform.GetAppSetting", { key: QR_SCAN }, db))[0];
  return r ? r.value !== false : true;
}

/** settings #60 GET /settings/repair-options */
export async function get(db?: DB) {
  const [r, q] = await Promise.all([rows("platform.GetAppSetting", { key: SEND_BACK }, db), rows("platform.GetAppSetting", { key: QR_SCAN }, db)]).then(([a, b]) => [a[0], b[0]]);
  return {
    sendBackEnabled: r ? r.value !== false : true, updatedAt: r?.updated_at ?? null, updatedBy: r ? actor(r) : null,
    qrScanEnabled: q ? q.value !== false : true, qrScanUpdatedAt: q?.updated_at ?? null, qrScanUpdatedBy: q ? actor(q) : null, // CR-097
  };
}

/** settings #61 PUT /settings/repair-options `{ sendBackEnabled, updatedAt }` or (CR-097) `{ qrScanEnabled, qrScanUpdatedAt }` */
export async function save(u: User, b: Row) {
  if (b.qrScanEnabled !== undefined) return saveQrScan(u, b);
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

/** CR-097: the สแกน QR switch. The migration stores a row, so a version (`qrScanUpdatedAt`) is needed once it exists. */
async function saveQrScan(u: User, b: Row) {
  if (typeof b.qrScanEnabled !== "boolean") invalid({ qrScanEnabled: "INVALID" });
  await transaction(async (db) => {
    const old = (await rows("platform.LockAppSetting", { key: QR_SCAN }, db))[0];
    if (old) version(old, { updatedAt: b.qrScanUpdatedAt });
    const before = old ? old.value !== false : true;
    if (before === b.qrScanEnabled) return;
    await query("platform.SaveAppSetting", { key: QR_SCAN, value: JSON.stringify(b.qrScanEnabled), actor_id: u.id }, db);
    const label = (on: boolean) => (on ? "เปิด" : "ปิด");
    await audit(db, u, "update", "repair_option", QR_SCAN, "ตั้งค่างานซ่อม", [{ field: "qrScanEnabled", before: label(before), after: label(b.qrScanEnabled) }]);
  });
  return get();
}
