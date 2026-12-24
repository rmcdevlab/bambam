import { ApiError } from "@/lib/http";
import { monthLabel, rangeLabel } from "@/lib/dashboard-period";
import { mockMeByRole } from "@/lib/platform/mocks";
import { can, PERM } from "@/lib/platform/permissions";
import { roomAt } from "./plan-geometry";
import { ticketPriority } from "./priority";
import type { Role } from "@/lib/platform/types";
import type {
  Holiday,
  TransferTarget,
  AssetLookup,
  AreaType,
  Asset,
  AssetType,
  Building,
  Category,
  CategoryRef,
  CreateAssetRequest,
  CreateTicketRequest,
  DuplicatesQuery,
  DuplicateTicket,
  FloorPlan,
  RoomPlan,
  FollowRequest,
  Overview,
  OverviewBuilding,
  SiteBlock,
  OverviewCounts,
  Photo,
  PersonRef,
  PlanShape,
  Priority,
  PrioritySource,
  RecentPlace,
  Ref,
  StaffRef,
  Room,
  TicketCounts,
  TicketCountsQuery,
  TicketDetail,
  MyTicketPage,
  MyTicketsQuery,
  TeamCloseRequest,
  TicketListQuery,
  TicketPage,
  TicketStatus,
  TicketStep,
  TicketSummary,
  TimelineEvent,
  UpdateAssetRequest,
  OwnerAdmin,
} from "./types";
import { categoryUsedIn } from "./types";

// Mock data for building the UI without the backend (NEXT_PUBLIC_USE_MOCKS=true).
// Categories / symptoms = the real master (CR-014, same ids as migration 20261019000001); buildings,
// rooms and tickets are sample data (_common.md §8, seed.go) — names are fictional.
// Dates are relative to "now" so today / yesterday / this year formats show up.
//
// Scenarios — pick with `?mock=<name>` on any page (remembered in localStorage) or
// `localStorage["bambam.repair.mockScenario"]`; `?mock=normal` resets:
//   normal          sample data (default)
//   empty           no tickets at all (master data still loads, so S03 works)
//   error           every read fails; create and upload fail with a network error
//   forbidden       S07 shows the forbidden state for every ticket
//   slow            normal data after 3 s (loading skeletons)
//   validation      create returns VALIDATION_FAILED for symptoms / room / photos
//   master_changed  create returns MASTER_DATA_CHANGED
//   upload_error    every photo upload fails (tile "ลองใหม่")
//   follow_closed   S04 "ติดตามเคสนี้" fails with 409 TICKET_CLOSED (case closed meanwhile)
// Stage 4 (F03 / F04 / F05) follows the backend rules in every scenario: a report on the category +
// floor + room of an open ticket, with no extra spot or the same one, is refused (409 DUPLICATE_FOUND
// with the matches, or OWN_TICKET_AWAITING_RATING for the viewer's own resolved ticket); another extra
// spot is only "similar" and can be sent (CR-020). As พนักงาน (วรรณา), no extra spot: ระบบปรับอากาศ
// ชั้น 5 ห้องประชุม 5A → someone else's case (ติดตามเคสนี้; type any extra spot → similar, can send) ·
// 5B → own case (its spot is "ฝั่งหน้าต่าง") · ประปา ชั้น 2 ห้องน้ำหญิง → own ticket awaiting rating ·
// ไฟฟ้า ชั้น 6 สำนักงานชั้น 6 → already following. Team mode: หัวหน้าแม่บ้าน /
// หัวหน้ารปภ. only; 166 is มาลี's team record (ส่งต่อให้ช่าง for her and admin).
// Fixed ids: MOCK_IDS.forbiddenTicket is someone else's ticket (forbidden for the employee in
// `normal`); MOCK_IDS.notFoundTicket does not exist (S07 not-found state).
// Stage 3D (S29, CR-016): อาคาร 1 uses the migration ids and real room outlines; tickets 160–165 sit in
// its rooms (160 overdue, 161 reworking, 162 critical). #27 / #30 follow the scenarios: `empty` → no
// tickets and no equipment, `error` → reads fail, `forbidden` → 403, `slow` → skeletons. Equipment
// writes keep the backend rules (AC-1-004 is inactive, so its code is taken). Switch role with the
// role switcher: `settings.assets.manage` edits, `repair.overview.view` reads, other roles get 403 (S02 Home).
// Stage 5 QR (#25, F13-B): `AC-05-012` = แอร์ห้องประชุม 5B (อาคารฝั่ง Office ชั้น 5 → ระบบปรับอากาศ prefilled;
// that room + category already has วรรณา's open case, so S03 shows the duplicate card in step 2, like the
// server) · `AC-W1-001` = แอร์ in โกดังเก็บของ 1 (ตัวอย่าง): found, `category: null` (CR-025: the warehouse
// type does not use ระบบปรับอากาศ) · the 3D codes (`AC-1-003` …) are found too · anything else → 404
// `ASSET_NOT_FOUND`. Codes match ignoring case; moving an asset in S29 changes the room the lookup returns.
// `empty` → every code 404 · `error` → network error · `forbidden` / no `repair.ticket.report` → 403.

export const MOCK_SCENARIOS = [
  "normal",
  "empty",
  "error",
  "forbidden",
  "slow",
  "validation",
  "master_changed",
  "upload_error",
  "follow_closed",
] as const;
export type MockScenario = (typeof MOCK_SCENARIOS)[number];

const SCENARIO_KEY = "bambam.repair.mockScenario";

export function mockScenario(): MockScenario {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("mock");
    if (fromUrl && (MOCK_SCENARIOS as readonly string[]).includes(fromUrl)) {
      window.localStorage.setItem(SCENARIO_KEY, fromUrl);
      return fromUrl as MockScenario;
    }
    const saved = window.localStorage.getItem(SCENARIO_KEY);
    if (saved && (MOCK_SCENARIOS as readonly string[]).includes(saved)) return saved as MockScenario;
  } catch {
    // no window / storage — default
  }
  return "normal";
}

export const mockErrors = {
  server: () => new ApiError(500, "INTERNAL", "mock: server error"),
  network: () => new ApiError(0, "NETWORK", "mock: network error"),
  forbidden: () => new ApiError(403, "FORBIDDEN", "mock: not allowed"),
  notFound: () => new ApiError(404, "TICKET_NOT_FOUND", "mock: ticket not found"),
  photoNotFound: () => new ApiError(404, "PHOTO_NOT_FOUND", "mock: photo not found"),
  masterChanged: () => new ApiError(422, "MASTER_DATA_CHANGED", "mock: master data changed"),
  categoryNotForBuilding: () => new ApiError(422, "CATEGORY_NOT_FOR_BUILDING", "mock: category not used in this building type"),
  validation: () =>
    new ApiError(400, "VALIDATION_FAILED", "mock: validation failed", {
      symptomIds: "MIN_ITEMS",
      roomId: "REQUIRED",
      photoIds: "MIN_ITEMS",
    }),
};

// ---- time helpers ----

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const later = (ms: number) => new Date(Date.now() + ms).toISOString();

// ---- master data ----

// CR-014 master: ids match the migration, so mock and real data line up.
const catId = (n: number) => `c014ca70-0000-4000-8000-00000000000${n}`;
const symId = (c: number, s: number) => `c0145e00-000${c}-4000-8000-00000000000${s}`;
const bldId = (n: number) => `b1000000-0000-4000-8000-00000000000${n}`;
const floorId = (b: number, level: number) => `f1000000-0000-4000-8000-0000000${b}0${level.toString().padStart(3, "0")}`;
const roomId = (b: number, level: number, k: number) => `e1000000-0000-4000-8000-${b}${level.toString().padStart(3, "0")}${k.toString().padStart(8, "0")}`;

// CR-025 building types (migration 20261029000001 ids): อาคารสำนักงาน · โกดังเก็บของ · พื้นที่ภายนอกอาคาร.
export const BT_OFFICE: Ref = { id: "c025b700-0000-4000-8000-000000000001", name: "อาคารสำนักงาน" };
export const BT_WAREHOUSE: Ref = { id: "c025b700-0000-4000-8000-000000000002", name: "โกดังเก็บของ" };
export const BT_OUTDOOR: Ref = { id: "c025b700-0000-4000-8000-000000000003", name: "พื้นที่ภายนอกอาคาร" };
const O = BT_OFFICE.id, W = BT_WAREHOUSE.id, X = BT_OUTDOOR.id;

// [name, icon, symptoms with the owner-accepted priorities, building types (CR-025 table)] — every default is medium.
const categoryData: [string, string, [string, Priority][], string[]][] = [
  ["ไฟฟ้าและแสงสว่าง", "zap", [["ไฟไม่ติด/ไฟกะพริบ", "medium"], ["ปลั๊กไม่มีไฟ/สวิตช์เสีย", "medium"], ["ไฟตกหรือดับ", "high"], ["มีกลิ่นไหม้/ประกายไฟ", "critical"]], [O, W, X]],
  ["ระบบปรับอากาศ", "snowflake", [["แอร์ไม่เย็น", "medium"], ["น้ำหยด/รั่วซึม", "high"], ["มีเสียงดัง", "medium"], ["มีกลิ่น", "low"], ["เปิดไม่ติด", "high"], ["รีโมทเสีย", "low"]], [O]],
  ["ประปาและสุขาภิบาล", "droplets", [["น้ำไม่ไหล", "high"], ["น้ำรั่วซึม", "high"], ["ท่อตัน", "medium"], ["ก๊อก/วาล์วเสีย", "medium"], ["ชักโครกเสีย", "medium"], ["ที่กดน้ำยาเช็ดฝาชักโครก/กล่องทิชชู่ชำรุด", "low"]], [O, W, X]],
  ["ห้องประชุมและโสตทัศนูปกรณ์", "presentation", [["ไมค์ไม่มีเสียง/เสียงขาด", "medium"], ["ลำโพงไม่ดัง", "medium"], ["จอไม่แสดงผล/ไม่ติด", "medium"], ["กล้องไม่ทำงาน", "medium"], ["สายสัญญาณ HDMI เสีย", "medium"]], [O]],
  ["อาคารและพื้นที่ส่วนกลาง", "building-2", [["ฝ้า/ผนังชำรุด", "medium"], ["พื้นแตก/ร่อน", "medium"], ["ประตู/กระจกเสีย", "medium"], ["หลังคารั่ว", "high"], ["สีลอก", "low"], ["เสี่ยงหล่นใส่คน", "critical"]], [O, W]],
  ["ลานจอด / ไม้กั้น", "square-parking", [["ไม้กั้นค้าง/ไม่ยกลง", "high"], ["ไม้กั้นไม่ทำงาน", "high"], ["ไม้กั้นหัก/ชำรุด", "medium"], ["ที่จอดรถชำรุด/พื้นแตก", "low"], ["เส้นจราจรลบเลือน", "low"], ["ป้าย/สัญญาณจราจรเสีย", "medium"], ["ไฟส่องสว่างลานจอดดับ", "medium"]], [X]],
  ["อื่น ๆ", "ellipsis", [["ใช้งานไม่ได้", "medium"], ["มีเสียง/กลิ่นผิดปกติ", "medium"], ["รั่วซึมชำรุด", "medium"], ["มีความเสี่ยงอันตราย", "critical"]], []],
];

export const mockCategories: Category[] = categoryData.map(([name, icon, symptoms, buildingTypeIds], i) => ({
  id: catId(i + 1),
  name,
  icon,
  defaultPriority: "medium",
  isOther: i === categoryData.length - 1,
  buildingTypeIds,
  symptoms: symptoms.map(([s, priority], j) => ({ id: symId(i + 1, j + 1), name: s, priority })),
}));

/** Same sample rooms as backend seed.go: floor 2 of the main building has > 9 rooms (S03 picker). */
function sampleRooms(b: number, level: number): Room[] {
  const n = String(level);
  const meetings = b === 1 && level === 2 ? ["A", "B", "C", "D", "E", "F"] : ["A", "B"];
  const rooms: [string, AreaType][] = [
    ...meetings.map((m): [string, AreaType] => [`ห้องประชุม ${n}${m}`, "meeting_room"]),
    [`สำนักงานชั้น ${n}`, "office"],
    ["ห้องน้ำชาย", "restroom"],
    ["ห้องน้ำหญิง", "restroom"],
    ...(b === 1 ? [["Pantry", "pantry"] as [string, AreaType]] : []),
    [`พื้นที่ส่วนกลางชั้น ${n}`, "common_area"],
  ];
  return rooms.map(([name, areaType], k) => ({ id: roomId(b, level, k + 1), name, areaType }));
}

