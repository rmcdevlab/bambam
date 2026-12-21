import "server-only";
import type { PoolClient } from "pg";
import { transaction } from "./db";
import { config } from "./config";
import type { User } from "./repository";
import { ApiError } from "./errors";
import { pictureClaim } from "./sso-claims";
import { costCenterPaymentClaim, fillBookingCostCenterFromSSO } from "./booking-defaults";
import { effectivePermissions } from "./permissions";
import * as repo from "./repository";
import type { NextRequest } from "next/server";
import { AOK_HEADER, aokReadPath, validAokKey } from "./aok";
import { stripBasePath } from "@/lib/app-path";
import { AOK_ID_TOKEN_HEADER, AOK_ACCESS_TOKEN_HEADER, AOK_VIEW_ROLE_HEADER } from "@/lib/aok-mode";
import { verifySSOIdentity } from "./sso";
export async function resolveRequest(request: NextRequest) {
  if (!request.headers.has(AOK_HEADER)) return resolveSession(request.cookies.get("bam_session")?.value);
  if (request.method !== "GET" || !aokReadPath(stripBasePath(request.nextUrl.pathname))) {
    throw new ApiError("forbidden", "AOK_READ_ONLY", "API credential is read-only");
  }
  const c = config();
  if (!validAokKey(request.headers.get(AOK_HEADER)!, c.AOK_SECRET_KEY_HASH)) {
    throw new ApiError("unauthenticated", "AOK_CREDENTIAL_REJECTED", "invalid API credential");
  }
  const idToken = request.headers.get(AOK_ID_TOKEN_HEADER), accessToken = request.headers.get(AOK_ACCESS_TOKEN_HEADER);
  if (!idToken || !accessToken) throw new ApiError("unauthenticated", "UNAUTHENTICATED", "SSO proof required");
  let identity;
  try { identity = await verifySSOIdentity(idToken, accessToken, c); }
  catch { throw new ApiError("unauthenticated", "UNAUTHENTICATED", "invalid SSO proof"); }
  // Provider-verified USER/sub, never browser-supplied employee/role claims.
  // Synchronization is the existing SSO user operation; business writes stay denied.
  const user = await upsertSSO(identity.payload.sub!, identity.info, identity.payload);
  const viewRole = request.headers.get(AOK_VIEW_ROLE_HEADER);
  return { user: viewRole === null ? user : await viewAsRole(user, viewRole), origin: null };
}

// CR-088: a local AOK user may view as a lower role of their own account (e.g. Admin → employee).
// Same person, same records; only role and permissions change, and only downwards: every
// permission of the viewed role must already be held. Requests without the AOK key never get here.
export async function viewAsRole(user: User, key: string, findRole: typeof repo.findRoleByKey = repo.findRoleByKey): Promise<User> {
  const denied = () => new ApiError("forbidden", "AOK_VIEW_ROLE_DENIED", "view role not allowed");
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(key)) throw denied();
  if (key === user.role) return user;
  const role = key === "super_admin" ? null : await findRole(key);
  if (!role) throw denied();
  const permissions = effectivePermissions(role.key, role.permissions);
  if (permissions.some(permission => !user.permissions.includes(permission))) throw denied();
  return { ...user, role: role.key, role_name: role.name, permissions };
}
export { createSession, deleteSession, assignSuperAdmins } from "./repository";
export type { User } from "./repository";
function effective(user: repo.User): repo.User {
  return { ...user, permissions: effectivePermissions(user.role, user.permissions) };
}
export async function getUser(id: string, db?: Pick<PoolClient, "query">) { return effective(await repo.findUser(id, db)); }
export async function resolveSession(token: string | undefined) {
  const principal = await repo.findSession(token);
  return { ...principal, user: effective(principal.user) };
}
export async function demoUser(role: string, db: PoolClient) { return effective(await repo.demoUser(role, db)); }
export async function upsertSSO(subject: string, info: Record<string, unknown>, claims: Record<string, unknown>) {
  const get = (key: string) => {
    for (const source of [info, claims]) {
      const v = source[key];
      if ((typeof v === "string" && v.trim()) || typeof v === "number") return String(v).trim();
    }
    return "";
  };
  const code = get("USER");
  const email = get("EMAIL") || get("email");
  if (!code) throw new ApiError("invalid", "SSO_CLAIM_MISSING", "USER claim missing");
  return transaction(async db => {
    const id = await repo.saveSSOUser([code, subject, ...["FIRSTNAME_TH", "LASTNAME_TH", "FIRSTNAME_EN", "LASTNAME_EN", "EMAIL", "DEPARTMENT", "DIVISION", "POSITION_TH"].map(k => (k === "EMAIL" ? email : get(k)) || null),
      pictureClaim(get("picture") || get("PICTURE"))], db);
    await fillBookingCostCenterFromSSO(email || null, costCenterPaymentClaim(info, claims), db);
    await repo.assignSuperAdmins(db);
    return getUser(id, db);
  });
}
export async function switchRole(oldToken: string, role: string) {
  const principal = await resolveSession(oldToken);
  return transaction(async db => {
    const demo = await demoUser(role, db), origin = principal.origin ?? principal.user.id;
    const session = await repo.createSession(demo.id, origin, db);
    await repo.deleteSession(oldToken, db);
    await repo.recordRoleSwitch(origin, demo.id, demo.role, principal.user.id, db);
    return { ...session, user: demo };
  });
}

export function displayName(u: User): string {
  return [u.first_name_th, u.last_name_th].map(s => s?.trim()).filter(Boolean).join(" ")
    || [u.first_name_en, u.last_name_en].map(s => s?.trim()).filter(Boolean).join(" ") || u.employee_code;
}
export function me(u: User) {
  return { id: u.id, employeeCode: u.employee_code, name: displayName(u), position: u.position_th,
    department: u.department, division: u.division, email: u.email, pictureUrl: u.picture_url ?? null, role: u.role, roleName: u.role_name,
    permissions: u.permissions, technicianCategories: [], isDemoUser: u.is_demo, environment: config().environment };
}
export async function listDemoUsers() {
  return (await repo.findDemoUsers()).map(r => ({ role: r.role, roleName: r.role_name,
    name: r.employee_code ? displayName(r as User) : `ผู้ใช้ตัวอย่าง ${r.role_name}` }));
}
