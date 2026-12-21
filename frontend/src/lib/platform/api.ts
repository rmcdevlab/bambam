import { appPath, stripBasePath } from "@/lib/app-path";
import { env } from "@/lib/env";
import { http } from "@/lib/http";
import { mockDemoUsers, mockMeByRole } from "./mocks";
import type { DemoUser, Me, Role } from "./types";

// Platform API (P1–P3). Returns mocks when NEXT_PUBLIC_USE_MOCKS=true so the UI
// can be built without the backend; the mock role is kept in localStorage.

const MOCK_ROLE_KEY = "bambam.mockRole";

/** The role the mock session is in (mock mode only); module mocks use it as the viewer. */
export function mockRole(): Role {
  try {
    const r = window.localStorage.getItem(MOCK_ROLE_KEY);
    if (r && r in mockMeByRole) return r;
  } catch {
    // storage unavailable — fall back to employee
  }
  return "employee";
}

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

export async function getMe(): Promise<Me> {
  if (env.useMocks) {
    await delay();
    return mockMeByRole[mockRole()];
  }
  return http.get<Me>("/me");
}

export async function getDemoUsers(): Promise<DemoUser[]> {
  if (env.useMocks) {
    await delay();
    return mockDemoUsers;
  }
  return http.get<DemoUser[]>("/dev/demo-users");
}

export async function switchRole(role: Role): Promise<Me> {
  if (env.useMocks) {
    await delay(400);
    if (!(role in mockMeByRole)) throw new Error("unknown role");
    try {
      window.localStorage.setItem(MOCK_ROLE_KEY, role);
    } catch {
      // ignore
    }
    return mockMeByRole[role];
  }
  return http.post<Me>("/dev/role-switch", { role });
}

/** Local API mode only (CR-088): view as `role` (a lower role of the own account), or null = own role. */
export async function setAokViewRole(role: Role | null): Promise<Me> {
  return http.post<Me>("/aok/view-role", { role });
}

/** Login start (S01). Full-page navigation: the API redirects to RMC SSO. */
export function loginUrl(next: string): string {
  return appPath(`/api/auth/login?${new URLSearchParams({ next: safeNext(next) })}`);
}

/** Logout endpoint: POSTed by a form so the browser follows the redirect to SSO End Session. */
export const LOGOUT_URL = appPath("/api/auth/logout");

/** Same-origin relative paths only; anything else becomes "/" (S01). Mirrors auth.SafeNext in Go. */
export function safeNext(next: string | null | undefined): string {
  next = next ? stripBasePath(next) : next;
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\r\n\\]/.test(next)) {
    return "/";
  }
  if (next.startsWith("/api/") || next.startsWith("/login") || next.startsWith("/signed-out")) return "/";
  return next;
}