// CR-016: อาคาร 1 — real building, same ids as migration 20261020000001. 6 floors of 32 × 15 m; room
// outlines traced from attachments/building plan/1-อาคาร 1.pdf (metres, origin top-left, x right, z down).
export const B1_ID = "c016b1d0-0000-4000-8000-000000000001";
export const B1_SIZE = { widthM: 32, depthM: 15, floorHeightM: 3.5 } as const;
const b1FloorId = (level: number) => `c016f100-0000-4000-8000-00000000000${level}`;
const b1RoomId = (level: number, k: number) => `c016e00${level}-0000-4000-8000-${k.toString().padStart(12, "0")}`;
/** [name, area type, id key, outline] per floor; the common area (key 99) is the rest of the floor. */
const B1_ROOMS: Record<number, [string, AreaType, number, PlanShape][]> = {
  1: [
    ["Data and Digitization", "office", 1, [[0, 0], [12, 0], [12, 6], [0, 6]]],
    ["ห้องย่อย", "other", 2, [[0, 6], [4, 6], [4, 9], [0, 9]]],
    ["Marketing ทีมพี่สุ้ง", "office", 3, [[0, 9], [12, 9], [12, 15], [0, 15]]],
    ["HR 1", "office", 4, [[24, 0], [28, 0], [28, 4.35], [24, 4.35]]],
    ["HR 2", "office", 5, [[28, 0], [32, 0], [32, 5.2], [28, 5.2]]],
    ["HR 3", "office", 6, [[24, 9], [32, 9], [32, 15], [24, 15]]],
    ["ห้องน้ำ", "restroom", 7, [[12, 0], [16, 0], [16, 6], [12, 6]]],
    ["พื้นที่ส่วนกลางชั้น 1", "common_area", 99, [[12, 0], [24, 0], [24, 4.35], [28, 4.35], [28, 5.2], [32, 5.2], [32, 9], [24, 9], [24, 15], [12, 15], [12, 9], [4, 9], [4, 6], [12, 6]]],
  ],
  2: [
    ["Call center 1", "office", 1, [[0, 0], [12, 0], [12, 9], [0, 9]]],
    ["RMC METRO - ท่าหลวง", "office", 2, [[20, 0], [32, 0], [32, 9], [20, 9]]],
    ["Call center 2", "office", 3, [[0, 9], [20, 9], [20, 15], [0, 15]]],
    ["RRC METRO - ท่าหลวง", "office", 4, [[24, 9], [32, 9], [32, 15], [24, 15]]],
    ["ห้องประชุม อ.1 ห้อง 201", "meeting_room", 6, [[20, 9], [24, 9], [24, 15], [20, 15]]], // CR-069
    ["ห้องน้ำ", "restroom", 5, [[12, 0], [16, 0], [16, 6], [12, 6]]],
    ["พื้นที่ส่วนกลางชั้น 2", "common_area", 99, [[12, 0], [20, 0], [20, 9], [12, 9]]],
  ],
  3: [
    ["RMC METRO - ท่าหลวง 1", "office", 1, [[0, 0], [12, 0], [12, 6], [0, 6]]],
    ["RMC METRO - ท่าหลวง 2", "office", 2, [[20, 0], [32, 0], [32, 6], [20, 6]]],
    ["WPS ห้องพี่มีด", "office", 3, [[0, 9], [4, 9], [4, 15], [0, 15]]],
    ["RMC METRO - ท่าหลวง 3", "office", 4, [[4, 9], [32, 9], [32, 15], [4, 15]]],
    ["ห้องน้ำ", "restroom", 5, [[12, 0], [16, 0], [16, 6], [12, 6]]],
    ["พื้นที่ส่วนกลางชั้น 3", "common_area", 99, [[12, 0], [20, 0], [20, 6], [32, 6], [32, 9], [0, 9], [0, 6], [12, 6]]],
  ],
  4: [
    ["อ.1 ห้อง 401", "meeting_room", 1, [[0, 0], [8, 0], [8, 15], [0, 15]]],
    ["WPS ห้องกาแฟ", "pantry", 2, [[8, 0], [12, 0], [12, 6], [8, 6]]],
    ["RMC Excellence พี่จร 1", "office", 3, [[20, 0], [24, 0], [24, 6], [20, 6]]],
    ["RMC Excellence พี่จร 2", "office", 4, [[24, 0], [28, 0], [28, 6], [24, 6]]],
    ["RMC Excellence พี่จร 3", "office", 5, [[28, 0], [32, 0], [32, 6], [28, 6]]],
    ["RMC Excellence", "office", 6, [[8, 9], [32, 9], [32, 15], [8, 15]]],
    ["ห้องน้ำ", "restroom", 7, [[12, 0], [16, 0], [16, 6], [12, 6]]],
    ["พื้นที่ส่วนกลางชั้น 4", "common_area", 99, [[12, 0], [20, 0], [20, 6], [32, 6], [32, 9], [8, 9], [8, 6], [12, 6]]],
  ],
  5: [
    ["Safety and Environment", "office", 1, [[0, 0], [12, 0], [12, 6], [0, 6]]], // CR-082: RMC Network 1 + ห้องย่อย + บัญชี
    ["Legal & GRC ห้องเอกสาร", "office", 4, [[20, 0], [24, 0], [24, 6], [20, 6]]],
    ["License", "office", 5, [[24, 0], [28, 0], [28, 3], [24, 3]]],
    ["UMO", "office", 6, [[24, 3], [28, 3], [28, 6], [24, 6]]],
    ["BSSD พี่โอ", "office", 7, [[28, 0], [32, 0], [32, 6], [28, 6]]],
    ["RMC Network Director พี่เอ็ม", "office", 8, [[0, 9], [4, 9], [4, 15], [0, 15]]],
    ["Franchise Management", "office", 10, [[4, 9], [16, 9], [16, 15], [4, 15]]], // CR-069: RMC Network 2 + Franchise
    ["Legal & GRC", "office", 11, [[16, 9], [22, 9], [22, 15], [16, 15]]],
    ["CCM", "office", 12, [[22, 9], [28, 9], [28, 15], [22, 15]]],
    ["BAM", "office", 13, [[28, 9], [32, 9], [32, 15], [28, 15]]],
    ["ห้องน้ำ", "restroom", 14, [[12, 0], [16, 0], [16, 6], [12, 6]]],
    ["พื้นที่ส่วนกลางชั้น 5", "common_area", 99, [[12, 0], [20, 0], [20, 6], [32, 6], [32, 9], [0, 9], [0, 6], [12, 6]]],
  ],
  6: [
    ["อ.1 ห้อง CPAC Common room", "meeting_room", 1, [[0, 0], [8, 0], [8, 6], [0, 6]]],
    ["สำรอง คจ.", "office", 2, [[8, 0], [12, 0], [12, 6], [8, 6]]],
    ["ห้องเอกสาร Legal & GRC", "office", 3, [[20, 0], [24, 0], [24, 6], [20, 6]]],
    ["Strategic Planning", "office", 4, [[24, 0], [32, 0], [32, 6], [24, 6]]],
    ["Head of Concrete Business ห้องพี่หก", "office", 5, [[0, 9], [8, 9], [8, 15], [0, 15]]],
    ["เลขา", "office", 6, [[8, 9], [12, 9], [12, 15], [8, 15]]],
    ["อ.1 ห้อง CPAC 72 ปี", "meeting_room", 7, [[12, 9], [24, 9], [24, 15], [12, 15]]],
    ["QMIX พี่นุ้ย", "office", 8, [[24, 9], [29.2, 9], [29.2, 15], [24, 15]]],
    ["Strategic Planning พี่ปี", "office", 9, [[29.2, 9], [32, 9], [32, 15], [29.2, 15]]],
    ["พื้นที่ส่วนกลางชั้น 6", "common_area", 99, [[12, 0], [20, 0], [20, 6], [32, 6], [32, 9], [0, 9], [0, 6], [12, 6]]],
  ],
};
/** Room outlines by room id (mock #30). */
const b1Shapes = new Map<string, PlanShape>(
  Object.entries(B1_ROOMS).flatMap(([level, list]) => list.map(([, , k, shape]) => [b1RoomId(Number(level), k), shape] as const)),
);

// CR-008 names: อาคารหลัก → อาคารฝั่ง Office, อาคารด้านหลัง → อาคาร Office โรงงานบางซ่อน (ids unchanged).
// CR-014: the car park is an outdoor "building" with one floor and room (migration ids).
export const mockBuildings: Building[] = [
  ...[
    { name: "อาคารฝั่ง Office", floors: 7 },
    { name: "อาคาร Office โรงงานบางซ่อน", floors: 2 },
  ].map((b, i) => ({
    id: bldId(i + 1),
    name: b.name,
    buildingType: BT_OFFICE,
    floors: Array.from({ length: b.floors }, (_, k) => ({
      id: floorId(i + 1, k + 1), name: String(k + 1), level: k + 1, rooms: sampleRooms(i + 1, k + 1),
    })),
  })),
  {
    id: "c014b1d0-0000-4000-8000-000000000001",
    name: "พื้นที่ภายนอกอาคาร",
    buildingType: BT_OUTDOOR,
    floors: [{
      id: "c014f100-0000-4000-8000-000000000001", name: "ลานจอดรถ", level: 1,
      rooms: [{ id: "c014e000-0000-4000-8000-000000000001", name: "ลานจอดรถ", areaType: "parking" }],
    }, {
      // CR-084: the reporter types where it is.
      id: "c084f100-0000-4000-8000-000000000001", name: "อื่น ๆ", level: 2,
      rooms: [{ id: "c084e000-0000-4000-8000-000000000001", name: "อื่น ๆ", areaType: "other", isOther: true }],
    }],
  },
  {
    id: B1_ID,
    name: "อาคาร 1",
    buildingType: BT_OFFICE,
    floors: Object.entries(B1_ROOMS).map(([level, list]) => ({
      id: b1FloorId(Number(level)), name: level, level: Number(level),
      rooms: list.map(([name, areaType, k]) => ({ id: b1RoomId(Number(level), k), name, areaType })),
    })),
  },
  // CR-025: the mock warehouse from the migration, until the owner sends the real ones.
  {
    id: "c025b1d0-0000-4000-8000-000000000001",
    name: "โกดังเก็บของ 1 (ตัวอย่าง)",
    buildingType: BT_WAREHOUSE,
    floors: [{
      id: "c025f100-0000-4000-8000-000000000001", name: "1", level: 1,
      rooms: [
        { id: "c025e000-0000-4000-8000-000000000001", name: "พื้นที่เก็บสินค้า", areaType: "other" },
        { id: "c025e000-0000-4000-8000-000000000002", name: "พื้นที่ส่วนกลางชั้น 1", areaType: "common_area" },
      ],
    }],
  },
];

const cat = (n: number): CategoryRef => ({ id: mockCategories[n - 1].id, name: mockCategories[n - 1].name, icon: mockCategories[n - 1].icon });
const sym = (c: number, ...s: number[]): Ref[] => s.map((n) => {
  const { id, name } = mockCategories[c - 1].symptoms[n - 1];
  return { id, name };
});
const bld = (n: number): Ref => ({ id: mockBuildings[n - 1].id, name: mockBuildings[n - 1].name });
const flr = (b: number, level: number): Ref => {
  const f = mockBuildings[b - 1].floors[level - 1];
  return { id: f.id, name: f.name };
};
const room = (b: number, level: number, name: string): Ref => {
  const r = mockBuildings[b - 1].floors[level - 1].rooms.find((x) => x.name === name);
  if (!r) throw new Error(`mock room ${name} not on ${b}/${level}`);
  return { id: r.id, name: r.name };
};

/** Sample categories switched off by CR-014 — older tickets still point at them. */
const legacy = {
  furniture: { category: { id: "6f1c2a90-0000-4000-8000-000000000004", name: "อาคารและเฟอร์นิเจอร์", icon: "armchair" }, symptoms: [{ id: "11a00000-0000-4000-8000-000000040003", name: "เก้าอี้ชำรุด" }] },
  cleaning: { category: { id: "6f1c2a90-0000-4000-8000-000000000005", name: "ความสะอาด", icon: "sparkles" }, symptoms: [{ id: "11a00000-0000-4000-8000-000000050001", name: "พื้นเปียก" }] },
} satisfies Record<string, { category: CategoryRef; symptoms: Ref[] }>;

// ---- people (ids match lib/platform/mocks where the person is a demo user) ----

const person = (role: Role): PersonRef => {
  const m = mockMeByRole[role];
  return { id: m.id, name: m.name, department: m.department };
};

export const mockPeople = {
  wanna: person("employee"),
  kittipat: { id: "a3d9e2b4-0000-4000-8000-000000000012", name: "กิตติพัฒน์ แสงทอง", department: "ฝ่ายจัดซื้อ" },
  malee: person("housekeeper_lead"),
  somsak: person("security_lead"),
  // CR-066: technicians are Admins; ธนากร stays as sample data (no demo login of their own)
  thanakorn: { id: "d2e8a1b0-0000-4000-8000-000000000004", name: "ธนากร พึ่งบุญ", department: "ฝ่ายอาคารสถานที่" },
  weera: { id: "d2e8a1b0-0000-4000-8000-000000000014", name: "วีระ มั่นคง", department: "ฝ่ายอาคารสถานที่" },
  suriya: { id: "d2e8a1b0-0000-4000-8000-000000000024", name: "สุริยา ทองมา", department: "ฝ่ายอาคารสถานที่" },
  anucha: { id: "d2e8a1b0-0000-4000-8000-000000000034", name: "อนุชา ใจกล้า", department: "ฝ่ายอาคารสถานที่" },
  paweena: person("admin"),
} satisfies Record<string, PersonRef>;

// ---- photos: inline SVG placeholders (no backend files in mock mode) ----

