export const BOOKINGS_STORAGE_KEY = "bambam.carBooking.bookings";
export const MAX_AUTO_APPROVE_DAYS_KEY = "bambam.carBooking.maxAutoApproveDays";
export const DEFAULT_MAX_AUTO_APPROVE_DAYS = 2;
export const APPROVAL_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 hours


export type StoredBookingItem = {
  id: string;
  bookingNumber: string;
  vehicleId?: string;
  vehicle: string;
  plate: string;
  vehicleProvince?: string;
  period: string;
  startDate?: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
  state: string;
  createdAt?: number;
  requesterName?: string;
  requesterEmail?: string;
  requesterRole?: string;
  notApprovedReason?: string;
  autoApproved?: boolean;
  consecutiveDays?: number;
  [key: string]: unknown;
};

export function loadMaxAutoApproveDays(): number {
  if (typeof window === "undefined") return DEFAULT_MAX_AUTO_APPROVE_DAYS;
  try {
    const raw = window.localStorage.getItem(MAX_AUTO_APPROVE_DAYS_KEY);
    if (!raw) return DEFAULT_MAX_AUTO_APPROVE_DAYS;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 30) {
      return Math.floor(parsed);
    }
  } catch {
    // Ignore storage read errors.
  }
  return DEFAULT_MAX_AUTO_APPROVE_DAYS;
}

export function saveMaxAutoApproveDays(days: number): void {
  if (typeof window === "undefined") return;
  try {
    const clamped = Math.max(0, Math.min(30, Math.floor(days)));
    window.localStorage.setItem(MAX_AUTO_APPROVE_DAYS_KEY, String(clamped));
  } catch {
    // Ignore storage write errors.
  }
}

const THAI_SHORT_MONTH_MAP: Record<string, number> = {
  "ม.ค.": 1,
  "ก.พ.": 2,
  "มี.ค.": 3,
  "เม.ย.": 4,
  "พ.ค.": 5,
  "มิ.ย.": 6,
  "ก.ค.": 7,
  "ส.ค.": 8,
  "ก.ย.": 9,
  "ต.ค.": 10,
  "พ.ย.": 11,
  "ธ.ค.": 12,
};

function isoToDayIndex(isoDate: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const utc = Date.UTC(year, month, day);
  return Number.isNaN(utc) ? null : Math.floor(utc / 86400000);
}

function parseBookingDayRange(b: StoredBookingItem): [number, number] | null {
  if (b.startDate && b.endDate) {
    const s = isoToDayIndex(b.startDate);
    const e = isoToDayIndex(b.endDate);
    if (s !== null && e !== null && e >= s) return [s, e];
  }
  if (typeof b.period === "string" && b.period.includes("·")) {
    const parts = b.period.split("·").map((p) => p.trim());
    const parsePart = (text: string): number | null => {
      const cleaned = text.replace(/^(รับรถ:|คืนรถ:|รับ|คืน)\s*/, "").trim();
      const tokens = cleaned.split(/\s+/);
      if (tokens.length < 3) return null;
      const day = Number(tokens[0]);
      const monthNum = THAI_SHORT_MONTH_MAP[tokens[1]];
      const yearRaw = Number(tokens[2]);
      if (!day || !monthNum || !yearRaw) return null;
      const gregorianYear = yearRaw > 2400 ? yearRaw - 543 : yearRaw;
      const utc = Date.UTC(gregorianYear, monthNum - 1, day);
      return Number.isNaN(utc) ? null : Math.floor(utc / 86400000);
    };
    const s = parsePart(parts[0] || "");
    const e = parsePart(parts[1] || "");
    if (s !== null && e !== null && e >= s) return [s, e];
  }
  return null;
}

/**
 * Calculates the total consecutive days streak for a user when adding a new
 * booking `[startDate..endDate]`, counting both the new booking's days and any
 * adjacent/overlapping active bookings by the same user.
 */
