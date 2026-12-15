import "server-only";
import { AOK_SESSION_PREFIX } from "@/lib/aok-mode";
import { hashToken, randomToken } from "./crypto";
import { unauthenticated } from "./errors";

// CR-087: role previewed by the local role switcher (UI only; production still authorizes the real person).
export interface AokViewRole { role: string; roleName: string; permissions: string[] }
interface LocalAokSession { idToken: string; accessToken: string; expires: Date; viewRole?: AokViewRole }
const runtime = globalThis as typeof globalThis & { bambamAokSessions?: Map<string, LocalAokSession> };
function sessions() { return runtime.bambamAokSessions ??= new Map(); }
function prune() {
  for (const [key, value] of sessions()) if (value.expires.getTime() <= Date.now()) sessions().delete(key);
}

// Development-only, process-local storage. Provider tokens never enter browser
// cookies, localStorage, disk, URLs or the normal database session table.
export function createLocalAokSession(identity: LocalAokSession) {
  prune();
  if (identity.expires.getTime() <= Date.now()) throw unauthenticated();
  const token = AOK_SESSION_PREFIX + randomToken();
  sessions().set(hashToken(token).toString("hex"), { idToken: identity.idToken, accessToken: identity.accessToken, expires: identity.expires });
  return { token, expires: identity.expires };
}

export function localAokSession(token: string | undefined) {
  prune();
  if (!token?.startsWith(AOK_SESSION_PREFIX)) throw unauthenticated();
  const value = sessions().get(hashToken(token).toString("hex"));
  if (!value) throw unauthenticated();
  return value;
}

export function deleteLocalAokSession(token: string) { sessions().delete(hashToken(token).toString("hex")); }

// null returns the session to the signed-in person's own role. (CR-087)
export function setLocalAokViewRole(token: string | undefined, viewRole: AokViewRole | null) {
  const session = localAokSession(token);
  if (viewRole) session.viewRole = viewRole; else delete session.viewRole;
}