function placeholderSvg(hue: number, label: string, size: number): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 400 400">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="hsl(${hue} 55% 78%)"/><stop offset="1" stop-color="hsl(${hue} 45% 52%)"/>` +
    `</linearGradient></defs><rect width="400" height="400" fill="url(#g)"/>` +
    `<circle cx="200" cy="170" r="56" fill="hsl(${hue} 60% 92% / .55)"/>` +
    `<text x="200" y="300" font-family="sans-serif" font-size="30" text-anchor="middle" fill="hsl(${hue} 50% 18%)">${label}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

let photoSeq = 0;
function mockPhoto(hue: number, label: string): Photo {
  photoSeq += 1;
  return {
    id: `c7e4b1d2-0000-4000-8000-${photoSeq.toString().padStart(12, "0")}`,
    thumbUrl: placeholderSvg(hue, label, 240),
    url: placeholderSvg(hue, label, 1200),
  };
}

const HUE = { ac: 200, electric: 45, water: 190, building: 25, clean: 140, result: 150 };

// ---- tickets ----

type Seed = {
  n: number;
  status: TicketStatus;
  priority: Priority;
  prioritySource?: PrioritySource;
  /** Index in the CR-014 master; 0 = typed category before CR-014 ("อื่นๆ", `category: null`). */
  category: number;
  categoryOther?: string;
  symptoms: number[];
  /** A switched-off sample category (tickets before CR-014). */
  legacy?: { category: CategoryRef; symptoms: Ref[] };
  symptomOther?: string;
  building: number;
  floor: number;
  /** Room name on that floor (CR-014); tickets before CR-014 have none. */
  room?: string;
  location?: string;
  details?: string;
  reporter: PersonRef;
  technician?: PersonRef;
  subscribers?: PersonRef[];
  createdAgo: number;
  assessedAgo?: number;
  resolvedAgo?: number;
  closedAgo?: number;
  closedReason?: TicketSummary["closedReason"];
  photos: Photo[];
  result?: { note: string; photos: Photo[] };
  rating?: number;
  ratingComment?: string;
  sendBackCount?: number;
  /** A later `assessment_changed` (CR-008 reason) that moves the date by `days`. */
  dateChange?: { ago: number; days: number; reason: string };
  extraEvents?: TimelineEvent[];
  /** After photos of a team-handled record (F04). */
  teamPhotos?: Photo[];
  ticketNo?: string;
  contractor?: { id: string; name: string; types: string[]; rating?: number };
};

const ticketId = (n: number) => `0b9c6a1e-0000-4000-8000-000000000${n.toString().padStart(3, "0")}`;

export const MOCK_IDS = {
  /** Reported by กิตติพัฒน์, not followed by วรรณา → forbidden for the employee demo user. */
  forbiddenTicket: ticketId(141),
  notFoundTicket: "00000000-0000-4000-8000-000000000404",
  /** Resolved ticket awaiting the employee's confirmation. */
  awaitingTicket: ticketId(148),
};

let eventSeq = 0;
function ev(type: TimelineEvent["type"], actor: PersonRef | null, at: string, extra: Partial<TimelineEvent> = {}): TimelineEvent {
  eventSeq += 1;
  return {
    id: `9a7f0000-0000-4000-8000-${eventSeq.toString().padStart(12, "0")}`,
    type,
    actor,
    at,
    note: null,
    photos: [],
    data: {},
    ...extra,
  };
}

function build(s: Seed): TicketDetail {
  const createdAt = ago(s.createdAgo);
  const assessedAt = s.assessedAgo !== undefined ? ago(s.assessedAgo) : null;
  const firstDoneOn = assessedAt ? new Date(new Date(assessedAt).getTime() + 2 * DAY).toISOString().slice(0, 10) : null;
  const expectedDoneOn = firstDoneOn && s.dateChange
    ? new Date(new Date(firstDoneOn).getTime() + s.dateChange.days * DAY).toISOString().slice(0, 10)
    : firstDoneOn;
  const resolvedAt = s.resolvedAgo !== undefined ? ago(s.resolvedAgo) : null;
  const closedAt = s.closedAgo !== undefined ? ago(s.closedAgo) : null;

  const timeline: TimelineEvent[] = [ev("created", s.reporter, createdAt)];
  for (const sub of s.subscribers ?? []) {
    timeline.push(
      ev("subscribed", sub, ago(s.createdAgo - HOUR / 2), {
        note: "ห้องข้าง ๆ ก็เป็นเหมือนกันค่ะ",
      }),
    );
  }
  const workBy = s.contractor ? "contractor" : "in_house";
  if (assessedAt && s.technician) timeline.push(ev("assessed", s.technician, assessedAt, { data: { expectedDoneOn: firstDoneOn!, workBy } }));
  if (assessedAt && s.technician && s.dateChange) {
    timeline.push(ev("assessment_changed", s.technician, ago(s.dateChange.ago), {
      data: { expectedDoneOn: expectedDoneOn!, workBy, reason: s.dateChange.reason },
    }));
  }
  timeline.push(...(s.extraEvents ?? []));
  if (resolvedAt && s.technician) {
    timeline.push(ev("resolved", s.technician, resolvedAt, { note: s.result?.note ?? null, photos: s.result?.photos ?? [], data: { workBy: s.contractor ? "contractor" : "in_house" } }));
  }
  if (closedAt && s.closedReason === "confirmed") {
    timeline.push(ev("confirmed", s.reporter, closedAt, { data: s.rating ? { rating: s.rating } : {} }));
  }
  if (closedAt && s.closedReason === "auto_closed") timeline.push(ev("auto_closed", null, closedAt));
  if (closedAt && s.closedReason === "admin_closed") {
    timeline.push(ev("admin_closed", mockPeople.paweena, closedAt, { note: "ส่งเรื่องเปลี่ยนเก้าอี้ใหม่ผ่านฝ่ายจัดซื้อแล้ว" }));
  }
  if (closedAt && s.closedReason === "team_handled") {
    timeline.push(ev("team_handled", s.reporter, closedAt, { note: "เช็ดพื้นและวางป้ายระวังลื่นแล้ว", photos: s.teamPhotos ?? [] }));
  }
  timeline.sort((a, b) => b.at.localeCompare(a.at));

  const updatedAt = [createdAt, assessedAt, resolvedAt, closedAt, ...timeline.map((e) => e.at)]
    .filter((d): d is string => !!d)
    .sort()
    .at(-1)!;

  return {
    id: ticketId(s.n),
    ticketNo: s.ticketNo ?? `RP-2569-000${s.n}`,
    status: s.status,
    step: stepOf(s.status, !!assessedAt, s.sendBackCount ?? 0, !!expectedDoneOn),
    closedReason: s.closedReason ?? null,
    priority: s.priority,
    prioritySource: s.prioritySource ?? (s.categoryOther ? "default" : "symptom"),
    category: s.legacy?.category ?? (s.category ? cat(s.category) : null),
    categoryOther: s.categoryOther ?? null,
    symptoms: s.legacy?.symptoms ?? (s.category ? sym(s.category, ...s.symptoms) : []),
    symptomOther: s.symptomOther ?? null,
    building: bld(s.building),
    floor: flr(s.building, s.floor),
    room: s.room ? room(s.building, s.floor, s.room) : null,
    locationDetail: s.location ?? null,
    thumbUrl: s.photos[0]?.thumbUrl ?? null,
    reporter: s.reporter,
    technician: s.technician ?? null,
    viewerRelation: "none",
    awaitingMyConfirmation: false,
    expectedDoneOn,
    workBy: assessedAt ? workBy : null,
    contractor: s.contractor ? { id: s.contractor.id, name: s.contractor.name } : null,
    contractorTypes: s.contractor?.types ?? [],
    assignee: assessedAt && !s.contractor && s.technician ? { id: s.technician.id, name: s.technician.name, roleName: "Admin" } : null,
    autoCloseAt: s.status === "resolved" && s.resolvedAgo !== undefined ? later(3 * DAY - s.resolvedAgo) : null,
    sendBackCount: s.sendBackCount ?? 0,
    rating: s.rating ?? null,
    createdAt,
    assessedAt,
    resolvedAt,
    closedAt,
    updatedAt,
    details: s.details ?? null,
    photos: s.photos,
    asset: null,
    subscriberCount: s.subscribers?.length ?? 0,
    result: s.result
      ? { note: s.result.note, photos: s.result.photos, by: s.technician ?? null, at: resolvedAt, contractorRating: s.contractor?.rating ?? null, contractorRatingComment: null,
        cost: s.contractor ? { type: "ga", budget: 3500, poNo: null } : { type: "none", budget: null, poNo: null } } // CR-062 (staff view)
      : null,
    ratingComment: s.ratingComment ?? null,
    timeline,
    allowedActions: [],
    blockedActions: {},
  };
}

function stepOf(status: TicketStatus, assessed: boolean, sendBacks: number, dated = true): TicketStep {
  if (status === "closed") return "closed";
  if (status === "resolved") return "awaiting_rating";
  if (!assessed) return "awaiting_assessment";
  if (!dated) return "awaiting_date"; // CR-081
  return sendBacks > 0 ? "reworking" : "in_repair";
}

const P = mockPeople;

const seeds: Seed[] = [
  // CR-016: อาคาร 1 (building 4) — pins on the S29 model; 160 is overdue, 161 reworking, 162 critical.
  {
    n: 160, status: "in_progress", priority: "high", category: 2, symptoms: [2], building: 4, floor: 1,
    room: "HR 3", location: "แอร์ตัวริมหน้าต่าง", details: "น้ำแอร์หยดลงโต๊ะทำงาน", reporter: P.kittipat, technician: P.thanakorn,
    createdAgo: 5 * DAY, assessedAgo: 4 * DAY, photos: [mockPhoto(HUE.ac, "แอร์ HR")],
  },
  {
    n: 161, status: "in_progress", priority: "medium", category: 1, symptoms: [1], building: 4, floor: 5,
    room: "Safety and Environment", reporter: P.wanna, technician: P.thanakorn, sendBackCount: 1,
    createdAgo: 3 * DAY, assessedAgo: 2 * DAY + 20 * HOUR, photos: [mockPhoto(HUE.electric, "ไฟห้อง Safety and Environment")],
    extraEvents: [
      ev("resolved", P.thanakorn, ago(2 * DAY)),
      ev("sent_back", P.wanna, ago(DAY + 20 * HOUR), { note: "ยังกะพริบอยู่ 1 ดวงค่ะ", photos: [] }),
    ],
  },
  {
    n: 162, status: "in_progress", priority: "critical", category: 5, symptoms: [6], building: 4, floor: 4,
    room: "อ.1 ห้อง 401", location: "ฝ้าเหนือโต๊ะประชุม", details: "แผ่นฝ้าแตก ห้อยลงมา เสี่ยงหล่นใส่คน",
    reporter: P.kittipat, createdAgo: 3 * HOUR, photos: [mockPhoto(HUE.building, "ฝ้าห้อง 401")],
  },
  {
    n: 163, status: "in_progress", priority: "medium", category: 4, symptoms: [1], building: 4, floor: 6,
    room: "อ.1 ห้อง CPAC 72 ปี", reporter: P.wanna, createdAgo: 2 * DAY, photos: [mockPhoto(HUE.building, "ไมค์ห้อง 72 ปี")],
  },
  {
    n: 164, status: "resolved", priority: "medium", category: 1, symptoms: [1], building: 4, floor: 3,
    room: "พื้นที่ส่วนกลางชั้น 3", location: "ทางเดินหน้าลิฟต์", reporter: P.wanna, technician: P.thanakorn,
    createdAgo: DAY + 6 * HOUR, assessedAgo: DAY, resolvedAgo: 5 * HOUR, photos: [mockPhoto(HUE.electric, "ไฟทางเดินชั้น 3")],
    result: { note: "เปลี่ยนหลอด LED 2 ดวง", photos: [mockPhoto(HUE.result, "หลังเปลี่ยนหลอด")] },
  },
  {
    n: 165, status: "closed", closedReason: "confirmed", priority: "medium", category: 2, symptoms: [1], building: 4, floor: 1,
    room: "Data and Digitization", reporter: P.wanna, technician: P.thanakorn,
    createdAgo: 4 * DAY, assessedAgo: 4 * DAY - 2 * HOUR, resolvedAgo: 3 * DAY, closedAgo: 2 * DAY, rating: 4,
    photos: [mockPhoto(HUE.ac, "แอร์ Data")],
    result: { note: "ล้างแผงคอยล์เย็นและเติมน้ำยา", photos: [mockPhoto(HUE.result, "หลังล้างแอร์")] },
  },
  // Stage 4: someone else's open case the employee can follow (S04), and a recent team record (F05).
  {
    n: 151, status: "in_progress", priority: "medium", category: 2, symptoms: [1], building: 1, floor: 5,
    room: "ห้องประชุม 5A", details: "เปิดแอร์ครึ่งชั่วโมงแล้วยังร้อน", reporter: P.kittipat, subscribers: [P.somsak],
    createdAgo: 3 * HOUR, photos: [mockPhoto(HUE.ac, "แอร์ห้อง 5A")],
  },
  {
    n: 166, status: "closed", closedReason: "team_handled", priority: "high", category: 3, symptoms: [2], building: 1, floor: 3,
    room: "ห้องน้ำหญิง", location: "หน้าอ่างล้างมือ", reporter: P.malee, createdAgo: 2 * HOUR, closedAgo: 2 * HOUR,
    photos: [mockPhoto(HUE.water, "พื้นห้องน้ำเปียก")], teamPhotos: [mockPhoto(HUE.clean, "หลังเช็ดพื้น")],
  },
  {
    n: 150, status: "in_progress", priority: "high", category: 2, symptoms: [1, 2], building: 1, floor: 5,
    room: "ห้องประชุม 5B", location: "ฝั่งหน้าต่าง", details: "น้ำหยดใส่โต๊ะประชุม เริ่มตั้งแต่เช้า แอร์เปิดแล้วลมไม่เย็น",
    reporter: P.wanna, createdAgo: 50 * 60 * 1000,
    photos: [mockPhoto(HUE.ac, "แอร์ห้อง 5B"), mockPhoto(HUE.ac, "น้ำหยดบนโต๊ะ")],
  },
  {
    n: 149, status: "in_progress", priority: "medium", category: 1, symptoms: [1], building: 1, floor: 3,
    room: "พื้นที่ส่วนกลางชั้น 3", location: "ทางเดินหน้าลิฟต์", reporter: P.wanna, technician: P.thanakorn,
    createdAgo: DAY + 3 * HOUR, assessedAgo: DAY, dateChange: { ago: 2 * HOUR, days: 1, reason: "รออะไหล่บัลลาสต์" },
    photos: [mockPhoto(HUE.electric, "ไฟทางเดิน")],
    // CR-059: progress updates while in repair
    extraEvents: [
      ev("progress_updated", P.thanakorn, ago(DAY - 2 * HOUR), { note: "ตรวจแล้ว บัลลาสต์เสีย 2 ตัว ถอดออกแล้ว ปิดไฟจุดนั้นไว้ก่อนเพื่อความปลอดภัย", photos: [mockPhoto(HUE.electric, "บัลลาสต์ที่ถอดออก")] }),
      ev("progress_updated", P.thanakorn, ago(90 * 60 * 1000), { note: "สั่งบัลลาสต์ใหม่แล้ว ร้านแจ้งว่าของถึงพรุ่งนี้เช้า จะเข้าเปลี่ยนให้ทันทีที่ของมา" }),
    ],
  },
  {
    n: 148, status: "resolved", priority: "high", category: 3, symptoms: [2], building: 1, floor: 2,
    room: "ห้องน้ำหญิง", location: "ฝั่งทิศเหนือ", details: "น้ำรั่วจากใต้อ่างล้างมือ พื้นเปียกตลอด",
    reporter: P.wanna, technician: P.weera, createdAgo: DAY + 4 * HOUR, assessedAgo: DAY, resolvedAgo: 2 * HOUR,
    contractor: { id: "5c0a7d10-0000-4000-8000-000000000001", name: "ร้านประปาเจริญ", types: ["ประปา"], rating: 4 },
    photos: [mockPhoto(HUE.water, "ใต้อ่างล้างมือ")],
    result: { note: "เปลี่ยนสายน้ำดีและซีลใต้อ่างใหม่ ทดสอบเปิดน้ำ 15 นาที ไม่มีรั่วซึม", photos: [mockPhoto(HUE.result, "หลังซ่อม")] },
  },
  {
    n: 147, status: "in_progress", priority: "critical", category: 1, symptoms: [4], building: 1, floor: 6,
    room: "สำนักงานชั้น 6", location: "ห้องเซิร์ฟเวอร์", details: "เบรกเกอร์ตัดซ้ำทุกครึ่งชั่วโมง",
    reporter: P.kittipat, subscribers: [P.wanna], createdAgo: 2 * HOUR, photos: [mockPhoto(HUE.electric, "ตู้ไฟชั้น 6")],
  },
  {
    n: 146, status: "resolved", priority: "medium", category: 5, symptoms: [1], building: 1, floor: 4,
    room: "สำนักงานชั้น 4", location: "ฝ่ายจัดซื้อ โซน B", reporter: P.kittipat, subscribers: [P.wanna], technician: P.anucha,
    createdAgo: 2 * DAY, assessedAgo: DAY + 6 * HOUR, resolvedAgo: 5 * HOUR,
    photos: [mockPhoto(HUE.building, "ฝ้าเพดาน")],
    result: { note: "อุดรอยรั่วรอบท่อแอร์บนฝ้า เปลี่ยนแผ่นฝ้า 2 แผ่น", photos: [mockPhoto(HUE.result, "ฝ้าใหม่")] },
  },
  {
    n: 143, status: "in_progress", priority: "medium", prioritySource: "default", category: 0, categoryOther: "ลิฟต์", symptoms: [],
    symptomOther: "ลิฟต์ตัวซ้ายค้างระหว่างชั้น 2 กับ 3", building: 1, floor: 2, location: "โถงลิฟต์",
    reporter: P.wanna, createdAgo: 4 * HOUR, photos: [mockPhoto(HUE.building, "ลิฟต์ตัวซ้าย")],
  },
  {
    n: 145, status: "in_progress", priority: "medium", category: 1, symptoms: [1], building: 2, floor: 1,
    room: "สำนักงานชั้น 1", location: "ห้องเก็บเอกสาร", reporter: P.wanna, technician: P.suriya,
    createdAgo: DAY + 2 * HOUR, assessedAgo: 20 * HOUR, photos: [mockPhoto(HUE.electric, "หลอดไฟห้องเอกสาร")],
  },
  {
    n: 144, status: "closed", closedReason: "confirmed", priority: "medium", category: 3, symptoms: [3], building: 1, floor: 7,
    location: "แพนทรี", reporter: P.wanna, technician: P.weera,
    createdAgo: 4 * DAY, assessedAgo: 4 * DAY - 2 * HOUR, resolvedAgo: 3 * DAY, closedAgo: 2 * DAY, rating: 5,
    ratingComment: "ช่างมาเร็ว เก็บงานเรียบร้อยค่ะ",
    photos: [mockPhoto(HUE.water, "อ่างแพนทรี")],
    result: { note: "ล้างท่อน้ำทิ้ง เอาเศษอาหารที่อุดตันออก", photos: [mockPhoto(HUE.result, "ท่อหลังล้าง")] },
  },
  {
    n: 142, status: "closed", closedReason: "auto_closed", priority: "low", prioritySource: "reporter", category: 2, symptoms: [3], building: 1, floor: 5,
    location: "ฝ่ายบัญชี", reporter: P.wanna, technician: P.thanakorn,
    createdAgo: 9 * DAY, assessedAgo: 8 * DAY, resolvedAgo: 8 * DAY - 3 * HOUR, closedAgo: 5 * DAY,
    photos: [mockPhoto(HUE.ac, "แอร์ฝ่ายบัญชี")],
    result: { note: "ขันน็อตยึดพัดลมคอยล์ร้อนที่หลวม เสียงหายแล้ว", photos: [mockPhoto(HUE.result, "คอยล์ร้อน")] },
  },
  {
    n: 141, status: "in_progress", priority: "medium", category: 1, symptoms: [2], building: 1, floor: 4,
    room: "ห้องประชุม 4A", reporter: P.kittipat, createdAgo: 6 * HOUR,
    photos: [mockPhoto(HUE.electric, "ปลั๊กพ่วง")],
  },
  {
    n: 140, status: "closed", closedReason: "admin_closed", priority: "low", category: 0, legacy: legacy.furniture, symptoms: [], building: 1, floor: 5,
    location: "ห้องประชุม 5A", reporter: P.wanna, createdAgo: 12 * DAY, closedAgo: 10 * DAY,
    photos: [mockPhoto(HUE.building, "เก้าอี้ขาหัก")],
  },
  {
    n: 138, status: "closed", closedReason: "confirmed", priority: "high", prioritySource: "reporter", category: 2, symptoms: [1], building: 1, floor: 3,
    location: "ห้องประชุมใหญ่", reporter: P.wanna, technician: P.thanakorn, sendBackCount: 1,
    createdAgo: 22 * DAY, assessedAgo: 22 * DAY - 2 * HOUR, resolvedAgo: 20 * DAY, closedAgo: 20 * DAY - 4 * HOUR, rating: 4,
    photos: [mockPhoto(HUE.ac, "แอร์ห้องประชุมใหญ่")],
    result: { note: "เติมน้ำยาแอร์ และเปลี่ยนคาปาซิเตอร์คอมเพรสเซอร์", photos: [mockPhoto(HUE.result, "เติมน้ำยา")] },
    extraEvents: [
      ev("resolved", P.thanakorn, ago(21 * DAY)),
      ev("sent_back", P.wanna, ago(21 * DAY - 3 * HOUR), {
        note: "เปิดเกิน 1 ชั่วโมงแล้วยังไม่เย็น",
        photos: [mockPhoto(HUE.ac, "อุณหภูมิ 28°")],
      }),
    ],
  },
  {
    n: 135, status: "closed", closedReason: "team_handled", priority: "medium", prioritySource: "reporter", category: 0, legacy: legacy.cleaning, symptoms: [], building: 1, floor: 1,
    location: "ล็อบบี้ หน้าลิฟต์", reporter: P.malee, createdAgo: 25 * DAY, closedAgo: 25 * DAY,
    photos: [mockPhoto(HUE.clean, "พื้นล็อบบี้")],
  },
  {
    n: 981, ticketNo: "RP-2568-000981", status: "closed", closedReason: "confirmed", priority: "medium", category: 3,
    symptoms: [5], building: 2, floor: 2, location: "ห้องน้ำชาย", reporter: P.wanna, technician: P.weera,
    createdAgo: 400 * DAY, assessedAgo: 400 * DAY - HOUR, resolvedAgo: 399 * DAY, closedAgo: 398 * DAY, rating: 5,
    photos: [mockPhoto(HUE.water, "ชักโครก")],
    result: { note: "เปลี่ยนชุดลูกลอยชักโครก", photos: [mockPhoto(HUE.result, "ชุดลูกลอยใหม่")] },
  },
];

/** In-memory store: tickets created in mock mode are added here for the session. */
const store = {
  tickets: seeds.map(build),
  subscribers: new Map<string, string[]>(seeds.map((s) => [ticketId(s.n), (s.subscribers ?? []).map((p) => p.id)])),
  photos: new Map<string, Photo>(),
  nextNo: 170,
};

// ---- visibility + decoration (mirrors the backend rules, BR-F06-1/2/3; permissions, repair CR-007 A) ----

type Viewer = { id: string; role: Role; permissions: string[] };

const seesAll = (v: Viewer) => can(v, PERM.ticketViewAll);
const isSubscriber = (t: TicketSummary, v: Viewer) => (store.subscribers.get(t.id) ?? []).includes(v.id);

function relation(t: TicketSummary, v: Viewer): TicketSummary["viewerRelation"] {
  if (t.reporter.id === v.id) return "reporter";
  if (isSubscriber(t, v)) return "subscriber";
  if (can(v, PERM.ticketWork)) return "technician";
  return "none";
}

function canView(t: TicketSummary, v: Viewer) {
  return seesAll(v) || relation(t, v) !== "none";
}

/** CR-065 / CR-083 mock `Admin ผู้ดูแล`: ระบบปรับอากาศ = the viewer (as the CR-075 filter mock), อาคารและเฟอร์นิเจอร์ =
 * another Admin (so S07 shows the NOT_ADMIN_OWNER band), the rest nobody set (every Admin). */
function mockOwnerAdmin(t: TicketSummary, v: Viewer): OwnerAdmin {
  const me = mockMeByRole[v.role];
  if (t.category?.name === "ระบบปรับอากาศ") return { kind: "category", admins: [{ id: v.id, name: me?.name ?? "คุณ", department: me?.department ?? null }] };
  if (t.category?.name === "อาคารและเฟอร์นิเจอร์") return { kind: "category", admins: [mockTransferTargets[0]].map(({ id, name, department }) => ({ id, name, department })) };
  return { kind: "all", admins: [] };
}

function decorate<T extends TicketSummary>(t: T, v: Viewer): T {
  return {
    ...t,
    viewerRelation: relation(t, v),
    awaitingMyConfirmation: t.status === "resolved" && t.reporter.id === v.id,
    contractor: seesAll(v) ? t.contractor : null,
    ownerAdmin: seesAll(v) || can(v, PERM.ticketWork) ? mockOwnerAdmin(t, v) : null,
  };
}

const DETAIL_ONLY = new Set<string>([
  "details",
  "photos",
  "asset",
  "subscriberCount",
  "result",
  "ratingComment",
  "timeline",
  "allowedActions",
  "blockedActions",
]);

function toSummary(d: TicketDetail): TicketSummary {
  return Object.fromEntries(Object.entries(d).filter(([k]) => !DETAIL_ONLY.has(k))) as TicketSummary;
}

// ---- queries used by api.ts ----

export function mockTicketDetail(id: string, v: Viewer): TicketDetail {
  const t = store.tickets.find((x) => x.id === id);
  if (!t) throw mockErrors.notFound();
  if (!canView(t, v)) throw mockErrors.forbidden();
  return withActions(decorate({ ...t, asset: t.asset ?? assetLine(t.id) }, v), v);
}

/** S07 asset line for the sample tickets linked in `ticketAsset` (160 = AC-1-003). */
function assetLine(id: string): TicketDetail["asset"] {
  const a = assetStore.items.find((x) => x.id === ticketAsset.get(id));
  return a ? { code: a.code, name: a.name } : null;
}

/** Same rule as the backend `allowedActions` (rules.go), so S07 shows the right buttons in mock mode. */
function withActions(t: TicketDetail, v: Viewer): TicketDetail {
  const allowedActions: TicketDetail["allowedActions"] = [];
  const blockedActions: TicketDetail["blockedActions"] = {};
  // CR-083: only the job's Admin ผู้ดูแล (or Superadmin; anyone while nobody is set) does the technician steps.
  const owner = t.ownerAdmin;
  const looksAfter = v.role === "super_admin" || !owner || owner.kind === "all" || owner.admins.some((a) => a.id === v.id);
  if (t.status === "in_progress" && can(v, PERM.ticketWork) && !looksAfter) blockedActions.assess = "NOT_ADMIN_OWNER";
  else if (t.status === "in_progress" && can(v, PERM.ticketWork)) {
    allowedActions.push("assess");
    // CR-064: change_repairer once assessed; a CPO job records no result until the repairer is named.
    if (!t.workBy) blockedActions.resolve = "ASSESSMENT_REQUIRED";
    else if (!t.expectedDoneOn) blockedActions.resolve = "DATE_REQUIRED"; // CR-072: started without a date
    else { allowedActions.push("change_repairer"); if (t.workBy === "cpo") blockedActions.resolve = "REPAIRER_REQUIRED"; else allowedActions.push("resolve"); }
  }
  if (t.status === "in_progress" && t.expectedDoneOn && can(v, PERM.ticketUpdateProgress)) allowedActions.push("update_progress"); // CR-059
  if (t.status === "resolved" && t.reporter.id === v.id) allowedActions.push("confirm", "send_back");
  if (can(v, PERM.ticketCloseAny) && t.status !== "closed") allowedActions.push("close");
  if (t.status === "team_working" && ownsTeamJob(t, v)) allowedActions.push("team_close");
  if (canHandOver(t, v)) allowedActions.push("handover");
  return { ...t, allowedActions, blockedActions };
}

const isLead = (v: Viewer) => can(v, PERM.ticketTeamHandle);
const handsOverAny = (v: Viewer) => can(v, PERM.ticketHandoverAny);

/** BR-F05-2 / CR-079: the lead who recorded the team job, or `handover_any` (admin). */
const ownsTeamJob = (t: TicketSummary, v: Viewer) => handsOverAny(v) || (isLead(v) && t.reporter.id === v.id);

/** BR-F05-1/2 (CR-079: also while the team job is open). */
function canHandOver(t: TicketSummary, v: Viewer) {
  return (t.status === "team_working" || (t.status === "closed" && t.closedReason === "team_handled")) && ownsTeamJob(t, v);
}

function actorOf(v: Viewer): PersonRef {
  return Object.values(mockPeople).find((p) => p.id === v.id) ?? person(v.role);
}

/** #21 (Stage 3): same rules as `Service.Close` — `close_any` only, reason 1–500, closed → 409. */
export function mockCloseTicket(id: string, reason: string, v: Viewer): TicketDetail {
  const t = store.tickets.find((x) => x.id === id);
  if (!t) throw mockErrors.notFound();
  if (!can(v, PERM.ticketCloseAny)) throw mockErrors.forbidden();
  const text = reason.trim();
  if (!text || text.length > 500) {
    throw new ApiError(400, "VALIDATION_FAILED", "mock: reason", { reason: text ? "TOO_LONG" : "REQUIRED" });
  }
  if (t.status === "closed") throw new ApiError(409, "TICKET_CLOSED", "mock: ticket is closed");
  const now = new Date().toISOString();
  const actor = Object.values(mockPeople).find((p) => p.id === v.id) ?? mockPeople.paweena;
  Object.assign(t, { status: "closed", step: "closed", closedReason: "admin_closed", closedAt: now, autoCloseAt: null, updatedAt: now });
  t.timeline = [ev("admin_closed", actor, now, { note: text }), ...t.timeline];
  return mockTicketDetail(id, v);
}

function matches(t: TicketSummary, q: TicketCountsQuery, v: Viewer): boolean {
  if (q.scope === "all") {
    if (!seesAll(v)) throw mockErrors.forbidden();
  } else {
    const rel = q.relation ?? "all";
    const reported = t.reporter.id === v.id;
    const following = isSubscriber(t, v);
    if (rel === "reported" ? !reported : rel === "following" ? !following : !(reported || following)) return false;
  }
  if (q.closedReason && t.closedReason !== q.closedReason) return false;
  if (q.team && t.status !== "team_working" && t.closedReason !== "team_handled") return false;
  if (q.q) {
    const needle = q.q.toLowerCase();
    const texts = [t.ticketNo, t.locationDetail ?? "", t.room?.name ?? ""];
    if (!texts.some((x) => x.toLowerCase().includes(needle))) return false;
  }
  if (q.createdFrom && t.createdAt < new Date(q.createdFrom).toISOString()) return false;
  if (q.createdTo && t.createdAt > new Date(q.createdTo).toISOString()) return false;
  if (q.categoryId && t.category?.id !== q.categoryId) return false;
  if (q.buildingId && !q.buildingId.split(",").includes(t.building.id)) return false; // CR-048: comma list
  if (q.floorId && t.floor.id !== q.floorId) return false;
  if (q.priority && t.priority !== q.priority) return false;
  // CR-075: the mock viewer looks after ระบบปรับอากาศ.
  if (q.adminOwner === "me" && t.category?.name !== "ระบบปรับอากาศ") return false;
  return true;
}

export function mockListTickets(q: TicketListQuery, v: Viewer): TicketPage {
  const page = Math.max(1, q.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, q.pageSize ?? 20));
  const status = q.status ?? [];
  const sort = q.sort ?? (status.length === 1 && status[0] === "closed" ? "closedAt:desc" : "updatedAt:desc");

  const key = (t: TicketSummary) =>
    sort === "closedAt:desc" ? (t.closedAt ?? "") : sort.startsWith("createdAt") ? t.createdAt : t.updatedAt;
  const all = store.tickets
    .map(toSummary)
    .filter((t) => matches(t, q, v) && (status.length === 0 || status.includes(t.status)) && (!q.step?.length || q.step.includes(t.step)))
    .map((t) => decorate(t, v))
    .sort((a, b) => {
      if (a.awaitingMyConfirmation !== b.awaitingMyConfirmation) return a.awaitingMyConfirmation ? -1 : 1;
      return sort === "createdAt:asc" ? key(a).localeCompare(key(b)) : key(b).localeCompare(key(a));
    });

  return { items: all.slice((page - 1) * pageSize, page * pageSize), meta: { page, pageSize, total: all.length } };
}

/** #35: #6 mine, then cut down to the S06 row (default 10 per page). */
/** #36 (CR-034): everyone whose role has `repair.ticket.work`, by name. */
/** CR-095: the seeded calendar (migration 20261223000001), enough for the expected-date warning in mock mode. */
export const mockHolidays: Holiday[] = [
  { day: "2026-12-31", name: "วันสิ้นปี" }, { day: "2027-01-01", name: "วันขึ้นปีใหม่" }, { day: "2027-02-22", name: "ชดเชยวันมาฆบูชา" },
  { day: "2027-04-06", name: "วันจักรี" }, { day: "2027-04-13", name: "วันสงกรานต์" }, { day: "2027-04-14", name: "วันสงกรานต์" }, { day: "2027-04-15", name: "วันสงกรานต์" },
];

export const mockTechnicians: StaffRef[] = [
  { ...pick(mockPeople.thanakorn), roleName: "ช่างเทคนิค" },
  { ...pick(mockPeople.weera), roleName: "ช่างเทคนิค" },
  { ...pick(mockPeople.suriya), roleName: "ช่างเทคนิค" },
  { ...pick(mockPeople.anucha), roleName: "ช่างเทคนิค" },
].sort((a, b) => a.name.localeCompare(b.name, "th"));

/** #39 (CR-065): Admins a ticket can be moved to. */
export const mockTransferTargets: TransferTarget[] = [
  { id: "b736a006-0000-4000-8000-000000000122", name: "ชไมพร รัตนพันธ์", department: "ศูนย์จัดการงานอาคาร", categories: [{ id: "6f1c2a90-4d1e-4b7a-9c55-0e2b7f3a1d01", name: "ระบบปรับอากาศ" }] },
  { id: "b736a006-0000-4000-8000-000000000130", name: "ประวิทย์ ใจดี", department: "ศูนย์จัดการงานอาคาร", categories: [] },
];

function pick(p: PersonRef) {
  return { id: p.id, name: p.name };
}

export function mockListMyTickets(q: MyTicketsQuery, v: Viewer): MyTicketPage {
  if (!can(v, PERM.ticketReport)) throw mockErrors.forbidden(); // CR-034
  const { items, meta } = mockListTickets({ ...q, scope: "mine", pageSize: q.pageSize ?? 10 }, v);
  return {
    meta,
    items: items.map((t) => ({
      id: t.id, ticketNo: t.ticketNo, status: t.status, step: t.step, closedReason: t.closedReason, priority: t.priority,
      category: t.category, categoryOther: t.categoryOther,
      title: [...t.symptoms.map((s) => s.name), ...(t.symptomOther ? [t.symptomOther] : [])].join(" · "),
      building: t.building, floor: t.floor, room: t.room, locationDetail: t.locationDetail,
      viewerRelation: t.viewerRelation === "reporter" ? "reporter" : "subscriber",
      awaitingMyConfirmation: t.awaitingMyConfirmation, expectedDoneOn: t.expectedDoneOn, assignee: t.assignee, autoCloseAt: t.autoCloseAt,
      rating: t.rating, resolvedAt: t.resolvedAt, updatedAt: t.updatedAt,
    })),
  };
}

export function mockTicketCounts(q: TicketCountsQuery, v: Viewer): TicketCounts {
  const list = store.tickets.map(toSummary).filter((t) => matches(t, q, v));
  const count = (s: TicketStatus) => list.filter((t) => t.status === s).length;
  return {
    inProgress: count("in_progress"),
    resolved: count("resolved"),
    closed: count("closed"),
    teamWorking: count("team_working"),
    awaitingAssessment: list.filter((t) => t.step === "awaiting_assessment").length,
    awaitingDate: list.filter((t) => t.step === "awaiting_date").length,
    inRepair: list.filter((t) => t.step === "in_repair" || t.step === "reworking").length,
    awaitingMyConfirmation: list.filter((t) => t.status === "resolved" && t.reporter.id === v.id).length,
  };
}

export function mockRememberPhoto(p: Photo) {
  store.photos.set(p.id, p);
}

/** #28 (CR-014): the viewer's last 3 distinct rooms, newest first; tickets without a room are skipped. */
export function mockRecentPlaces(v: Viewer): RecentPlace[] {
  const seen = new Set<string>();
  const out: RecentPlace[] = [];
  for (const t of [...store.tickets].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    if (t.reporter.id !== v.id || !t.room) continue;
    const key = `${t.building.id}|${t.floor.id}|${t.room.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ building: t.building, floor: t.floor, room: t.room, locationDetail: t.locationDetail, lastReportedAt: t.createdAt });
    if (out.length === 3) break;
  }
  return out;
}