export function calculateConsecutiveBookingDays(
  bookings: StoredBookingItem[],
  userEmail: string,
  userName: string,
  startDate: string,
  endDate: string,
): { singleDurationDays: number; consecutiveStreakDays: number } {
  const sIdx = isoToDayIndex(startDate);
  const eIdx = isoToDayIndex(endDate);
  if (sIdx === null || eIdx === null || eIdx < sIdx) {
    return { singleDurationDays: 0, consecutiveStreakDays: 0 };
  }
  const singleDurationDays = eIdx - sIdx + 1;
  const occupiedDays = new Set<number>();
  for (let d = sIdx; d <= eIdx; d++) {
    occupiedDays.add(d);
  }

  const emailLower = userEmail.trim().toLowerCase();
  const nameTrim = userName.trim();
  const activeStates = new Set(["pendingApproval", "waitingPickup", "approved", "inUse", "returned"]);

  for (const b of bookings) {
    if (!b || !activeStates.has(b.state)) continue;
    if (b.id === "booking-002") continue; // Ignore static demo sample
    const bEmail = (b.requesterEmail || "").trim().toLowerCase();
    const bName = (b.requesterName || "").trim();
    const sameUser = emailLower
      ? bEmail === emailLower
      : Boolean(nameTrim && bName === nameTrim);
    if (!sameUser) continue;

    const range = parseBookingDayRange(b);
    if (!range) continue;
    for (let d = range[0]; d <= range[1]; d++) {
      occupiedDays.add(d);
    }
  }

  // Walk contiguous days backward from sIdx and forward from eIdx
  let streakStart = sIdx;
  while (occupiedDays.has(streakStart - 1)) {
    streakStart--;
  }
  let streakEnd = eIdx;
  while (occupiedDays.has(streakEnd + 1)) {
    streakEnd++;
  }

  return {
    singleDurationDays,
    consecutiveStreakDays: streakEnd - streakStart + 1,
  };
}

export function normalizePlateKey(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw
    .trim()
    .replace(/\s*(กรุงเทพมหานคร|กรุงเทพฯ|กรุงเทพ)\s*$/, "")
    .replace(/[\s-]+/g, "")
    .toLowerCase();
}

/**
 * Reads all bookings from storage, automatically expires any `pendingApproval`
 * booking whose 2-hour approval window has elapsed, persists if changed,
 * and returns the up-to-date list.
 */
export function sweepExpiredBookings(nowMs = Date.now()): StoredBookingItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw =
      window.localStorage.getItem(BOOKINGS_STORAGE_KEY) ||
      window.sessionStorage.getItem(BOOKINGS_STORAGE_KEY) ||
      "[]";
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    let changed = false;
    const next: StoredBookingItem[] = parsed.map((item: StoredBookingItem) => {
      if (
        item &&
        item.state === "pendingApproval" &&
        typeof item.createdAt === "number" &&
        item.createdAt + APPROVAL_WINDOW_MS <= nowMs
      ) {
        changed = true;
        return {
          ...item,
          state: "notApproved",
          notApprovedReason: "expired",
        };
      }
      return item;
    });

    if (changed) {
      const json = JSON.stringify(next);
      window.localStorage.setItem(BOOKINGS_STORAGE_KEY, json);
      window.sessionStorage.setItem(BOOKINGS_STORAGE_KEY, json);
    }
    return next;
  } catch {
    return [];
  }
}

export function findActivePendingBookingForVehicle(
  bookings: StoredBookingItem[],
  vehicleId: string,
  vehiclePlate: string,
  nowMs = Date.now(),
): StoredBookingItem | null {
  const targetPlateKey = normalizePlateKey(vehiclePlate);
  for (let i = bookings.length - 1; i >= 0; i--) {
    const b = bookings[i];
    if (!b || b.state !== "pendingApproval") continue;
    if (typeof b.createdAt === "number" && b.createdAt + APPROVAL_WINDOW_MS <= nowMs) {
      continue;
    }
    const idMatch = Boolean(b.vehicleId && b.vehicleId === vehicleId);
    const plateMatch =
      Boolean(targetPlateKey) && normalizePlateKey(b.plate) === targetPlateKey;
    if (idMatch || plateMatch) {
      return b;
    }
  }
  return null;
}

export function findOverlappingActiveBookingForVehicle(
  bookings: StoredBookingItem[],
  vehicleId: string,
  vehiclePlate: string,
  startDate: string,
  endDate: string,
): StoredBookingItem | null {
  if (!startDate || !endDate) return null;
  const sIdx = isoToDayIndex(startDate);
  const eIdx = isoToDayIndex(endDate);
  if (sIdx === null || eIdx === null || eIdx < sIdx) return null;

  const targetPlateKey = normalizePlateKey(vehiclePlate);
  const activeConfirmedStates = new Set(["waitingPickup", "approved", "inUse"]);

  for (let i = bookings.length - 1; i >= 0; i--) {
    const b = bookings[i];
    if (!b || b.id === "booking-002" || !activeConfirmedStates.has(b.state)) continue;
    const idMatch = Boolean(b.vehicleId && b.vehicleId === vehicleId);
    const plateMatch =
      Boolean(targetPlateKey) && normalizePlateKey(b.plate) === targetPlateKey;
    if (!idMatch && !plateMatch) continue;

    const range = parseBookingDayRange(b);
    if (!range) continue;
    if (sIdx <= range[1] && eIdx >= range[0]) {
      return b;
    }
  }
  return null;
}

export function formatApprovalRemaining(createdAt?: number, nowMs = Date.now()): string {
  const end = (createdAt || nowMs) + APPROVAL_WINDOW_MS;
  const sec = Math.max(0, Math.floor((end - nowMs) / 1000));
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}
