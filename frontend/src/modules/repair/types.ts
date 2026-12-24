// Mirrors docs/modules/repair/04-api-contract.md (shared objects + Stage 1–4 endpoints, CR-005, CR-008, CR-014, CR-016, CR-025).
// Field names are fixed by the contract — change only through a CR.

import type { Ref } from "@/lib/platform/types";

/** A ticket's category with its lucide icon (`wrench` when the category has none), so lists draw the tile without the master (CR-019). */
export type CategoryRef = Ref & { icon: string };

export type { Ref };

// ---- enums ----

/** CR-079: `team_working` = a team job (F04) opened to close later; never reaches the technician. */
export const TICKET_STATUSES = ["in_progress", "team_working", "resolved", "closed"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Progress shown to people (CR-005), derived by the server from status + assessment + send backs. */
/** CR-081: `awaiting_date` = รอประเมินงาน — started without an expected date, until the technician sets one. */
export const TICKET_STEPS = ["team_working", "awaiting_assessment", "awaiting_date", "in_repair", "reworking", "awaiting_rating", "closed"] as const;
export type TicketStep = (typeof TICKET_STEPS)[number];

export const CLOSED_REASONS = ["confirmed", "auto_closed", "team_handled", "admin_closed"] as const;
export type ClosedReason = (typeof CLOSED_REASONS)[number];

/** Most urgent first (BR-F21-1). */
export const PRIORITIES = ["critical", "high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

/**
 * How the priority was set (CR-008): `symptom` (most urgent picked symptom) · `category` (only a typed
 * symptom → the category default) · `default` (typed category "อื่นๆ" before CR-014 → medium) ·
 * `reporter` (tickets created before CR-008). CR-015: priority is never changed after creation (no `admin`).
 */
export type PrioritySource = "symptom" | "category" | "default" | "reporter";

/**
 * Who does the work (S17). CR-064: `cpo` = จัดหาผ่าน CPO — nobody named yet; the technician names the real repairer
 * (#38) before recording the result.
 */
export type WorkBy = "in_house" | "contractor" | "cpo";

/** CR-062: the cost recorded with the result — GA · CAPEX · ไม่มีค่าใช้จ่าย. */
export type CostType = "ga" | "capex" | "none";

/** How the viewer relates to the ticket. `none` = staff (view_all) viewing. */
export type ViewerRelation = "reporter" | "subscriber" | "technician" | "none";

/**
 * `close` = admin (#21, Stage 3); `handover` = the lead who recorded a team-handled ticket, or admin
 * (#24, Stage 4, BR-F05-2). CR-015: no `change_priority`. CR-059: `update_progress` = post a progress update
 * (#37) while the job is in repair or reworking — technician / Admin (`repair.ticket.update_progress`).
 */
export type TicketAction = "assess" | "resolve" | "confirm" | "send_back" | "handover" | "close" | "update_progress"
  /** CR-079: close an open team job (#44) — the lead who opened it, or Admin (same people as `handover`). */
  | "team_close"
  /** CR-064: change who does the work (#38) on an assessed open job — technician (`repair.ticket.work`). */
  | "change_repairer"
  /** CR-065 (F32): move to another Admin (#40) · accept / decline a move to me (#41 / #42) · cancel my move (#43). */
  | "transfer" | "accept_transfer" | "decline_transfer" | "cancel_transfer"
  /** CR-084: make myself the job's Admin ผู้ดูแล at once (#43a) — not when I already am its only one. */
  | "take_transfer";

/** CR-064: `REPAIRER_REQUIRED` = a CPO job; name the repairer (#38) first. */
/** CR-072: `DATE_REQUIRED` — started without a date ("ยังไม่สามารถระบุวันที่ได้"); set the date first. */
/** CR-083: `NOT_ADMIN_OWNER` (on `assess`) — the job has its own Admin ผู้ดูแล; only they start / date / re-assign / resolve it. */
export type BlockedReason = "ASSESSMENT_REQUIRED" | "REPAIRER_REQUIRED" | "DATE_REQUIRED" | "NOT_ADMIN_OWNER";

export type TimelineEventType =
  | "created"
  | "subscribed"
  | "assessed"
  | "assessment_changed"
  | "resolved"
  | "sent_back"
  | "confirmed"
  | "auto_closed"
  | "team_handled"
  | "handed_over"
  | "admin_closed"
  /** CR-015: no longer written; kept so old rows stay readable. */
  | "priority_changed"
  /** CR-059: a progress update — `note` = the message, `photos` = its photos; everyone who sees the ticket reads it. */
  | "progress_updated"
  /** CR-064: who does the work changed — `data.fromRepairer` → `data.toRepairer`, `note` = optional reason. */
  | "repairer_changed"
  /** CR-065 (staff only): โยกงาน — requested (`note` = reason) · accepted · declined (`note` = reason) · cancelled (`data.auto` = closed). */
  | "transfer_requested" | "transfer_accepted" | "transfer_declined" | "transfer_cancelled"
  /** CR-084 (staff only): an Admin took the job (`data.to`) from `data.from` (the previous Admin ผู้ดูแล, may be empty); `note` = optional. */
  | "transfer_taken";

// ---- shared objects ----

export type PersonRef = { id: string; name: string; department: string | null };

/** CR-034: a person with their role name — the ticket `assignee` and a #36 row. */
export type StaffRef = { id: string; name: string; roleName: string };

export type Photo = { id: string; thumbUrl: string; url: string };
/** CR-099: one video clip (≤ 20 s, ≤ 50 MB). `url` plays it (#67, HTTP Range). */
export type Video = { id: string; url: string; durationSec: number; sizeBytes: number };
/** CR-099 `videoId`: one clip uploaded with #66, or none. */
export type WithVideo = { videoId?: string | null };

/** Lists and cards. */
export type TicketSummary = {
  id: string;
  /** Display only — never rebuild it in the UI (BR-F02-5). */
  ticketNo: string;
  status: TicketStatus;
  step: TicketStep;
  closedReason: ClosedReason | null;
  priority: Priority;
  prioritySource: PrioritySource;
  /** `null` only on tickets from CR-008 to CR-014 where the reporter typed the category → `categoryOther`. */
  category: CategoryRef | null;
  /** CR-014: the optional typed name under the "อื่น ๆ" category (shown `อื่น ๆ · {categoryOther}`). */
  categoryOther: string | null;
  /** Title = symptom names, then `symptomOther`, joined with " · " (_common.md §3). */
  symptoms: Ref[];
  /** The typed symptom ("อาการอื่นๆ", CR-008). */
  symptomOther: string | null;
  building: Ref;
  /** `floor.name` is the display name ("5"); render `{building} ชั้น {floor}`. */
  floor: Ref;
  /** CR-014: the picked room; `null` on tickets created before CR-014. */
  room: Ref | null;
  /** The optional extra spot (CR-014); the free-text place on older tickets. */
  locationDetail: string | null;
  thumbUrl: string | null;
  reporter: PersonRef;
  /** The technician who assessed / resolved it. */
  technician: PersonRef | null;
  viewerRelation: ViewerRelation;
  awaitingMyConfirmation: boolean;
  /** `YYYY-MM-DD` (Asia/Bangkok) once assessed. */
  expectedDoneOn: string | null;
  /** CR-095: while nobody has started the job (รับเคส) — when SLA ขั้นรับเคส ends (24 working hours from the report / hand-over); null otherwise. */
  responseDueAt?: string | null;
  /** CR-095: in progress past `expectedDoneOn` — working days late (≥ 1); null otherwise. */
  daysLate?: number | null;
  workBy: WorkBy | null;
  /** Staff only (`repair.ticket.view_all`: technician, admin, super_admin); null for others. */
  contractor: Ref | null;
  /** Type names of the contractor — shown to everyone. */
  contractorTypes: string[];
  /** CR-034: the responsible in-house technician (S17); null for contractor jobs and old tickets without one. */
  assignee: StaffRef | null;
  /** RFC 3339 UTC */
  autoCloseAt: string | null;
  sendBackCount: number;
  /** 1–5 from the reporter. */
  rating: number | null;
  createdAt: string;
  assessedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  updatedAt: string;
  /** CR-065: staff only (`view_all`); null when nothing waits (absent in older mocks). */
  pendingTransfer?: TicketTransfer | null;  /** CR-083: S11 list rows only (`view_all`) — the S11 column `Admin ผู้ดูแล`; the detail (#8) carries its own below. */
  ownerAdmin?: OwnerAdmin | null;
};

/** CR-065: a move waiting for the receiver. */
export type TicketTransfer = { id: string; from: PersonRef; to: PersonRef; reason: string; at: string };

/** CR-065: S07 `Admin ผู้ดูแล` — the owner Admin · the category's Admins · every Admin (nobody set). */
export type OwnerAdmin = { kind: "owner" | "category" | "all"; admins: PersonRef[] };

export type TicketResult = {
  note: string;
  photos: Photo[];
  /** CR-099 */
  video?: Video | null;
  by: PersonRef | null;
  at: string | null;
  /** Staff only. */
  contractorRating: number | null;
  contractorRatingComment: string | null;
  /** CR-062: staff only (technician / Admin); null for others and for results recorded before CR-062. */
  cost: TicketCost | null;
};

/** CR-062: `budget` in baht for GA / CAPEX (else null), `poNo` (เลขที่ IO, CR-066) for CAPEX (else null). */
export type TicketCost = { type: CostType; budget: number | null; poNo: string | null };

/** CR-064: one side of `repairer_changed`. `contractor` is staff-only (`view_all`), like `TicketSummary.contractor`. */
export type RepairerSnapshot = { workBy: WorkBy; contractor?: Ref; assignee?: Ref };

/** Type-specific fields of a timeline event. */
export type TimelineEventData = {
  rating?: number;
  /** `assessed` / `assessment_changed`; CR-072: null = started without a date (see `undatedReason`). */
  expectedDoneOn?: string | null;
  workBy?: WorkBy;
  /** CR-072: `assessed` with no date — why the date cannot be given yet (the reporter sees it). */
  undatedReason?: string;
  /** `priority_changed` (old rows): Priority; CR-065 transfer events: the Admins (PersonRef). */
  from?: Priority | PersonRef | PersonRef[];
  to?: Priority | PersonRef;
  /** `assessment_changed`: why the date moved, shown to the reporter (CR-008). */
  reason?: string;
  /** CR-064: `assessment_changed` that also changed the repairer — a `repairer_changed` event follows it. */
  repairerChanged?: boolean;
  /** CR-064: `repairer_changed`. */
  fromRepairer?: RepairerSnapshot;
  toRepairer?: RepairerSnapshot;
  /** CR-065: transfer events. `auto` = cancelled because the ticket closed (no actor). */
  transferId?: string;
  auto?: boolean;
};

export type TimelineEvent = {
  id: string;
  type: TimelineEventType;
  actor: PersonRef | null;
  at: string;
  note: string | null;
  photos: Photo[];
  /** CR-099: the clip sent with this step. */
  video?: Video | null;
  data: TimelineEventData;
};

export type BlockedActions = Partial<Record<"resolve" | "assess", BlockedReason>>;

export type TicketDetail = TicketSummary & {
  details: string | null;
  photos: Photo[];
  /** CR-099: the report's clip. */
  video?: Video | null;
  asset: { code: string; name: string } | null;
  subscriberCount: number;
  result: TicketResult | null;
  ratingComment: string | null;
  /** Newest first. */
  timeline: TimelineEvent[];
  /** The server decides; the UI only renders these. */
  allowedActions: TicketAction[];
  blockedActions: BlockedActions;
  /** CR-065: staff only (null for others; absent in older mocks). */
  ownerAdmin?: OwnerAdmin | null;
};

// ---- #1 GET /repair/categories ----

export type Symptom = Ref & { priority: Priority };

/** Room area types (CR-014). */
export const AREA_TYPES = ["meeting_room", "restroom", "office", "pantry", "common_area", "parking", "other"] as const;
export type AreaType = (typeof AREA_TYPES)[number];

export type Category = {
  id: string;
  name: string;
  /** lucide icon name (kebab-case); fall back to `wrench`. */
  icon: string;
  /** Used when the reporter only types a symptom (CR-008). */
  defaultPriority: Priority;
  /** CR-014: the one "อื่น ๆ" category (listed last); only it accepts `categoryOther`. */
  isOther: boolean;
  /**
   * CR-025: ids of the building types this category is used in (`Building.buildingType.id`). Empty for the
   * `isOther` category = every type. S03 shows a category only when it is used in the chosen building's type
   * (`categoryUsedIn`). Replaces CR-014 `areaTypes`.
   */
  buildingTypeIds: string[];
  symptoms: Symptom[];
};

// ---- #2 GET /repair/buildings ----

/** A place on a floor (CR-014, `platform.rooms`). */
/** CR-084: `isOther` = the reporter types the place (บอกจุดเพิ่มเติม required), e.g. พื้นที่ภายนอกอาคาร → อื่น ๆ. */
export type Room = { id: string; name: string; areaType: AreaType; isOther?: boolean };

/** `rooms`: active rooms by sort order; every floor has `พื้นที่ส่วนกลางชั้น {n}` (CR-014). */
export type Floor = { id: string; name: string; level: number; rooms: Room[] };

/** Floors ordered by `level`, bottom first. CR-025: `buildingType` always set (`platform.building_types`). */
export type Building = { id: string; name: string; buildingType: Ref; floors: Floor[] };

/** BR-F02-8 (CR-025): the category is offered for this building ("อื่น ๆ" always). Same rule as #5. */
export const categoryUsedIn = (category: Pick<Category, "isOther" | "buildingTypeIds">, building: Pick<Building, "buildingType">) =>
  category.isOther || category.buildingTypeIds.includes(building.buildingType.id);

// ---- #5 POST /repair/tickets ----

/**
 * CR-008: no `priority` — the server sets it. CR-014: `categoryId` always; `categoryOther` only with
 * the `isOther` category; ≥ 1 symptom or `symptomOther`; `roomId` an active room of `floorId`.
 */
export type CreateTicketRequest = {
  categoryId: string;
  categoryOther?: string;
  symptomIds: string[];
  symptomOther?: string;
  buildingId: string;
  floorId: string;
  roomId: string;
  /** The optional extra spot (≤ 100). */
  locationDetail?: string;
  details?: string;
  photoIds: string[];
  /** CR-099: the report's clip. */
  videoId?: string | null;
  /** Filled from QR (Stage 5). */
  assetCode?: string;
  /**
   * F04 (Stage 4): `housekeeper_lead` / `security_lead` only (others → 403 `TEAM_HANDLED_NOT_ALLOWED`);
   * the ticket is created `closed` / `team_handled` (`mode: "close"`), or `team_working` to close later (`mode: "open"`, CR-079).
   * `null` = a normal report.
   */
  teamHandled: TeamHandledRequest | null;
};

/**
 * #5 `teamHandled` (BR-F04-2): what the team did (1–500) + 1–5 after photos, never the same ids as
 * `photoIds` (→ `teamHandled.photoIds` INVALID).
 */
export type TeamHandledRequest =
  | { mode?: "close"; note: string; photoIds: string[]; videoId?: string | null }
  /** CR-079: open the case now; what the team did + after photos come with #44 `team-close` (sending them here → 422 `OPEN_HAS_RESULT`). */
  | { mode: "open" };

/** #44 POST /repair/tickets/{id}/team-close (CR-079): what the team did (1–500) + 1–5 after photos (BR-F04-2). */
export type TeamCloseRequest = { note: string; photoIds: string[] } & WithVideo;

// ---- #6 GET /repair/tickets, #7 GET /repair/tickets/counts ----

/** CR-015: no priority ordering — work lists use `createdAt:asc` (oldest report first). */
export type TicketSort = "updatedAt:desc" | "createdAt:desc" | "createdAt:asc" | "closedAt:desc"
  /** CR-065: the S11 รอคุณรับ tab — oldest move first. */
  | "transferAt:asc";

export type TicketListQuery = {
  /** `all`: `repair.ticket.view_all` (technician, admin, super_admin). */
  scope?: "mine" | "all";
  status?: TicketStatus[];
  step?: TicketStep[];
  closedReason?: ClosedReason;
  /** CR-079: team jobs only — open (`team_working`) or closed by the team (the lead tab ทีมแก้เอง). */
  team?: boolean;
  /** Ticket number, room name (CR-014) or location text. */
  q?: string;
  /** RFC 3339 */
  createdFrom?: string;
  createdTo?: string;
  /** Mine only. */
  relation?: "all" | "reported" | "following";
  categoryId?: string;
  /** CR-048: one id or a comma list (`a,b`) — tickets in any of these buildings. */
  buildingId?: string;
  floorId?: string;
  priority?: Priority;
  page?: number;
  pageSize?: number;
  /** Default: closed → closedAt:desc, otherwise latest update first; awaiting my rating first (BR-F06-2). */
  sort?: TicketSort;
  /** CR-065: `to_me` = open tickets moved to the caller, waiting for them (`repair.ticket.transfer`). */
  transfer?: "to_me";
  /** CR-075: `me` = tickets the caller looks after (owner Admin of a moved job, else an Admin of its category). CR-099: or an Admin's id (scope all). */
  adminOwner?: "me" | (string & {});
  /** CR-099 (แดชบอร์ด → S11): การแก้ไข — went to a technician, or team-handled. */
  source?: DashboardSource;
  /** CR-099: ประเภทช่าง — ช่างของบริษัท, or ช่างภายนอก / CPO. */
  workBy?: DashboardWorkBy;
  /** CR-099: open in repair and past the expected date (`overdue`), due today up to the next working day (`soon`), or both (`watch`). */
  dueState?: "overdue" | "soon" | "watch";
};

export type TicketCountsQuery = Omit<TicketListQuery, "status" | "step" | "page" | "pageSize" | "sort">;

// ---- #35 GET /repair/tickets/mine (S06 table, CR-019) ----

/** CR-021 / CR-079: the lead tab `ทีมแก้เอง` = `relation=reported` + `team=true` (open and closed team jobs). */
export type MyTicketsQuery = Pick<TicketListQuery, "relation" | "status" | "step" | "closedReason" | "team" | "q" | "page" | "pageSize" | "sort">;

/** One S06 row: only what the table shows (title joined by the API). `priority` since CR-052. */
export type MyTicket = Pick<TicketSummary,
  "id" | "ticketNo" | "status" | "step" | "closedReason" | "priority" | "category" | "categoryOther" | "building" | "floor" | "room"
  | "locationDetail" | "awaitingMyConfirmation" | "expectedDoneOn" | "assignee" | "autoCloseAt" | "rating" | "resolvedAt" | "updatedAt"> & {
  /** Symptom names, then the typed symptom, joined with " · " (same as `ticketTitle`). */
  title: string;
  /** Mine only, so never `technician` / `none`. */
  viewerRelation: "reporter" | "subscriber";
};

export type MyTicketPage = {
  items: MyTicket[];
  meta: { page: number; pageSize: number; total: number };
};

export type TicketPage = {
  items: TicketSummary[];
  meta: { page: number; pageSize: number; total: number };
};

export type TicketCounts = {
  inProgress: number;
  resolved: number;
  closed: number;
  /** CR-079: open team jobs (`team_working`; absent in older mocks). */
  teamWorking?: number;
  /** inProgress split: not started yet / started without a date (CR-081) / dated (incl. reworking). */
  awaitingAssessment: number;
  awaitingDate: number;
  inRepair: number;
  awaitingMyConfirmation: number;
  /** CR-065: S11 รอคุณรับ (0 for callers without `repair.ticket.transfer`; absent in older mocks). */
  transferToMe?: number;
};

// ---- #39–#43 โยกงาน (CR-065) ----

/** #39: an Admin a ticket can be moved to, with the categories they look after. */
export type TransferTarget = PersonRef & { categories: Ref[] };
export type TransferRequest = { toUserId: string; reason: string };
export type TransferDeclineRequest = { reason: string };

// ---- #9–#12 ticket actions ----

/**
 * The assessment (CR-006): expected finish date + who does the work. CR-034: `assigneeId` required for `in_house`;
 * `reason` (≤ 100) required when the date moves on an assessed ticket that is not reworking, else optional (CR-008).
 */
/** CR-072: `expectedDoneOn: null` + `undatedReason` = start without a date (first assessment only); the next one must give a date. */
export type AssessRequest = { expectedDoneOn: string | null; workBy: WorkBy; contractorId?: string; assigneeId?: string; reason?: string; undatedReason?: string };

// ---- #28 GET /repair/me/recent-places (CR-008) ----

/** "ที่เคยแจ้ง" on S03: max 3 distinct rooms, newest first, never preselected (CR-014: + room). */
export type RecentPlace = { building: Ref; floor: Ref; room: Ref; locationDetail: string | null; lastReportedAt: string };

/**
 * `contractorRating` is required for a contractor job that has no rating yet. CR-062: `costType` required;
 * `costBudget` (baht, > 0, 2 decimals) for GA / CAPEX; `costPoNo` (1–30) for CAPEX.
 */
export type ResolveRequest = WithVideo & {
  note: string;
  photoIds: string[];
  contractorRating?: number;
  contractorRatingComment?: string;
  costType: CostType;
  costBudget?: number;
  costPoNo?: string;
};

// ---- #38 POST /repair/tickets/{id}/repairer (CR-064) ----

/** Same repairer fields as #9 (`assigneeId` for in_house, `contractorId` for contractor, none for cpo); `reason` ≤ 200, optional. */
export type ChangeRepairerRequest = { workBy: WorkBy; contractorId?: string; assigneeId?: string; reason?: string };

export type ConfirmRequest = { rating: number; comment?: string };

export type SendBackRequest = { reason: string; photoIds: string[] } & WithVideo;

// ---- #37 POST /repair/tickets/{id}/progress (CR-059) ----

/** `note` 1–500 (required), `photoIds` 0–5 uploaded photos. */
export type ProgressRequest = { note: string; photoIds: string[] } & WithVideo;

// ---- #21 POST /repair/tickets/{id}/close (admin, F08-B) ----

/** `reason` 1–500 characters (REQUIRED → กรุณาใส่เหตุผล). */
export type CloseRequest = { reason: string };

// ---- #13–#19 contractors (F24) ----

export type Contractor = {
  id: string;
  name: string;
  types: Ref[];
  contactName: string | null;
  phone: string | null;
  note: string | null;
  isActive: boolean;
  jobCount: number;
  ratedCount: number;
  /** null until the contractor has a rating. */
  avgRating: number | null;
  createdAt: string;
  updatedAt: string;
};

export type ContractorRequest = {
  name: string;
  typeIds: string[];
  contactName?: string;
  phone?: string;
  note?: string;
  /** Update only. */
  isActive?: boolean;
};

export type ContractorQuery = { q?: string; typeId?: string; includeInactive?: boolean; page?: number; pageSize?: number };

export type ContractorPage = { items: Contractor[]; meta: { page: number; pageSize: number; total: number } };

export type ContractorJob = {
  ticketId: string;
  ticketNo: string;
  status: TicketStatus;
  /** The typed name (no id) for an "อื่นๆ" ticket. */
  category: Ref;
  resolvedAt: string | null;
  contractorRating: number | null;
  contractorRatingComment: string | null;
  reporterRating: number | null;
};

export type ContractorJobPage = { items: ContractorJob[]; meta: { page: number; pageSize: number; total: number } };

// ---- Stage 3D (CR-016): S29 dashboard #27, floor plans #30, equipment #29 / #31–#34 ----

/** CR-095: a holiday in the calendar (`GET /repair/holidays`). Weekends are never listed — they are never working days. */
export type Holiday = { day: string; name: string };

/** #27 counts. Same step rules as S11 (BR-F23-1): `inRepair` includes `reworking`; `overdue` = in progress past `expectedDoneOn`. */
export type OverviewCounts = {
  open: number;
  awaitingAssessment: number;
  /** CR-081: started without an expected date (not in `inRepair`). */
  awaitingDate: number;
  inRepair: number;
  reworking: number;
  awaitingRating: number;
  overdue: number;
  reportedToday: number;
  closedToday: number;
  closedLast7Days: number;
  /** Average reporter rating of tickets closed in the last 7 days (one decimal); null without ratings. */
  ratingAvgLast7Days: number | null;
  /** Oldest ticket still waiting for assessment (S29 "เก่าสุด {n} วัน"). */
  oldestAwaitingAssessmentAt: string | null;
  /** Soonest auto close among tickets awaiting rating (S29 "ปิดอัตโนมัติเร็วสุด…"). */
  nextAutoCloseAt: string | null;
};

/** Open tickets per step on a floor (S11 rules; `inRepair` includes reworking, CR-017). */
export type StepCounts = { awaitingAssessment: number; awaitingDate: number; inRepair: number; awaitingRating: number }; // CR-081 awaitingDate

/** `highestPriority` = information only (CR-015), null when `openCount` is 0; `steps` colour the model (CR-017). */
export type OverviewFloor = {
  id: string; name: string; level: number; openCount: number; highestPriority: Priority | null; steps: StepCounts;
  /** Open ฉุกเฉิน tickets — the emergency marker on the model (CR-018). */
  criticalCount: number;
};

/**
 * `hasModel`: the building has floor plans → 3D when it also has a `modelKey`; others show the floor list.
 * `widthM` / `depthM`: footprint of the model (largest floor plan, CR-017); null without a plan.
 * `modelKey`: which procedural 3D shape draws it (CR-027: `b1`, `b2`); null = no shape.
 */
export type OverviewBuilding = {
  id: string; name: string; hasModel: boolean; widthM: number | null; depthM: number | null; modelKey: string | null; floors: OverviewFloor[];
};

/**
 * #27 `site[]` (CR-027, D-126): one box per building frame of the campus map, numbered as the owner's list.
 * Metres from the centre of อาคาร 1 (x east, z south); `rotDeg` clockwise on the map, north up. Position and
 * size are approximate; a block with an active `buildingId` is drawn at that building's plan footprint.
 */
export type SiteBlock = {
  id: string; mapNo: number; name: string; buildingId: string | null;
  x: number; z: number; rotDeg: number; widthM: number; depthM: number; storeys: number;
  /** CR-028: the site view shows one side at a time — 1 ฝั่งสำนักงานใหญ่, 2 ฝั่ง Riverside. */
  side: 1 | 2;
};

export type Overview = {
  counts: OverviewCounts;
  buildings: OverviewBuilding[];
  site: SiteBlock[];
  /** ≤ 5: overdue first, then reworking, then critical / high, oldest first. */
  attention: TicketSummary[];
};

/** Known equipment type keys (the 3D icon); the master may add more — fall back to a generic icon. */
export const ASSET_TYPE_KEYS = ["aircon", "microphone", "speaker", "tv"] as const;
export type AssetTypeKey = (typeof ASSET_TYPE_KEYS)[number];

export type AssetMount = "floor" | "wall" | "ceiling";

/** #29 item. `icon` = lucide icon name. */
export type AssetType = { id: string; key: string; name: string; codePrefix: string; icon: string; mount: AssetMount };

/** A point on a floor plan in metres: origin = plan top-left, x right, z down (front / entrance at z = depth). */
export type PlanPoint = [x: number, z: number];
/** Room outline, closed polygon (last point joins the first). */
export type PlanShape = PlanPoint[];

/** `x` / `z` null = in the room but not placed on the plan yet. `openTickets` = open tickets with this asset. */
export type Asset = {
  id: string;
  code: string;
  name: string;
  type: { id: string; key: string; name: string };
  room: Ref;
  x: number | null;
  z: number | null;
  rotationDeg: number;
  openTickets: number;
};

/** `shape` null when the floor has no plan. The `common_area` room is the rest of the floor (rooms inside it, like ห้องน้ำ, win hit tests). */
export type PlanRoom = {
  id: string;
  name: string;
  areaType: AreaType;
  shape: PlanShape | null;
  openCount: number;
  highestPriority: Priority | null;
};

/** #30. `widthM` / `depthM` null = no plan for this floor (show the list instead). */
export type FloorPlan = {
  floor: { id: string; name: string; level: number };
  building: Ref;
  widthM: number | null;
  depthM: number | null;
  modelUrl: string | null;
  rooms: PlanRoom[];
  assets: Asset[];
};

/**
 * #36 (CR-038) the S03 room picker: #30 without counts (always 0 / null) or equipment, plus the building's 3D
 * shape. `model` null = no 3D shape: the form draws the plan in 2D (also on phones and without WebGL).
 */
export type RoomPlan = Omit<FloorPlan, "assets"> & {
  assets: [];
  model: { key: string; widthM: number; depthM: number; floors: number } | null;
};

/** #31 body. Omit `x` / `z` (or send null) to add without a point (F31 step 5). */
export type CreateAssetRequest = {
  assetTypeId: string;
  code: string;
  name: string;
  roomId: string;
  x?: number | null;
  z?: number | null;
  rotationDeg?: number;
};

/** #32 body: edit or move (the type never changes; omitted `rotationDeg` keeps the current one). */
export type UpdateAssetRequest = Omit<CreateAssetRequest, "assetTypeId">;

// ---- Stage 4: #22 duplicates, #23 follow, #24 hand over (F03, F05) ----

/**
 * #22 query: category, floor and room are required (CR-014: the room replaces the location text);
 * `locationDetail` = the form's extra spot (CR-020) so the server can tell a duplicate from a similar job.
 */
export type DuplicatesQuery = { categoryId: string; floorId: string; roomId: string; locationDetail?: string };

/**
 * An open ticket on the same category + floor + room (BR-F03-1) — #22 (blocking first, then newest)
 * and the #5 409 (blocking only). `blocksReport` (CR-020): `true` = the report is a duplicate of it (no
 * extra spot, or the same spot) → follow or cancel; `false` = another spot in the room, only similar →
 * sending is allowed. `viewerRelation`: `reporter` → own case · `subscriber` → already following.
 */
export type DuplicateTicket = TicketSummary & { subscriberCount: number; blocksReport: boolean };

/** #5 409 `DUPLICATE_FOUND` → `error.details` (CR-009: nothing was created; every ticket has `blocksReport: true`). */
export type DuplicateFoundDetails = { tickets: DuplicateTicket[] };

/** #5 409 `OWN_TICKET_AWAITING_RATING` → `error.details` (BR-F03-4: open that ticket, no new one). */
export type OwnTicketAwaitingRatingDetails = { ticketId: string };

/** #16 / #18 409 `CONTRACTOR_NAME_TAKEN` (CR-023): the contractor that has the name. */
export type ContractorNameTakenDetails = { contractorId: string; isActive: boolean };

/** #23 body: note ≤ 500 and 0–5 photos, both optional → event `subscribed`. */
export type FollowRequest = { note?: string; photoIds: string[] } & WithVideo;

/** #24 body: reason 1–500 (required). */
export type HandoverRequest = { reason: string };

// ---- Stage 5 QR: #25 GET /repair/assets/{code} (F13-B) ----

/**
 * #25: the asset behind a QR / typed code, with its **current** place (BR-F13B-3: a moved asset gives
 * its new room). S03 prefills building, floor, room and category (all editable, BR-F13B-2) and opens on
 * step 2 ปัญหาที่พบ (CR-025). `category` is `null` when the building's type uses none of the asset type's
 * categories (CR-025, BR-F02-8) — the user picks one. `locationDetail` is always `null` (an asset is
 * linked to a room only, CR-014); keep the form's extra spot empty. 404 `ASSET_NOT_FOUND` for an unknown
 * or inactive code. Send `assetCode` = `code` with #5 while the QR banner is kept.
 */
export type AssetLookup = {
  code: string;
  name: string;
  category: Ref | null;
  building: Ref;
  floor: Ref;
  room: Ref;
  locationDetail: string | null;
};

// ---- errors (04-api-contract.md "Error codes") ----

export type RepairErrorCode =
  | "UNAUTHENTICATED"
  // CR-065 (#39–#43)
  | "TRANSFER_PENDING" | "TRANSFER_NOT_PENDING" | "TRANSFER_TARGET_INVALID" | "NOT_TRANSFER_TARGET" | "NOT_TRANSFER_SENDER" | "ALREADY_ADMIN_OWNER"
  /** CR-066: #12 while the send-back switch is off. */
  | "SEND_BACK_DISABLED"
  | "VALIDATION_FAILED"
  | "FORBIDDEN"
  | "TICKET_NOT_FOUND"
  | "PHOTO_NOT_FOUND"
  | "PHOTO_TYPE_NOT_ALLOWED"
  | "PHOTO_TOO_LARGE"
  | "PHOTO_STORAGE_FAILED" // CR-098
  | "VIDEO_TYPE_NOT_ALLOWED" | "VIDEO_TOO_LARGE" | "VIDEO_TOO_LONG" | "VIDEO_STORAGE_FAILED" | "VIDEO_NOT_FOUND" // CR-099
  | "MASTER_DATA_CHANGED"
  | "CATEGORY_NOT_FOR_BUILDING" // CR-025
  | "TEAM_HANDLED_NOT_ALLOWED"
  | "DUPLICATE_FOUND"
  | "OWN_TICKET_AWAITING_RATING"
  | "CONTRACTOR_NAME_TAKEN"
  | "NOT_TECHNICIAN"
  | "NOT_ADMIN_OWNER" // CR-083
  | "NOT_REPORTER"
  | "TICKET_CLOSED"
  | "INVALID_STATE"
  | "ASSESSMENT_REQUIRED"
  | "REPAIRER_REQUIRED" // CR-064
  | "DATE_REQUIRED" // CR-072
  | "CONTRACTOR_NOT_FOUND"
  | "ASSIGNEE_INVALID"
  | "CONTRACTOR_TYPE_NOT_FOUND"
  | "ALREADY_FOLLOWING"
  | "NOT_TEAM_HANDLED"
  /** CR-079: #44 on a ticket that is no longer an open team job. */
  | "NOT_TEAM_WORKING"
  | "ASSET_NOT_FOUND"
  | "QR_INVALID" // CR-094 #65
  | "QR_SCAN_DISABLED" // CR-097 #65: settings turned สแกน QR off
  | "ASSET_CODE_TAKEN"
  | "ASSET_CODE_LOCKED"
  | "POINT_OUTSIDE_ROOM"
  | "FLOOR_NOT_FOUND"
  | "NETWORK";

/** Field codes in `VALIDATION_FAILED.fields`. */
export type FieldCode = "REQUIRED" | "TOO_LONG" | "MIN_ITEMS" | "MAX_ITEMS" | "INVALID" | "PAST" | "NOT_ALLOWED" | "UNCHANGED" | "DATE_REQUIRED"; // CR-072: DATE_REQUIRED

// ---- CR-074: แดชบอร์ด (GET /repair/dashboard) ----

/** CR-091: + `custom` (with from / to) and `month` with any `month` (YYYY-MM). */
export type DashboardPeriod = import("@/lib/dashboard-period").DashboardPeriodKey;
/** Query of #44: '' / undefined = all. CR-096: `adminId` = the job's Admin ผู้ดูแล; `workBy`: 'in_house' · 'outside' (contractor / CPO). CR-076 `source`: 'technician' · 'team' (team-handled, F04). */
export type DashboardSource = "technician" | "team";
export type DashboardWorkBy = "in_house" | "outside";
export type DashboardQuery = { period?: DashboardPeriod; month?: string; from?: string; to?: string; buildingId?: string; floorId?: string; categoryId?: string; adminId?: string; workBy?: DashboardWorkBy; source?: DashboardSource };
export type DashboardRank = { count: number; share: number };
export type DashboardWatchItem = {
  id: string; ticketNo: string; title: string;
  category: { name: string; icon: string } | null;
  building: string; floor: string; room: string | null;
  priority: Priority;
  /** CR-076: SLA = the expected date the technician set (YYYY-MM-DD). */
  expectedDoneOn: string;
  status: "overdue" | "soon";
  /** Days after the due date: ≥ 1 overdue, 0 due today, −1 due tomorrow. */
  daysLate: number;
  responsible: { name: string; kind: "in_house" | "outside" | "none" };
};
export type SlaDashboard = {
  generatedAt: string;
  /** Bangkok today (YYYY-MM-DD). */
  today: string;
  /** CR-091 `month`: the month shown (YYYY-MM) when the period is a month, else null. */
  period: { key: DashboardPeriod; from: string; to: string; label: string; month: string | null };
  /** CR-076: may open settings อีเมลแจ้งเตือน (the SLA e-mail conditions). */
  canSeeEmailRules: boolean;
  kpis: {
    /** Reported in the period / in the window of the same length before it. */
    reported: number; reportedPrev: number;
    /** CR-076: team-handled records among `reported`. */
    teamHandled: number;
    /** CR-076: เริ่มดำเนินการภายใน 24 ชม. of the report; average hours to start. */
    response: { met: number; measured: number; averageHours: number | null };
    /** CR-096: reported in the period and not closed now. */
    open: number; oldestOpenDays: number | null;
    /** Not ซ่อมเสร็จ and past the expected date (SLA). */
    overdueOpen: number;
    /** CR-096 เลื่อนแผน: open tickets whose expected date was moved at least once. */
    rescheduledOpen: number;
    /** Reported in the period and closed. */
    closed: number; autoClosed: number;
    /** CR-096 เลื่อนแผน: closed tickets whose expected date was moved at least once. */
    rescheduledClosed: number;
    /** ปิดงานตามแผน: ซ่อมเสร็จ on or before the expected date. */
    resolution: { met: number; measured: number };
  };
  /** Last 6 months (YYYY-MM), tickets reported that month and how many of them are closed. */
  trend: { month: string; reported: number; closed: number }[];
  /** `teamWorking` (owner 2026-12-11): open team jobs (CR-079 `team_working`), part of the open total. */
  steps: { awaitingAssessment: number; awaitingDate: number; inRepair: number; reworking: number; teamWorking: number; awaitingRating: number; oldestAwaitingAssessmentAt: string | null; nextAutoCloseAt: string | null };
  /** Open tickets by age: 0–1 · 2–3 · 4–7 · 8–15 · > 15 days. */
  aging: { label: string; count: number }[];
  /** Overdue first (most days late, then priority), then due today / tomorrow; at most 50. */
  watch: { overdue: number; soon: number; items: DashboardWatchItem[] };
  rating: { average: number | null; distribution: { stars: number; count: number }[]; rated: number; closed: number };
  /** CR-076, reported in the period: zones (building · floor) with their top room, categories with their top symptom, symptoms. */
  breakdown: {
    zones: (DashboardRank & { building: string; floor: string; topRoom: { name: string; count: number } | null })[];
    categories: (DashboardRank & { name: string; icon: string | null; topSymptom: { name: string; count: number } | null })[];
    symptoms: (DashboardRank & { name: string; category: string })[];
  };
  insights: {
    topCategory: { name: string; count: number; share: number } | null; topPlace: { name: string; count: number } | null;
    topZone: { name: string; count: number } | null; topSymptom: { name: string; category: string; count: number } | null;
  };
  filters: {
    buildings: { id: string; name: string }[];
    floors: { id: string; name: string; buildingId: string }[];
    categories: { id: string; name: string }[];
    /** CR-096: every Admin (the ผู้รับผิดชอบ filter = Admin ผู้ดูแล). */
    admins: { id: string; name: string }[];
  };
};