// ---- Stage 4: duplicates (F03), follow, team handled (F04), hand over (F05) ----

/** BR-F03-1 (CR-009 / CR-014): same category + floor + room; an old ticket without a room matches on its spot text. */
function sameProblem(t: TicketSummary, q: DuplicatesQuery, roomName: string): boolean {
  if (t.status === "closed" || t.category?.id !== q.categoryId || t.floor.id !== q.floorId) return false;
  if (t.room) return t.room.id === q.roomId;
  return !!t.locationDetail && t.locationDetail.trim().toLowerCase() === roomName.trim().toLowerCase();
}

/** Same normalisation as the backend `normalizeSpot` (CR-020). */
const normalizeSpot = (s: string | null | undefined) => (s ?? "").trim().split(/\s+/).filter(Boolean).join(" ").toLowerCase();

/** CR-020: no extra spot, or the same one → duplicate; another spot → only similar. Old tickets have no own spot. */
function blocksReport(t: TicketSummary, spot: string): boolean {
  if (!spot) return true;
  return !!t.room && normalizeSpot(t.locationDetail) === spot;
}

/** #22: open matches, blocking first, then newest (max 10), decorated for the viewer. `empty` → none. */
export function mockDuplicates(q: DuplicatesQuery, v: Viewer): DuplicateTicket[] {
  if (mockScenario() === "empty") return [];
  const roomName = mockBuildings.flatMap((b) => b.floors).find((f) => f.id === q.floorId)?.rooms.find((r) => r.id === q.roomId)?.name ?? "";
  const spot = normalizeSpot(q.locationDetail);
  return store.tickets
    .filter((t) => sameProblem(t, q, roomName))
    .map((t) => ({ ...decorate(toSummary(t), v), subscriberCount: store.subscribers.get(t.id)?.length ?? 0, blocksReport: blocksReport(t, spot) }))
    .sort((a, b) => Number(b.blocksReport) - Number(a.blocksReport) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 10);
}

