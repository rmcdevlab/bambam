import "server-only";
import { createHmac } from "node:crypto";
import { config } from "../platform/config";
import { equal } from "../platform/crypto";
import { requirePermission as permit } from "../platform/permissions";
import { fail } from "../platform/query";
import type { User } from "../platform/service";
import { qrScanEnabled } from "./options";

// repair CR-094 (owner 2026-12-18, replaces the CR-036 `{FRONTEND_URL}/q/{code}` label): an asset QR holds no link, only
// `BAM1.<asset code>.<signature>` — a phone's own camera shows plain text, and nobody without the key can make a label
// the app accepts. Only the in-app scanner (S16) reads it: it sends the text to GET /repair/qr?payload= and opens S03
// with the code the server confirms. Signature = HMAC-SHA256(key, "asset:" + code), first 16 bytes, base64url.
// `BAM1` is the label version; a new key or format gets a new version and makes older labels unreadable.

export const QR_VERSION = "BAM1";
const CODE = /^[A-Za-z0-9_-]{1,50}$/;
const PAYLOAD = /^BAM1\.([A-Za-z0-9_-]{1,50})\.([A-Za-z0-9_-]{22})$/;

function key() {
  const c = config();
  return c.QR_SIGNING_SECRET ?? createHmac("sha256", c.APP_SESSION_SECRET).update("bambam.asset-qr.v1").digest("base64url");
}
const signature = (code: string) => createHmac("sha256", key()).update(`asset:${code}`).digest().subarray(0, 16).toString("base64url");

/** What a label of this asset encodes (settings S30 print). */
export function signAssetQr(code: string) {
  if (!CODE.test(code)) throw new Error("invalid asset code");
  return `${QR_VERSION}.${code}.${signature(code)}`;
}

/** The asset code of a genuine label, or null (not ours, another version, edited, or signed with another key). */
export function verifyAssetQr(payload: string): string | null {
  const m = PAYLOAD.exec(payload.trim());
  if (!m) return null;
  return equal(m[2], signature(m[1])) ? m[1] : null;
}

/** #65 GET /repair/qr?payload= — S16: the code of a scanned genuine label. 404 QR_INVALID otherwise; CR-097: 409 QR_SCAN_DISABLED while the switch is off. */
export async function resolveQr(u: User, url: URL) {
  permit(u.permissions, "repair.ticket.report");
  if (!(await qrScanEnabled())) fail("QR_SCAN_DISABLED", "conflict");
  const code = verifyAssetQr((url.searchParams.get("payload") ?? "").slice(0, 200));
  if (!code) fail("QR_INVALID", "not_found");
  return { code };
}