/** #23: same rules as `Service.Follow`. */
export function mockFollowTicket(id: string, req: FollowRequest, v: Viewer): TicketDetail {
  const t = store.tickets.find((x) => x.id === id);
  if (!t) throw mockErrors.notFound();
  const note = req.note?.trim() ?? "";
  const ids = [...new Set(req.photoIds)];
  if (note.length > 500 || ids.length > 5) {
    throw new ApiError(400, "VALIDATION_FAILED", "mock: follow", {
      ...(note.length > 500 ? { note: "TOO_LONG" } : {}),
      ...(ids.length > 5 ? { photoIds: "MAX_ITEMS" } : {}),
    });
  }
  if (mockScenario() === "follow_closed" || t.status === "closed") throw new ApiError(409, "TICKET_CLOSED", "mock: ticket is closed");
  const subs = store.subscribers.get(t.id) ?? [];
  if (t.reporter.id === v.id || subs.includes(v.id)) throw new ApiError(409, "ALREADY_FOLLOWING", "mock: already following");
  const photos = ids.map((pid) => store.photos.get(pid));
  if (photos.some((ph) => !ph)) throw new ApiError(422, "PHOTO_NOT_FOUND", "mock: photo not uploaded in this session");
  const now = new Date().toISOString();
  store.subscribers.set(t.id, [...subs, v.id]);
  t.subscriberCount = subs.length + 1;
  t.updatedAt = now;
  t.timeline = [ev("subscribed", actorOf(v), now, { note: note || null, photos: photos as Photo[] }), ...t.timeline];
  return mockTicketDetail(id, v);
}

/** #24: same rules as `Service.HandOver`. */
export function mockHandoverTicket(id: string, reason: string, v: Viewer): TicketDetail {
  if (!handsOverAny(v) && !isLead(v)) throw mockErrors.forbidden();
  const text = reason.trim();
  if (!text || text.length > 500) {
    throw new ApiError(400, "VALIDATION_FAILED", "mock: reason", { reason: text ? "TOO_LONG" : "REQUIRED" });
  }
  const t = store.tickets.find((x) => x.id === id);
  if (!t) throw mockErrors.notFound();
  if (!handsOverAny(v) && t.reporter.id !== v.id) throw mockErrors.forbidden();
  if (t.status !== "team_working" && (t.status !== "closed" || t.closedReason !== "team_handled")) throw new ApiError(422, "NOT_TEAM_HANDLED", "mock: not team handled");
  const now = new Date().toISOString();
  Object.assign(t, { status: "in_progress", step: "awaiting_assessment", closedReason: null, closedAt: null, updatedAt: now });
  t.timeline = [ev("handed_over", actorOf(v), now, { note: text }), ...t.timeline];
  return mockTicketDetail(id, v);
}

/** #44 (CR-079): same rules as the server — the lead who opened it or admin, note 1–500 + 1–5 after photos. */
export function mockTeamCloseTicket(id: string, req: TeamCloseRequest, v: Viewer): TicketDetail {
  if (!handsOverAny(v) && !isLead(v)) throw mockErrors.forbidden();
  const t = store.tickets.find((x) => x.id === id);
  if (!t) throw mockErrors.notFound();
  if (!ownsTeamJob(t, v)) throw mockErrors.forbidden();
  if (t.status !== "team_working") throw new ApiError(409, t.status === "closed" ? "TICKET_CLOSED" : "NOT_TEAM_WORKING", "mock: not an open team job");
  const note = req.note.trim(), fields: Record<string, string> = {};
  if (!note) fields.note = "REQUIRED"; else if (note.length > 500) fields.note = "TOO_LONG";
  if (req.photoIds.length === 0) fields.photoIds = "MIN_ITEMS"; else if (req.photoIds.length > 5) fields.photoIds = "MAX_ITEMS";
  if (Object.keys(fields).length) throw new ApiError(400, "VALIDATION_FAILED", "mock: team close", fields);
  const photos = req.photoIds.map((pid) => store.photos.get(pid));
  if (photos.some((p) => !p)) throw new ApiError(422, "PHOTO_NOT_FOUND", "mock: photo not uploaded in this session");
  const now = new Date().toISOString();
  Object.assign(t, { status: "closed", step: "closed", closedReason: "team_handled", closedAt: now, updatedAt: now });
  t.timeline = [ev("team_handled", actorOf(v), now, { note, photos: photos as Photo[] }), ...t.timeline];
  return mockTicketDetail(id, v);
}

/**
 * Adds a ticket the way the backend would: `in_progress` awaiting assessment (or `closed` /
 * `team_handled` for a lead's team record), next number, `created` (+ `team_handled`) event.
 * Refused like #5 when an open ticket matches (CR-009).
 */
export function mockCreateTicket(req: CreateTicketRequest, reporter: PersonRef, v: Viewer): TicketDetail {
  const teamReq = req.teamHandled ?? null;
  if (teamReq && !isLead(v)) throw new ApiError(403, "TEAM_HANDLED_NOT_ALLOWED", "mock: team handled is for leads");
  // CR-079: `mode: "open"` → team_working (no note / after photos yet).
  const opening = teamReq?.mode === "open";
  const team = teamReq && teamReq.mode !== "open" ? teamReq : null;
  if (team) {
    const note = team.note.trim();
    const fields: Record<string, string> = {};
    if (!note) fields["teamHandled.note"] = "REQUIRED";
    else if (note.length > 500) fields["teamHandled.note"] = "TOO_LONG";
    if (team.photoIds.length === 0) fields["teamHandled.photoIds"] = "MIN_ITEMS";
    else if (team.photoIds.length > 5) fields["teamHandled.photoIds"] = "MAX_ITEMS";
    else if (team.photoIds.some((id) => req.photoIds.includes(id))) fields["teamHandled.photoIds"] = "INVALID";
    if (Object.keys(fields).length) throw new ApiError(400, "VALIDATION_FAILED", "mock: team handled", fields);
  }
  const category = mockCategories.find((c) => c.id === req.categoryId);
  const building = mockBuildings.find((b) => b.id === req.buildingId);
  const floor = building?.floors.find((f) => f.id === req.floorId);
  const picked = floor?.rooms.find((r) => r.id === req.roomId);
  const symptoms = (category?.symptoms ?? []).filter((s) => req.symptomIds.includes(s.id)).map(({ id, name }) => ({ id, name }));
  if (!category || !building || !floor || !picked || symptoms.length !== req.symptomIds.length) throw mockErrors.masterChanged();
  // BR-F02-8 (CR-025): after the master data checks, before the duplicate check — same order as the server.
  if (!categoryUsedIn(category, building)) throw mockErrors.categoryNotForBuilding();
  if (req.categoryOther?.trim() && !category.isOther) {
    throw new ApiError(400, "VALIDATION_FAILED", "mock: categoryOther not allowed", { categoryOther: "NOT_ALLOWED" });
  }
  const dups = mockDuplicates({ categoryId: category.id, floorId: floor.id, roomId: picked.id, locationDetail: req.locationDetail }, v)
    .filter((d) => d.blocksReport);
  const own = dups.find((d) => d.reporter.id === v.id && d.status === "resolved");
  if (own) throw new ApiError(409, "OWN_TICKET_AWAITING_RATING", "mock: own ticket awaits rating", {}, { ticketId: own.id });
  if (dups.length) throw new ApiError(409, "DUPLICATE_FOUND", "mock: open tickets match", {}, { tickets: dups });
  const { priority, source } = ticketPriority(category, req.symptomIds);
  const photos = req.photoIds.map((id) => store.photos.get(id));
  const teamPhotos = (team?.photoIds ?? []).map((id) => store.photos.get(id));
  if ([...photos, ...teamPhotos].some((p) => !p)) throw new ApiError(422, "PHOTO_NOT_FOUND", "mock: photo not uploaded in this session");

  const now = new Date().toISOString();
  const n = store.nextNo++;
  const created = ev("created", reporter, now);
  const timeline = team
    ? [ev("team_handled", reporter, new Date(Date.now() + 1).toISOString(), { note: team.note.trim(), photos: teamPhotos as Photo[] }), created]
    : [created];
  const detail: TicketDetail = {
    id: crypto.randomUUID(),
    ticketNo: `RP-2569-${n.toString().padStart(6, "0")}`,
    status: team ? "closed" : opening ? "team_working" : "in_progress",
    step: team ? "closed" : opening ? "team_working" : "awaiting_assessment",
    closedReason: team ? "team_handled" : null,
    priority,
    prioritySource: source,
    category: { id: category.id, name: category.name, icon: category.icon },
    categoryOther: req.categoryOther?.trim() || null,
    symptoms,
    symptomOther: req.symptomOther?.trim() || null,
    building: { id: building.id, name: building.name },
    floor: { id: floor.id, name: floor.name },
    room: { id: picked.id, name: picked.name },
    locationDetail: req.locationDetail?.trim() || null,
    thumbUrl: photos[0]!.thumbUrl,
    reporter,
    technician: null,
    viewerRelation: "reporter",
    awaitingMyConfirmation: false,
    expectedDoneOn: null,
    workBy: null,
    contractor: null,
    contractorTypes: [],
    assignee: null,
    autoCloseAt: null,
    sendBackCount: 0,
    rating: null,
    createdAt: now,
    assessedAt: null,
    resolvedAt: null,
    closedAt: team ? now : null,
    updatedAt: now,
    details: req.details?.trim() || null,
    photos: photos as Photo[],
    asset: null,
    subscriberCount: 0,
    result: null,
    ratingComment: null,
    timeline,
    allowedActions: [],
    blockedActions: {},
  };
  detail.asset = linkAsset(detail.id, req.assetCode);
  store.tickets.unshift(detail);
  store.subscribers.set(detail.id, []);
  return withActions(decorate(detail, v), v);
}

// ---- Stage 3D (CR-016): #27 overview, #29 asset types, #30 floor plan, #31–#34 assets ----
// Same rules as the backend (service_dashboard.go): `overview.view` reads, `settings.assets.manage` writes; unique code
// ignoring case (inactive included); a placed asset must lie in its room (smallest room wins).

export const mockAssetTypes: AssetType[] = [
  { id: "c016a700-0000-4000-8000-000000000001", key: "aircon", name: "เครื่องปรับอากาศ", codePrefix: "AC", icon: "air-vent", mount: "wall" },
  { id: "c016a700-0000-4000-8000-000000000002", key: "microphone", name: "ไมโครโฟน", codePrefix: "MIC", icon: "mic", mount: "floor" },
  { id: "c016a700-0000-4000-8000-000000000003", key: "speaker", name: "ลำโพง", codePrefix: "SPK", icon: "speaker", mount: "ceiling" },
  { id: "c016a700-0000-4000-8000-000000000004", key: "tv", name: "จอทีวี", codePrefix: "TV", icon: "tv", mount: "wall" },
];

type MockAsset = { id: string; code: string; name: string; typeId: string; roomId: string; x: number | null; z: number | null; rotationDeg: number; isActive: boolean };

const assetId = (n: number) => `a55e0000-0000-4000-8000-${n.toString().padStart(12, "0")}`;
const [AC, MIC, SPK, TV] = mockAssetTypes.map((t) => t.id);

const assetStore: { items: MockAsset[]; seq: number } = {
  items: [
    { id: assetId(1), code: "AC-1-001", name: "แอร์ Data and Digitization", typeId: AC, roomId: b1RoomId(1, 1), x: 6, z: 0.6, rotationDeg: 180, isActive: true },
    { id: assetId(2), code: "AC-1-002", name: "แอร์ Marketing", typeId: AC, roomId: b1RoomId(1, 3), x: 6, z: 14.4, rotationDeg: 0, isActive: true },
    { id: assetId(3), code: "AC-1-003", name: "แอร์ห้อง HR ตัวริมหน้าต่าง", typeId: AC, roomId: b1RoomId(1, 6), x: 28, z: 14.4, rotationDeg: 0, isActive: true },
    { id: assetId(4), code: "TV-1-001", name: "จอทีวีจุดประชาสัมพันธ์", typeId: TV, roomId: b1RoomId(1, 99), x: 18, z: 11.6, rotationDeg: 0, isActive: true },
    { id: assetId(5), code: "SPK-1-001", name: "ลำโพงพื้นที่ส่วนกลาง", typeId: SPK, roomId: b1RoomId(1, 99), x: 21, z: 7.5, rotationDeg: 0, isActive: true },
    { id: assetId(6), code: "TV-4-001", name: "จอทีวีห้อง 401", typeId: TV, roomId: b1RoomId(4, 1), x: 0.4, z: 7.5, rotationDeg: 90, isActive: true },
    { id: assetId(7), code: "MIC-4-001", name: "ไมค์ห้อง 401 ตัวที่ 1", typeId: MIC, roomId: b1RoomId(4, 1), x: 4, z: 6, rotationDeg: 0, isActive: true },
    { id: assetId(8), code: "MIC-6-001", name: "ไมค์ห้อง CPAC 72 ปี", typeId: MIC, roomId: b1RoomId(6, 7), x: 18, z: 12, rotationDeg: 0, isActive: true },
    // Stage 5 QR (F13-B): the printed test label of 04-api-contract.md #25, and one in the warehouse (CR-025).
    { id: assetId(10), code: "AC-05-012", name: "เครื่องปรับอากาศ ห้องประชุม 5B", typeId: AC, roomId: roomId(1, 5, 2), x: null, z: null, rotationDeg: 0, isActive: true },
    { id: assetId(11), code: "AC-W1-001", name: "แอร์ห้องควบคุมโกดัง", typeId: AC, roomId: "c025e000-0000-4000-8000-000000000001", x: null, z: null, rotationDeg: 0, isActive: true },
    // Deactivated: off the plan, but its code stays taken (BR-F31-4).
    { id: assetId(9), code: "AC-1-004", name: "แอร์ HR เครื่องเก่า", typeId: AC, roomId: b1RoomId(1, 4), x: 26, z: 0.6, rotationDeg: 180, isActive: false },
  ],
  seq: 12,
};

/** Open tickets reported from an asset (`tickets.asset_id`, Stage 5 QR); 160 = the leaking HR air conditioner. */
const ticketAsset = new Map<string, string>([[ticketId(160), assetId(3)]]);

const readsDashboard = (v: Viewer) => can(v, PERM.overviewView);
const managesAssets = (v: Viewer) => can(v, PERM.settingsAssets);
const isOpen = (t: TicketSummary) => t.status !== "closed";

function highest(list: TicketSummary[]): Priority | null {
  for (const p of ["critical", "high", "medium", "low"] as Priority[]) if (list.some((t) => t.priority === p)) return p;
  return null;
}

/** "YYYY-MM-DD" and the midnight of today in Asia/Bangkok (UTC+7, no DST). */
function bangkokToday(): { date: string; start: number } {
  const date = new Date(Date.now() + 7 * HOUR).toISOString().slice(0, 10);
  return { date, start: new Date(`${date}T00:00:00+07:00`).getTime() };
}

const isOverdue = (t: TicketSummary, today: string) => t.status === "in_progress" && !!t.expectedDoneOn && t.expectedDoneOn < today;

/** #27. `empty` → no tickets; `forbidden` → 403 for everyone. */
export function mockOverview(v: Viewer): Overview {
  if (mockScenario() === "forbidden" || !readsDashboard(v)) throw mockErrors.forbidden();
  const all = mockScenario() === "empty" ? [] : store.tickets.map(toSummary);
  const { date: today, start } = bangkokToday();
  const weekStart = start - 6 * DAY;
  const closed7 = all.filter((t) => t.status === "closed" && t.closedAt && Date.parse(t.closedAt) >= weekStart);
  const rated7 = closed7.filter((t) => t.rating !== null);
  const step = (s: TicketStep) => all.filter((t) => t.step === s);
  const earliest = (list: TicketSummary[], key: "createdAt" | "autoCloseAt") =>
    list.map((t) => t[key]).filter((d): d is string => !!d).sort()[0] ?? null;

  const counts: OverviewCounts = {
    open: all.filter(isOpen).length,
    awaitingAssessment: step("awaiting_assessment").length,
    awaitingDate: step("awaiting_date").length,
    inRepair: step("in_repair").length + step("reworking").length,
    reworking: step("reworking").length,
    awaitingRating: step("awaiting_rating").length,
    overdue: all.filter((t) => isOverdue(t, today)).length,
    reportedToday: all.filter((t) => Date.parse(t.createdAt) >= start).length,
    closedToday: all.filter((t) => t.status === "closed" && t.closedAt && Date.parse(t.closedAt) >= start).length,
    closedLast7Days: closed7.length,
    ratingAvgLast7Days: rated7.length ? Math.round((rated7.reduce((n, t) => n + (t.rating ?? 0), 0) / rated7.length) * 10) / 10 : null,
    oldestAwaitingAssessmentAt: earliest(step("awaiting_assessment"), "createdAt"),
    nextAutoCloseAt: earliest(step("awaiting_rating"), "autoCloseAt"),
  };

  const buildings: OverviewBuilding[] = mockBuildings.map((b) => ({
    id: b.id,
    name: b.name,
    hasModel: b.id === B1_ID,
    widthM: b.id === B1_ID ? B1_SIZE.widthM : null,
    depthM: b.id === B1_ID ? B1_SIZE.depthM : null,
    modelKey: b.id === B1_ID ? "b1" : null,
    floors: b.floors.map((f) => {
      const open = all.filter((t) => isOpen(t) && t.floor.id === f.id);
      const n = (...steps: TicketStep[]) => open.filter((t) => steps.includes(t.step)).length;
      return {
        id: f.id, name: f.name, level: f.level, openCount: open.length, highestPriority: highest(open),
        steps: { awaitingAssessment: n("awaiting_assessment"), awaitingDate: n("awaiting_date"), inRepair: n("in_repair", "reworking"), awaitingRating: n("awaiting_rating") },
        criticalCount: open.filter((t) => t.priority === "critical").length,
      };
    }),
  }));

  const rank = (t: TicketSummary) => [isOverdue(t, today) ? 0 : 1, t.step === "reworking" ? 0 : 1, t.priority === "critical" ? 0 : 1];
  const attention = all
    .filter((t) => t.status === "in_progress" && (isOverdue(t, today) || t.step === "reworking" || t.priority === "critical" || t.priority === "high"))
    .sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
      return a.createdAt.localeCompare(b.createdAt);
    })
    .slice(0, 5)
    .map((t) => decorate(t, v));

  return { counts, buildings, site: mockSite, attention };
}

/** #27 `site[]` (CR-027): อาคาร 1 linked, map blocks without a building (positions from the CR-033 migration). */
const mockSite: SiteBlock[] = [
  { id: "5b000000-0000-4000-8000-000000000001", mapNo: 1, name: "อาคาร 1", buildingId: B1_ID, x: 0, z: 0, rotDeg: 17.1, widthM: 32, depthM: 15, storeys: 6, side: 1 },
  { id: "5b000000-0000-4000-8000-000000000003", mapNo: 3, name: "อาคาร 3", buildingId: null, x: 74.8, z: 59.9, rotDeg: 7.6, widthM: 72, depthM: 17, storeys: 1, side: 1 },
  { id: "5b000000-0000-4000-8000-000000000004", mapNo: 4, name: "อาคาร 4", buildingId: null, x: 101.2, z: 25.1, rotDeg: 96.1, widthM: 38, depthM: 10, storeys: 2, side: 1 },
  { id: "5b000000-0000-4000-8000-000000000016", mapNo: 16, name: "โรงอาหาร", buildingId: null, x: -38.1, z: -11.3, rotDeg: -76, widthM: 16, depthM: 20, storeys: 1, side: 1 },
];

/** #29. */
export function mockGetAssetTypes(v: Viewer): AssetType[] {
  if (!readsDashboard(v)) throw mockErrors.forbidden();
  return mockAssetTypes;
}

function findFloor(floorId: string) {
  for (const b of mockBuildings) {
    const f = b.floors.find((x) => x.id === floorId);
    if (f) return { building: b, floor: f };
  }
  return null;
}

function toAsset(a: MockAsset): Asset {
  const type = mockAssetTypes.find((t) => t.id === a.typeId)!;
  const roomName = mockBuildings.flatMap((b) => b.floors.flatMap((f) => f.rooms)).find((r) => r.id === a.roomId)?.name ?? "";
  const openTickets = mockScenario() === "empty" ? 0 : store.tickets.filter((t) => isOpen(t) && ticketAsset.get(t.id) === a.id).length;
  return {
    id: a.id, code: a.code, name: a.name, type: { id: type.id, key: type.key, name: type.name }, room: { id: a.roomId, name: roomName },
    x: a.x, z: a.z, rotationDeg: a.rotationDeg, openTickets,
  };
}

// ---- Stage 5 QR: #25 asset lookup (F13-B) ----

/** Categories per asset type — repair.asset_type_categories (CR-016 migration): แอร์ → ระบบปรับอากาศ, the rest → ห้องประชุมฯ. */
const assetTypeCategories: Record<string, number[]> = { [AC]: [2], [MIC]: [4], [SPK]: [4], [TV]: [4] };

const activeAssetByCode = (code: string) =>
  assetStore.items.find((a) => a.isActive && a.code.toLowerCase() === code.trim().toLowerCase());

/** #25. Same rules as service_qr.go: report (or team) permission; place from the asset's current room; the first type category the building uses. */
export function mockLookupAsset(code: string, v: Viewer): AssetLookup {
  if (mockScenario() === "forbidden" || !(can(v, PERM.ticketReport) || isLead(v))) throw mockErrors.forbidden();
  const notFound = () => new ApiError(404, "ASSET_NOT_FOUND", "mock: asset not found");
  const a = /^[A-Za-z0-9_-]{1,50}$/.test(code.trim()) ? activeAssetByCode(code) : undefined;
  if (!a || mockScenario() === "empty") throw notFound();
  for (const b of mockBuildings) {
    for (const f of b.floors) {
      const r = f.rooms.find((x) => x.id === a.roomId);
      if (!r) continue;
      const category = (assetTypeCategories[a.typeId] ?? []).map((n) => mockCategories[n - 1]).find((c) => categoryUsedIn(c, b));
      return {
        code: a.code, name: a.name, category: category ? { id: category.id, name: category.name } : null,
        building: { id: b.id, name: b.name }, floor: { id: f.id, name: f.name }, room: { id: r.id, name: r.name }, locationDetail: null,
      };
    }
  }
  throw notFound();
}

/** #5 links the active asset with the typed code (tickets.asset_id); an unknown code stays unlinked. */
function linkAsset(ticketId: string, assetCode: string | undefined): TicketDetail["asset"] {
  const a = assetCode ? activeAssetByCode(assetCode) : undefined;
  if (!a) return null;
  ticketAsset.set(ticketId, a.id);
  return { code: a.code, name: a.name };
}

/** #30. Floors of อาคาร 1 have a plan; every other floor answers with `widthM: null` and no outlines. */
export function mockFloorPlan(floorId: string, v: Viewer): FloorPlan {
  if (mockScenario() === "forbidden" || !readsDashboard(v)) throw mockErrors.forbidden();
  const found = findFloor(floorId);
  if (!found) throw new ApiError(404, "FLOOR_NOT_FOUND", "mock: floor not found");
  const { building, floor } = found;
  const hasPlan = building.id === B1_ID;
  const open = mockScenario() === "empty" ? [] : store.tickets.map(toSummary).filter((t) => isOpen(t) && t.floor.id === floorId);
  const roomIds = new Set(floor.rooms.map((r) => r.id));
  return {
    floor: { id: floor.id, name: floor.name, level: floor.level },
    building: { id: building.id, name: building.name },
    widthM: hasPlan ? B1_SIZE.widthM : null,
    depthM: hasPlan ? B1_SIZE.depthM : null,
    modelUrl: null,
    rooms: floor.rooms.map((r) => {
      const inRoom = open.filter((t) => t.room?.id === r.id);
      return {
        id: r.id, name: r.name, areaType: r.areaType, shape: hasPlan ? (b1Shapes.get(r.id) ?? null) : null,
        openCount: inRoom.length, highestPriority: highest(inRoom),
      };
    }),
    assets: mockScenario() === "empty" ? []
      : assetStore.items.filter((a) => a.isActive && roomIds.has(a.roomId)).sort((a, b) => a.code.localeCompare(b.code)).map(toAsset),
  };
}

/** #36 (CR-038): any reporter; the plan without counts or equipment. */
export function mockRoomPlan(floorId: string, v: Viewer): RoomPlan {
  if (mockScenario() === "forbidden" || !(can(v, PERM.ticketReport) || can(v, PERM.ticketTeamHandle) || can(v, PERM.ticketViewAll))) throw mockErrors.forbidden(); // CR-045: + view_all (S07)
  const found = findFloor(floorId);
  if (!found) throw new ApiError(404, "FLOOR_NOT_FOUND", "mock: floor not found");
  const { building, floor } = found;
  const hasPlan = building.id === B1_ID;
  return {
    floor: { id: floor.id, name: floor.name, level: floor.level },
    building: { id: building.id, name: building.name },
    widthM: hasPlan ? B1_SIZE.widthM : null,
    depthM: hasPlan ? B1_SIZE.depthM : null,
    modelUrl: null,
    rooms: floor.rooms.map((r) => ({
      id: r.id, name: r.name, areaType: r.areaType, shape: hasPlan ? (b1Shapes.get(r.id) ?? null) : null, openCount: 0, highestPriority: null,
    })),
    assets: [],
    model: hasPlan ? { key: "b1", widthM: B1_SIZE.widthM, depthM: B1_SIZE.depthM, floors: Math.max(...building.floors.map((f) => f.level)) } : null,
  };
}

function assetFields(req: UpdateAssetRequest) {
  const fields: Record<string, string> = {};
  const code = req.code.trim();
  const name = req.name.trim().replace(/\s+/g, " ");
  if (!code) fields.code = "REQUIRED";
  else if (code.length > 50) fields.code = "TOO_LONG";
  else if (!/^[A-Za-z0-9_-]+$/.test(code)) fields.code = "INVALID";
  if (!name) fields.name = "REQUIRED";
  else if ([...name].length > 100) fields.name = "TOO_LONG";
  if (!req.roomId) fields.roomId = "REQUIRED";
  if ((req.x == null) !== (req.z == null)) fields[req.x == null ? "x" : "z"] = "REQUIRED";
  if (req.rotationDeg !== undefined && (req.rotationDeg < 0 || req.rotationDeg > 359)) fields.rotationDeg = "INVALID";
  if (Object.keys(fields).length) throw new ApiError(400, "VALIDATION_FAILED", "mock: validation failed", fields);
  return { code, name };
}

function checkRoomAndCode(req: UpdateAssetRequest, code: string, self?: string) {
  const owner = mockBuildings.find((b) => b.floors.some((f) => f.rooms.some((r) => r.id === req.roomId)));
  const floor = owner?.floors.find((f) => f.rooms.some((r) => r.id === req.roomId));
  if (!owner || !floor) throw mockErrors.masterChanged();
  if (req.x != null && req.z != null) {
    if (owner.id !== B1_ID || req.x < 0 || req.z < 0 || req.x > B1_SIZE.widthM || req.z > B1_SIZE.depthM) {
      throw new ApiError(400, "VALIDATION_FAILED", "mock: point outside the plan", { x: "INVALID", z: "INVALID" });
    }
    const rooms = floor.rooms.map((r) => ({ id: r.id, shape: b1Shapes.get(r.id) ?? null }));
    if (roomAt(req.x, req.z, rooms)?.id !== req.roomId) throw new ApiError(422, "POINT_OUTSIDE_ROOM", "mock: point not in the room");
  }
  if (assetStore.items.some((a) => a.id !== self && a.code.toLowerCase() === code.toLowerCase())) {
    throw new ApiError(409, "ASSET_CODE_TAKEN", "mock: code taken");
  }
}

/** #31 (admin). */
export function mockCreateAsset(req: CreateAssetRequest, v: Viewer): Asset {
  if (!managesAssets(v)) throw mockErrors.forbidden();
  const { code, name } = assetFields(req);
  if (!mockAssetTypes.some((t) => t.id === req.assetTypeId)) throw mockErrors.masterChanged();
  checkRoomAndCode(req, code);
  const a: MockAsset = {
    id: assetId(assetStore.seq++), code, name, typeId: req.assetTypeId, roomId: req.roomId,
    x: req.x ?? null, z: req.z ?? null, rotationDeg: req.rotationDeg ?? 0, isActive: true,
  };
  assetStore.items.push(a);
  return toAsset(a);
}

/** #32 (admin): edit or move; the type never changes. */
export function mockUpdateAsset(id: string, req: UpdateAssetRequest, v: Viewer): Asset {
  if (!managesAssets(v)) throw mockErrors.forbidden();
  const { code, name } = assetFields(req);
  const a = assetStore.items.find((x) => x.id === id && x.isActive);
  if (!a) throw new ApiError(404, "ASSET_NOT_FOUND", "mock: asset not found");
  checkRoomAndCode(req, code, id);
  Object.assign(a, { code, name, roomId: req.roomId, x: req.x ?? null, z: req.z ?? null, rotationDeg: req.rotationDeg ?? a.rotationDeg });
  return toAsset(a);
}

/**
 * CR-051: rename a building / room from S29 (real API = settings #15 / #27). Same rules: required, ≤ 100, unique
 * among buildings / on the floor (case-insensitive). Tickets keep pointing at the same ids.
 */
export function mockRenamePlace(target: { kind: "building"; id: string } | { kind: "room"; id: string }, name: string, v: Viewer): void {
  if (!can(v, PERM.settingsLocations)) throw mockErrors.forbidden();
  const n = name.trim();
  if (!n) throw new ApiError(400, "VALIDATION_FAILED", "mock: name", { name: "REQUIRED" });
  if ([...n].length > 100) throw new ApiError(400, "VALIDATION_FAILED", "mock: name", { name: "TOO_LONG" });
  const same = (a: string) => a.toLocaleLowerCase("th") === n.toLocaleLowerCase("th");
  if (target.kind === "building") {
    const b = mockBuildings.find((x) => x.id === target.id);
    if (!b) throw new ApiError(404, "BUILDING_NOT_FOUND", "mock: building not found");
    if (mockBuildings.some((x) => x.id !== b.id && same(x.name))) throw new ApiError(409, "NAME_TAKEN", "mock: name taken");
    b.name = n;
    return;
  }
  for (const b of mockBuildings) for (const f of b.floors) {
    const r = f.rooms.find((x) => x.id === target.id);
    if (!r) continue;
    if (f.rooms.some((x) => x.id !== r.id && same(x.name))) throw new ApiError(409, "NAME_TAKEN", "mock: name taken");
    r.name = n;
    return;
  }
  throw new ApiError(404, "ROOM_NOT_FOUND", "mock: room not found");
}

/** #33 (admin): deactivate only. */
export function mockDeactivateAsset(id: string, v: Viewer): void {
  if (!managesAssets(v)) throw mockErrors.forbidden();
  const a = assetStore.items.find((x) => x.id === id && x.isActive);
  if (!a) throw new ApiError(404, "ASSET_NOT_FOUND", "mock: asset not found");
  a.isActive = false;
}

/** #34 (admin): `{prefix}-{floor}-{lowest free nnn}`; inactive codes stay taken. */
export function mockSuggestAssetCode(assetTypeId: string, floorId: string, v: Viewer): string {
  if (!managesAssets(v)) throw mockErrors.forbidden();
  const type = mockAssetTypes.find((t) => t.id === assetTypeId);
  if (!type) throw mockErrors.masterChanged();
  const found = findFloor(floorId);
  if (!found) throw new ApiError(404, "FLOOR_NOT_FOUND", "mock: floor not found");
  const taken = new Set(assetStore.items.map((a) => a.code.toLowerCase()));
  for (let n = 1; ; n++) {
    const code = `${type.codePrefix}-${found.floor.name}-${n.toString().padStart(3, "0")}`;
    if (!taken.has(code.toLowerCase())) return code;
  }
}

// ---- CR-074: แดชบอร์ด sample (the numbers of `ui/mockups/dashboard-sla.html`) ----

export function mockSlaDashboard(q: import("./types").DashboardQuery = {}): import("./types").SlaDashboard {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  const day = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const month = (n: number) => { const [y, m] = today.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
  const w = (no: number, title: string, cat: string, icon: string, building: string, floor: string, room: string, who: string, kind: "in_house" | "outside" | "none",
    priority: "critical" | "high" | "medium" | "low", late: number) => ({
    id: `00000000-0000-4000-8000-${String(no).padStart(12, "0")}`, ticketNo: `RP-2569-00${no}`, title, category: { name: cat, icon }, building, floor, room,
    priority, expectedDoneOn: day(-late), status: late >= 1 ? "overdue" as const : "soon" as const, daysLate: late, responsible: { name: who, kind },
  });
  const items = [
    w(1458, "แอร์ไม่เย็น", "ระบบปรับอากาศ", "snowflake", "อาคาร 1", "5", "ห้องประชุม 501", "สมชาย ช่างแอร์", "in_house", "high", 7),
    w(1461, "ไฟในห้องประชุมไม่ติด", "ไฟฟ้าและแสงสว่าง", "zap", "อาคาร 2", "3", "ห้อง 302", "บจก. ไฟฟ้าดี", "outside", "medium", 5),
    w(1449, "ปลั๊กไฟช็อต มีกลิ่นไหม้", "ไฟฟ้าและแสงสว่าง", "zap", "อาคาร 3", "2", "แพนทรี", "วิชัย ช่างไฟ", "in_house", "critical", 4),
    w(1466, "น้ำรั่วจากฝ้า", "ประปาและห้องน้ำ", "droplets", "อาคาร 1", "2", "โถงทางเดิน", "ยังไม่มีผู้ดำเนินการ", "none", "high", 3),
    w(1470, "ประตูห้องปิดไม่สนิท", "อาคารและโครงสร้าง", "door-open", "อาคาร 2", "1", "ห้อง 105", "สมศักดิ์ ช่างทั่วไป", "in_house", "low", 2),
    w(1474, "โปรเจกเตอร์ไม่มีภาพ", "ห้องประชุมและโสตฯ", "presentation", "อาคาร 1", "4", "ห้องประชุม 402", "บจก. ออดิโอวิชวล", "outside", "medium", 1),
    w(1472, "ชักโครกน้ำไหลไม่หยุด", "ประปาและห้องน้ำ", "droplets", "อาคาร 3", "1", "ห้องน้ำชาย", "ประเสริฐ ช่างประปา", "in_house", "high", 0),
    w(1473, "ปลั๊กไฟใช้งานไม่ได้", "ไฟฟ้าและแสงสว่าง", "zap", "อาคาร 2", "4", "ห้อง 410", "วิชัย ช่างไฟ", "in_house", "medium", 0),
    w(1477, "แอร์มีน้ำหยด", "ระบบปรับอากาศ", "snowflake", "อาคาร 1", "3", "ห้อง 305", "สมชาย ช่างแอร์", "in_house", "medium", -1),
  ];
  const labels: Record<string, string> = { "30d": "30 วันล่าสุด", month: "เดือนนี้", prev: "เดือนก่อน", quarter: "ไตรมาสนี้", year: "ปีนี้" };
  return {
    generatedAt: new Date().toISOString(), today,
    period: q.period === "custom" && q.from && q.to ? { key: "custom", from: q.from, to: q.to, label: rangeLabel(q.from, q.to), month: null }
      : { key: q.period ?? "30d", from: day(-29), to: today, label: q.period === "month" && q.month ? monthLabel(q.month) : labels[q.period ?? "30d"], month: q.period === "month" ? (q.month ?? today.slice(0, 7)) : null },
    canSeeEmailRules: true,
    kpis: { reported: q.source === "team" ? 41 : 312, reportedPrev: 294, teamHandled: q.source === "technician" ? 0 : 41, response: { met: 251, measured: 271, averageHours: 6.4 }, open: 90, oldestOpenDays: 21, overdueOpen: 6, rescheduledOpen: 11,
      closed: 222, autoClosed: 18, rescheduledClosed: 17, resolution: { met: 205, measured: 212 } },
    trend: [[268, 257], [290, 276], [275, 259], [301, 280], [318, 261], [86, 49]].map(([reported, closed], i) => ({ month: month(i - 5), reported, closed })),
    steps: { awaitingAssessment: 28, awaitingDate: 4, inRepair: 30, reworking: 5, teamWorking: 3, awaitingRating: 20, oldestAwaitingAssessmentAt: new Date(Date.now() - 3 * 86_400_000).toISOString(), nextAutoCloseAt: new Date(Date.now() + 86_400_000).toISOString() },
    aging: [["0–1 วัน", 21], ["2–3 วัน", 27], ["4–7 วัน", 18], ["8–15 วัน", 16], ["มากกว่า 15 วัน", 8]].map(([label, count]) => ({ label: label as string, count: count as number })),
    watch: { overdue: 6, soon: 3, items },
    rating: { average: 4.8, distribution: [[5, 178], [4, 28], [3, 4], [2, 1], [1, 1]].map(([stars, count]) => ({ stars, count })), rated: 212, closed: 222 },
    breakdown: {
      zones: ([["อาคาร 1", "5", 38, "ห้องประชุม 501", 9], ["อาคาร 1", "2", 31, "โถงทางเดิน", 7], ["อาคาร 2", "3", 27, "ห้อง 302", 6], ["อาคาร 3", "1", 22, "ห้องน้ำชาย", 8], ["อาคาร 2", "4", 18, "ห้อง 410", 4], ["อาคาร 1", "4", 15, "ห้องประชุม 402", 5]] as const)
        .map(([building, floor, count, room, rc]) => ({ building, floor, count, share: Math.round((count / 312) * 1000) / 10, topRoom: { name: room, count: rc } })),
      categories: ([["ระบบปรับอากาศ", "snowflake", 104, "แอร์ไม่เย็น", 52], ["ไฟฟ้าและแสงสว่าง", "zap", 71, "ไฟไม่ติด", 30], ["ประปาและห้องน้ำ", "droplets", 58, "ชักโครกน้ำไหลไม่หยุด", 19], ["อาคารและโครงสร้าง", "door-open", 39, "ประตูปิดไม่สนิท", 14], ["ห้องประชุมและโสตฯ", "presentation", 25, "โปรเจกเตอร์ไม่มีภาพ", 11]] as const)
        .map(([name, icon, count, sym, sc]) => ({ name, icon, count, share: Math.round((count / 312) * 1000) / 10, topSymptom: { name: sym, count: sc } })),
      symptoms: ([["แอร์ไม่เย็น", "ระบบปรับอากาศ", 52], ["ไฟไม่ติด", "ไฟฟ้าและแสงสว่าง", 30], ["น้ำหยด/รั่วซึม", "ระบบปรับอากาศ", 27], ["ชักโครกน้ำไหลไม่หยุด", "ประปาและห้องน้ำ", 19], ["มีเสียงดัง", "ระบบปรับอากาศ", 16], ["ปลั๊กไฟใช้งานไม่ได้", "ไฟฟ้าและแสงสว่าง", 15], ["ประตูปิดไม่สนิท", "อาคารและโครงสร้าง", 14], ["โปรเจกเตอร์ไม่มีภาพ", "ห้องประชุมและโสตฯ", 11]] as const)
        .map(([name, category, count]) => ({ name, category, count, share: Math.round((count / 312) * 1000) / 10 })),
    },
    insights: { topCategory: { name: "ระบบปรับอากาศ", count: 104, share: 33.3 }, topPlace: { name: "อาคาร 1 ชั้น 5", count: 9 },
      topZone: { name: "อาคาร 1 ชั้น 5", count: 38 }, topSymptom: { name: "แอร์ไม่เย็น", category: "ระบบปรับอากาศ", count: 52 } },
    filters: {
      buildings: [{ id: "b1", name: "อาคาร 1" }, { id: "b2", name: "อาคาร 2" }, { id: "b3", name: "อาคาร 3" }],
      floors: ["1", "2", "3", "4", "5"].map((f) => ({ id: `b1-f${f}`, name: f, buildingId: "b1" })),
      categories: [{ id: "c-air", name: "ระบบปรับอากาศ" }, { id: "c-elec", name: "ไฟฟ้าและแสงสว่าง" }, { id: "c-plumb", name: "ประปาและห้องน้ำ" }],
      admins: [{ id: "a-suda", name: "สุดา ผู้ดูแลอาคาร" }, { id: "a-preecha", name: "ปรีชา หัวหน้าซ่อมบำรุง" }],
    },
  };
}

// ---- CR-094: #65 signed asset labels (mock mode: any 22-character signature counts as genuine) ----

export function mockResolveAssetQr(payload: string): { code: string } {
  const m = /^BAM1\.([A-Za-z0-9_-]{1,50})\.[A-Za-z0-9_-]{22}$/.exec(payload.trim());
  if (!m) throw new ApiError(404, "QR_INVALID", "mock: not a BAMBAM label");
  return { code: m[1] };
}
