# ระบบแจ้งซ่อม — API contract

Status: APPROVED (2026-10-14) · CR-005 applied 2026-10-15 · CR-008 applied 2026-10-16 · CR-014 applied 2026-10-19 · CR-015, CR-016 applied 2026-10-19 · CR-020 applied 2026-10-24 · CR-024 applied 2026-10-26 (no `executive`, no notification endpoints) · CR-025 / CR-026 applied 2026-10-27 · CR-065 applied 2026-12-01 (โยกงาน #39–#43, #6 / #7 / #8 extended) · CR-079 applied 2026-12-09 (team job open → close later: `team_working`, #5 `teamHandled.mode`, #44) · CR-084 applied 2026-12-10 (#43a take, `Room.isOther`, #5 typed spot)

<!-- Written by Claude in /stage-plan (2026-10-14). Single source for backend DTOs and frontend types.ts.
     Conventions (envelope, errors, dates, pagination): docs/shared/architecture.md
     Changes after approval → CR. -->

## Conventions used here (from architecture.md)

- Success `{ "data": … }`, lists add `"meta": { "page", "pageSize", "total" }`. Error `{ "error": { "code", "message", "fields" } }`.
- `camelCase` JSON, RFC 3339 UTC times (examples: `2026-10-14T03:15:00Z` = 14 ต.ค. 2569 10:15 น.), list query `page`, `pageSize` (default 20, max 100), `q`, `sort`.
- IDs are UUID strings (D-021). `ticketNo` is the human number (`RP-2569-000142`) and is display-only.
- Field validation errors: `400 VALIDATION_FAILED` with `fields: { "<field>": "<FIELD_CODE>" }`. Field codes: `REQUIRED`, `TOO_LONG`, `MIN_ITEMS`, `MAX_ITEMS`, `INVALID`, `PAST` (a date before today, CR-005). The FE maps `field + code` to the message in the screen spec.
- Every endpoint needs a session (`401 UNAUTHENTICATED` otherwise, handled by `lib/http.ts` → S01 `?reason=expired`). Approved AOK GET routes and `/api/v1/me` require server-only `X-Bambam-Api-Key` plus `X-Bambam-Sso-Id-Token` / `X-Bambam-Sso-Access-Token`, obtained by the local server directly from SSO and verified by the data API. Permissions/visibility follow the signed-in person, never the legacy configured user. Business writes return `403 AOK_READ_ONLY`; rejected keys return `401 AOK_CREDENTIAL_REJECTED`, absent/expired sessions return `401 UNAUTHENTICATED`. Local `is_aok=true` forwards approved reads without a local DB. There are no keyed auth POST exceptions: local SSO exchange/logout use the provider directly; see shared architecture and `deploy/AOK.md`. (CR-086)
- Roles: `employee`, `housekeeper_lead`, `security_lead`, `technician`, `admin` ~~, `executive`~~ (CR-024). "all" = every role. Permission checks are in the service layer; the FE never decides permissions (it renders `allowedActions`).

## Endpoints

| # | Method | Path | Purpose | Roles | Stage |
|---|---|---|---|---|---|
| P1 | GET | `/api/v1/me` | current user, role (platform) | all | 0 |
| P2 | GET | `/api/v1/dev/demo-users` | demo user per role for the role switcher (platform, dev/UAT only) | all | 0 |
| P3 | POST | `/api/v1/dev/role-switch` | switch session to a demo user (platform, dev/UAT only) | all | 0 |
| 1 | GET | `/api/v1/repair/categories` | categories with symptoms + priorities (S03, CR-008) + `isOther`, ~~`areaTypes`~~ (CR-014) + `buildingTypeIds` (CR-025) | all | 1 (CR-014: 2M, CR-025: 4P) |
| 2 | GET | `/api/v1/repair/buildings` | buildings with floors (S03, S09, S11, S12) + rooms per floor (CR-014) + `buildingType` (CR-025) | all | 1 (CR-014: 2M, CR-025: 4P) |
| 3 | POST | `/api/v1/repair/photos` | upload one photo (S03, S08, S10, S04) | all | 1 |
| 4 | GET | `/api/v1/repair/photos/{id}` | photo file (`?size=thumb\|full`) | all (who can see the ticket / the uploader) | 1 |
| 5 | POST | `/api/v1/repair/tickets` | create ticket → `in_progress`, waiting for assessment (CR-005); priority set by the system (CR-008) | all (team handled: leads) | 1 (team: 4) |
| 6 | GET | `/api/v1/repair/tickets` | list tickets (`scope=mine\|all`, `status`, `step`, filters) | mine: all · all: technician, admin (CR-005, CR-024) | 1 |
| 35 | GET | `/api/v1/repair/tickets/mine` | S06 table: one page of slim rows (CR-019) | all (own tickets only) | 3U (CR-019) |
| 7 | GET | `/api/v1/repair/tickets/counts` | counts per status / step | mine: all · all: technician, admin (CR-024) | 1 |
| 8 | GET | `/api/v1/repair/tickets/{id}` | ticket detail + timeline + allowed actions | who can see it (BR-F06-1) | 1 |
| 9 | POST | `/api/v1/repair/tickets/{id}/assess` | set / change the expected finish date + who does the work (CR-005, CR-006) + optional reason for a change (CR-008); (CR-072) the first call may send `expectedDoneOn: null` + `undatedReason` (1–200, required) to start without a date — the next call must give a date (400 `expectedDoneOn: DATE_REQUIRED`), a dated job never goes back (`REQUIRED`) | technician | 2 |
| 10 | POST | `/api/v1/repair/tickets/{id}/resolve` | result + photos (+ contractor rating) → `resolved` (CR-005, CR-006) | technician | 2 |
| 11 | POST | `/api/v1/repair/tickets/{id}/confirm` | reporter rates 1–5 (required) → `closed` (CR-005) | reporter | 2 |
| 12 | POST | `/api/v1/repair/tickets/{id}/send-back` | reporter sends the work back → reworking (CR-005) | reporter | 2 |
| 13 | GET | `/api/v1/repair/contractor-types` | contractor types (F24) | technician, admin (CR-024) | 2 |
| 14 | POST | `/api/v1/repair/contractor-types` | add a type (existing name → that type) | technician | 2 |
| 15 | GET | `/api/v1/repair/contractors` | contractors with job count + average score | technician, admin (CR-024) | 2 |
| 16 | POST | `/api/v1/repair/contractors` | add a contractor | technician | 2 |
| 17 | GET | `/api/v1/repair/contractors/{id}` | one contractor | technician, admin (CR-024) | 2 |
| 18 | PUT | `/api/v1/repair/contractors/{id}` | edit / deactivate a contractor | technician | 2 |
| 19 | GET | `/api/v1/repair/contractors/{id}/jobs` | job history with scores (S18) | technician, admin (CR-024) | 2 |
| ~~20~~ | ~~PATCH~~ | ~~`/api/v1/repair/tickets/{id}/priority`~~ | ~~change priority~~ — **removed (CR-015)**: priority is policy only, never changed after creation | — | — |
| 21 | POST | `/api/v1/repair/tickets/{id}/close` | admin closes any open ticket | admin | 3 |
| 22 | GET | `/api/v1/repair/tickets/duplicates` | open tickets on the same floor + category + room (S04, CR-014) | all | 4 |
| 23 | POST | `/api/v1/repair/tickets/{id}/follow` | follow an existing case with note + photos | all | 4 |
| 24 | POST | `/api/v1/repair/tickets/{id}/handover` | team-handled ticket → back to the technician (`in_progress`, CR-005); (CR-079) also an open team job (`team_working`) | lead who recorded it, admin | 4 |
| 44 | POST | `/api/v1/repair/tickets/{id}/team-close` | (CR-079) close an open team job: what the team did + after photos → `closed` / `team_handled` | lead who opened it, admin | 4 |
| 25 | GET | `/api/v1/repair/assets/{code}` | asset lookup for QR / manual code | all | 5 |
| 26 | GET | `/api/v1/repair/home` | Home widgets per role (S02) | all | 6 |
| ~~P4~~ | ~~GET~~ | ~~`/api/v1/notifications`~~ | ~~my notifications, newest first (platform)~~ | ~~all~~ | ~~6~~ removed — no notifications (CR-024) |
| ~~P5~~ | ~~GET~~ | ~~`/api/v1/notifications/unread-count`~~ | ~~bell count (platform)~~ | ~~all~~ | ~~6~~ removed — no notifications (CR-024) |
| ~~P6~~ | ~~POST~~ | ~~`/api/v1/notifications/{id}/read`~~ | ~~mark one read (platform)~~ | ~~all~~ | ~~6~~ removed — no notifications (CR-024) |
| ~~P7~~ | ~~POST~~ | ~~`/api/v1/notifications/read-all`~~ | ~~mark all read (platform)~~ | ~~all~~ | ~~6~~ removed — no notifications (CR-024) |
| 27 | GET | `/api/v1/repair/admin/overview` | S29 dashboard (admin Home, CR-024): key numbers, buildings → floors with open counts, attention list (CR-016 replaces the CR-008 S27 shape) | admin (CR-024) | 3D (CR-016) |
| 29 | GET | `/api/v1/repair/asset-types` | equipment types for the palette (CR-016) | admin (+ super_admin) (CR-024) | 3D |
| 30 | GET | `/api/v1/repair/floors/{id}/plan` | floor plan: size, rooms with outlines + open counts, active assets (CR-016) | admin (+ super_admin) (CR-024) | 3D |
| 31 | POST | `/api/v1/repair/assets` | add an asset to a room (CR-016) | admin (+ super_admin) | 3D |
| 32 | PUT | `/api/v1/repair/assets/{id}` | edit code / name, move (room + position) (CR-016) | admin (+ super_admin) | 3D |
| 33 | POST | `/api/v1/repair/assets/{id}/deactivate` | remove = deactivate (CR-016) | admin (+ super_admin) | 3D |
| 34 | GET | `/api/v1/repair/assets/suggest-code?assetTypeId=&floorId=` | next free code for the add dialog (CR-016) | admin (+ super_admin) | 3D |
| 36 | GET | `/api/v1/repair/floors/{id}/room-plan` | S03 room picker + S07 plan of the reported room (CR-045): room outlines + the building's 3D shape, no counts / equipment (CR-038) | `repair.ticket.report`, `repair.ticket.team_handle` or `repair.ticket.view_all` (CR-045) | CR-038 |
| 28 | GET | `/api/v1/repair/me/recent-places` | the caller's last 3 distinct places (building · floor · room · location detail) for "ที่เคยแจ้ง" (S03, CR-008, CR-014) | all | 2R (CR-014: 2M) |
| 39 | GET | `/api/v1/repair/admins` | Admins a ticket can be moved to, with the categories each looks after (CR-065) | `repair.ticket.transfer` | CR-065 |
| 40 | POST | `/api/v1/repair/tickets/{id}/transfer` | move the job to another Admin → waits for them (CR-065) | `repair.ticket.transfer` | CR-065 |
| 41 | POST | `/api/v1/repair/tickets/{id}/transfer/accept` | the receiving Admin accepts → becomes the owner Admin (CR-065) | the transfer's receiver | CR-065 |
| 42 | POST | `/api/v1/repair/tickets/{id}/transfer/decline` | the receiving Admin declines with a reason (CR-065) | the transfer's receiver | CR-065 |
| 43 | POST | `/api/v1/repair/tickets/{id}/transfer/cancel` | the sender cancels while it waits (CR-065) | the transfer's sender | CR-065 |
| 43a | POST | `/api/v1/repair/tickets/{id}/transfer/take` | โยกงานมาที่ตัวเอง: the caller is the Admin ผู้ดูแล at once (CR-084) | `repair.ticket.transfer` | CR-084 |

S12's floor ticket list reuses #6 (`scope=all&floorId=…&status=in_progress,resolved`).

**Removed by CR-005** (one in-house technician, no queue): my-work, technician queue, claim, give-back, start (reserved job), admin queue categories / queue / position. Error codes `TICKET_ALREADY_CLAIMED`, `TECHNICIAN_BUSY`, `RESERVED_TICKET_WAITING`, `NOT_IN_CATEGORY`, `NOT_HOLDER`, `NOT_RESERVED_FOR_YOU`, `QUEUE_CHANGED`, `TICKET_RESERVED` are gone. Endpoints 9–21 were renumbered.

---

## Shared objects

### `Ref`
```json
{ "id": "6f1c2a90-4d1e-4b7a-9c55-0e2b7f3a1d01", "name": "ระบบปรับอากาศ" }
```

### `PersonRef`
```json
{ "id": "a3d9e2b4-1f6c-4e8a-b2d7-5c9f0e1a2b33", "name": "วรรณา สุขประเสริฐ", "department": "ฝ่ายบัญชี" }
```

### `Photo`
```json
{ "id": "c7e4b1d2-8a3f-4c6e-9d10-2b5a7f8e9c44", "thumbUrl": "/api/v1/repair/photos/c7e4b1d2-8a3f-4c6e-9d10-2b5a7f8e9c44?size=thumb", "url": "/api/v1/repair/photos/c7e4b1d2-8a3f-4c6e-9d10-2b5a7f8e9c44?size=full" }
```

### `Video` (CR-099)
```json
{ "id": "5b2e…", "url": "/api/v1/repair/videos/5b2e…", "durationSec": 12.3, "sizeBytes": 8123456 }
```
`TicketDetail.video` (the report's clip), `TicketDetail.result.video` and `TimelineEvent.video` (the clip sent with that step) — `null` when none. (CR-099)

### `TicketSummary` (lists, cards) (CR-005)
```json
{
  "id": "0b9c6a1e-5f3d-4c1a-9a51-2f7e8d1c4a10",
  "ticketNo": "RP-2569-000142",
  "status": "resolved",
  "step": "awaiting_rating",
  "closedReason": null,
  "priority": "high",
  "category": { "id": "6f1c2a90-4d1e-4b7a-9c55-0e2b7f3a1d01", "name": "ระบบปรับอากาศ", "icon": "snowflake" },
  "categoryOther": null,
  "symptoms": [ { "id": "11a0…", "name": "แอร์ไม่เย็น" }, { "id": "11a1…", "name": "มีน้ำหยด" } ],
  "symptomOther": null,
  "prioritySource": "symptom",
  "building": { "id": "b1…", "name": "อาคารหลัก" },
  "floor": { "id": "f5…", "name": "5" },
  "room": { "id": "r5b…", "name": "ห้องประชุม 5B" },
  "locationDetail": "ฝั่งหน้าต่าง",
  "thumbUrl": "/api/v1/repair/photos/c7e4…?size=thumb",
  "reporter": { "id": "a3d9…", "name": "วรรณา สุขประเสริฐ", "department": "ฝ่ายบัญชี" },
  "technician": { "id": "d2e8…", "name": "ธนากร พึ่งบุญ", "department": "ฝ่ายอาคารสถานที่" },
  "viewerRelation": "reporter",
  "awaitingMyConfirmation": true,
  "expectedDoneOn": "2026-10-15",
  "workBy": "contractor",
  "contractor": null,
  "contractorTypes": ["แอร์"],
  "autoCloseAt": "2026-10-17T02:10:00Z",
  "sendBackCount": 0,
  "rating": null,
  "createdAt": "2026-10-13T09:10:00Z",
  "assessedAt": "2026-10-13T10:00:00Z",
  "resolvedAt": "2026-10-14T02:10:00Z",
  "closedAt": null,
  "updatedAt": "2026-10-14T02:10:00Z"
}
```

- `status`: `in_progress` · (CR-079) `team_working` (a team job opened to close later — never at the technician) · `resolved` · `closed` (`new` removed by CR-005). `closedReason`: `confirmed` · `auto_closed` · `team_handled` · `admin_closed` · `null`.
- `step` (derived, CR-005): (CR-079) `team_working` (= status `team_working`) · `awaiting_assessment` (in progress, no expected date; CR-072: no `workBy` — nobody started it) · (CR-081) `awaiting_date` (in progress, `workBy` set, no expected date — started undated, CR-072; UI รอประเมินงาน) · `in_repair` (dated) · `reworking` (in progress after a send back) · `awaiting_rating` (resolved) · `closed`. Lists, badges and the tracker use `step`.
- `priority`: `critical` · `high` · `medium` · `low`.
- `prioritySource` (CR-008): `symptom` (highest priority of the picked symptoms) · `category` (only "อื่นๆ" symptom → the category's default) · `default` (category "อื่นๆ" → `medium`) · `admin` (removed, CR-015) · `reporter` (tickets created before CR-008).
- `category` is `null` and `categoryOther` holds the typed category when the reporter picked "อื่นๆ" (CR-008); `symptomOther` = the typed symptom (with or without listed symptoms). Titles join the symptom names, then `symptomOther`.
- (CR-014) New tickets always have `category`; `categoryOther` is the optional typed name under the `isOther` category (shown as `อื่น ๆ · {categoryOther}`). `category: null` remains only on tickets created before CR-014.
- (CR-014) `room`: the picked room (`Ref`); `null` only on tickets created before CR-014. `locationDetail` is now the optional extra spot (`บอกจุดเพิ่มเติม`). Location line: `{building} ชั้น {floor} · {room}` (+ ` · {locationDetail}` when set); old tickets keep `ชั้น {floor} · {locationDetail}`.
- `viewerRelation`: `reporter` · `subscriber` · `technician` (any technician, CR-005) · `none` (admin viewing; CR-024).
- `floor.name` is the display name of the floor ("5"); the FE renders `{building} ชั้น {floor}`.
- `technician`: who assessed / resolved it (`null` before the assessment).
- `expectedDoneOn`: `YYYY-MM-DD` (Asia/Bangkok) from the assessment, else `null`.
- `workBy` (`in_house` · `contractor` · `null` until assessed, CR-006). `contractor` (`Ref`) is sent to technician / admin only (CR-024); others get `null` and see `contractorTypes` (BR-F24-4).
- (CR-065) `pendingTransfer` — **staff only** (`repair.ticket.view_all`; `null` for others and when nothing waits): `{ "id": "…", "from": PersonRef, "to": PersonRef, "reason": "…", "at": "RFC 3339" }`. S11 shows `โยกจาก {from}` on the `รอคุณรับ` tab and the chip `รอ {to} รับ` elsewhere.

### `TicketDetail` = `TicketSummary` +
```json
{
  "details": "น้ำหยดใส่โต๊ะประชุม เริ่มตั้งแต่เช้า แอร์เปิดแล้วลมไม่เย็น",
  "photos": [ { "id": "c7e4…", "thumbUrl": "…", "url": "…" } ],
  "asset": { "code": "AC-05-012", "name": "เครื่องปรับอากาศ ห้องประชุม 5B" },
  "subscriberCount": 2,
  "result": {
    "note": "ล้างแผงคอยล์เย็น เปลี่ยนท่อน้ำทิ้งที่อุดตัน ทดสอบเปิด 30 นาที เย็นปกติ ไม่มีน้ำหยด",
    "photos": [ { "id": "e1…", "thumbUrl": "…", "url": "…" } ],
    "by": { "id": "d2e8…", "name": "ธนากร พึ่งบุญ", "department": "ฝ่ายอาคารสถานที่" },
    "at": "2026-10-14T02:10:00Z",
    "contractorRating": null,
    "contractorRatingComment": null,
    "cost": { "type": "capex", "budget": 12500.5, "poNo": "4500012345" }
  },
  "ratingComment": null,
  "timeline": [ "TimelineEvent", "…newest first" ],
  "allowedActions": ["confirm", "send_back"],
  "blockedActions": {}
}
```

- `asset`, `result` may be `null`. `result` is the latest resolution; earlier ones stay in the timeline (`resolved` events with their photos). `contractorRating` / `contractorRatingComment` are staff-only (`null` for others).
- (CR-062) `result.cost` = `{ "type": "ga" | "capex" | "none", "budget": number | null, "poNo": string | null }` — **staff only** (`repair.ticket.view_all` or `repair.ticket.work`; `null` for others and for results recorded before CR-062). `budget` in baht for `ga` / `capex`; `poNo` (เลขที่ PO) for `capex`.
- `allowedActions` values: `assess` · `resolve` (technician, `in_progress`) · `confirm` · `send_back` (reporter, `resolved`) · later: `handover` · `close` (CR-015: no `change_priority`) · (CR-059) `update_progress` (caller has `repair.ticket.update_progress`, ticket `in_progress` with an expected date = steps `in_repair` / `reworking`) → #37 · (CR-064) `change_repairer` (technician, `in_progress` with an expected date and `workBy`) → #38; `resolve` is left out while `workBy` is `cpo`. · (CR-065, caller has `repair.ticket.transfer`) `transfer` (open ticket, nothing pending) → #40 · `accept_transfer` / `decline_transfer` (caller = the pending transfer's receiver) → #41 / #42 · `cancel_transfer` (caller = its sender) → #43 · (CR-084) `take_transfer` (with `transfer`, unless the caller already is the only Admin ผู้ดูแล) → #43a.
- (CR-065) `TicketDetail` adds, **staff only** (`null` for others): `pendingTransfer` (as `TicketSummary`) and `ownerAdmin` = `{ "kind": "owner" | "category" | "all", "admins": [PersonRef] }` — `owner` = the Admin who accepted a transfer (one entry) · `category` = the category's Admins · `all` = nobody set (`admins: []`). S07 fact `Admin ผู้ดูแล`.
- (CR-083) `blockedActions.assess = "NOT_ADMIN_OWNER"` (no `assess` / `change_repairer` / `resolve` in `allowedActions`) while the job is `in_progress` and the caller (holding `repair.ticket.work`) is not its Admin ผู้ดูแล: the owner Admin, else one of the category's Admins. Superadmin and a job with `ownerAdmin.kind = all` (nobody set) are never blocked. #9 assess / #10 resolve / #38 repairer answer 403 `NOT_ADMIN_OWNER`. #6 rows (`scope=all`, `view_all`) carry `ownerAdmin` too (S11 column).
- `blockedActions`: `{ "resolve": "ASSESSMENT_REQUIRED" }` while the technician has not assessed yet (no `workBy`) → disabled "บันทึกผลซ่อม" + helper. (CR-072) `{ "resolve": "DATE_REQUIRED" }` while started without a date (`workBy` set, `expectedDoneOn` null): only `assess` is allowed until the date is set; #10 / #37 / #38 answer 409 `DATE_REQUIRED`. The `assessed` event then has `data.expectedDoneOn: null` + `data.undatedReason`. (CR-064) `{ "resolve": "REPAIRER_REQUIRED" }` while `workBy` is `cpo` (จัดหาผ่าน CPO) → S07 shows ระบุผู้ซ่อม instead.

### `TimelineEvent`
```json
{
  "id": "9a7f…",
  "type": "assessed",
  "actor": { "id": "d2e8…", "name": "ธนากร พึ่งบุญ", "department": "ฝ่ายอาคารสถานที่" },
  "at": "2026-10-14T03:20:00Z",
  "note": null,
  "photos": [],
  "data": { "expectedDoneOn": "2026-10-15" }
}
```

`type` → S07 label: `created` · `subscribed` · `assessed` / `assessment_changed` (`data.expectedDoneOn`, `data.workBy`) · `resolved` (`note` = result, photos = result photos) · `sent_back` (`note` = reason, photos) · `confirmed` (`data.rating`, `note` = comment) · `auto_closed` · `team_handled` · `handed_over` · `admin_closed`  (CR-015: no `priority_changed`; existing rows, if any, stay readable) · (CR-059) `progress_updated` (`note` = the message, photos = its photos; every viewer) · (CR-064) `repairer_changed` (`data.fromRepairer` / `data.toRepairer` = `{ workBy, contractor?: Ref, assignee?: Ref }` with names at the time; `note` = optional reason; `contractor` stripped for viewers without `repair.ticket.view_all`). (CR-064) An `assessment_changed` that also changed the repairer has `data.repairerChanged: true` and is followed (1 ms later) by its `repairer_changed`. (CR-065) Transfer events, **staff only** (Admin + technician; left out for everyone else): `transfer_requested` (`data.transferId`, `data.from` / `data.to` = `PersonRef`, `note` = reason) · `transfer_accepted` (`data.transferId`, `data.to`) · `transfer_declined` (`data.transferId`, `data.from` = sender, `note` = reason) · `transfer_cancelled` (`data.transferId`, `data.to`, `data.auto: true` and no actor when the ticket was closed).

---

## Platform (Stage 0 / 7) — owned by `internal/platform`, listed so `types.ts` matches

### P1 GET /api/v1/me
```json
{ "data": {
  "id": "a3d9e2b4-1f6c-4e8a-b2d7-5c9f0e1a2b33", "employeeCode": "600123", "name": "วรรณา สุขประเสริฐ",
  "position": "พนักงานบัญชีอาวุโส", "department": "ฝ่ายบัญชี", "division": "แผนกบัญชีทั่วไป", "email": "wanna.s@example.co.th",
  "role": "employee", "technicianCategories": [], "isDemoUser": false, "environment": "UAT"
} }
```
`technicianCategories`: `Ref[]` (technicians only). `environment`: `DEV` · `UAT` · `null` in production.

### P2 GET /api/v1/dev/demo-users
```json
{ "data": [ { "role": "employee", "name": "วรรณา สุขประเสริฐ" }, { "role": "technician", "name": "ธนากร พึ่งบุญ" } ] }
```
Not registered in production (404).

### P3 POST /api/v1/dev/role-switch
Request `{ "role": "technician" }` → 200 `{ "data": <P1 me> }` and a new session cookie. Errors: 400 `VALIDATION_FAILED` (`role: INVALID`).

---

## Stage 1 — report and view

### 1. GET /api/v1/repair/categories
```json
{ "data": [
  { "id": "6f1c2a90-…", "name": "ระบบปรับอากาศ", "icon": "snowflake",
    "defaultPriority": "medium", "isOther": false, "buildingTypeIds": ["bt-office…"],
    "symptoms": [ { "id": "11a0…", "name": "แอร์ไม่เย็น", "priority": "medium" }, { "id": "11a1…", "name": "มีน้ำหยด", "priority": "high" }, { "id": "11a2…", "name": "มีเสียงดัง", "priority": "medium" } ] }
] }
```
`icon` = lucide icon name (FE falls back to `wrench`). Only active categories/symptoms. `defaultPriority` and symptom `priority` (CR-008) are set by the admin in settings S22; the FE shows them next to each symptom and explains the resulting priority.
(CR-014) `isOther`: exactly one category (`อื่น ๆ`) is `true`; only it accepts `categoryOther` in #5; listed last. ~~`areaTypes`: room area types where this category's problems usually happen — S03 lists matching rooms first (a hint, never a filter).~~ (removed by CR-025) Room area types (still on rooms in #2): `meeting_room` · `restroom` · `office` · `pantry` · `common_area` · `parking` · `other`. (CR-025) `buildingTypeIds`: building types this category is used in (≥ 1; **empty for the `isOther` category = every type**). S03 shows only categories whose list contains the chosen building's `buildingType.id` (plus `อื่น ๆ`). The master is loaded from `attachments/REPAIR-CATEGORY-SYMPTOM-MASTER.md` by migration; the list items `อื่นๆ` / `อื่นๆ โปรดระบุ` are not symptom rows (they are `symptomOther`).

### 2. GET /api/v1/repair/buildings
```json
{ "data": [
  { "id": "b1…", "name": "อาคารหลัก", "floors": [ { "id": "f1…", "name": "1", "level": 1, "rooms": [] },
    { "id": "f5…", "name": "5", "level": 5, "rooms": [ { "id": "r5b…", "name": "ห้องประชุม 5B", "areaType": "meeting_room" }, { "id": "r5c…", "name": "พื้นที่ส่วนกลางชั้น 5", "areaType": "common_area" } ] } ] },
  { "id": "b2…", "name": "อาคารด้านหลัง", "floors": [ { "id": "f8…", "name": "1", "level": 1 }, { "id": "f9…", "name": "2", "level": 2 } ] }
] }
```
Floors ordered by `level` (bottom first). S12 builds the model from this list.
(CR-025) Each building + `"buildingType": { "id": "bt…", "name": "อาคารสำนักงาน" }` (always set; `platform.building_types`).
(CR-014) `rooms`: active rooms of the floor (`platform.rooms`), ordered by `sort_order`; every floor has a `common_area` room `พื้นที่ส่วนกลางชั้น {floor}`. A floor with no active room is not offered in S03. (CR-084) A room may carry `"isOther": true` (left out otherwise): the reporter types the place — S03 picks it with its floor when it is the floor's only room (พื้นที่ภายนอกอาคาร → `อื่น ๆ`) and #5 then requires `locationDetail` (`VALIDATION_FAILED` `locationDetail: REQUIRED`, `กรุณาระบุจุดที่เกิด`).

### 3. POST /api/v1/repair/photos
`multipart/form-data`, field `file`. Image types only (`image/jpeg`, `image/png`, `image/webp`, `image/heic`); max 10 MB (D-022). The FE resizes before upload (long edge 1920px, JPEG ~~0.85~~ quality **0.25**, CR-026). (CR-026 A1) The FE calls #3 only when the user submits a form (S03 / S04 / S08 / S10), right before the action that attaches the ids; the action attaches them in its transaction, so a failed action leaves only unattached uploads (24 h purge).
Response 201 `{ "data": <Photo> }`. An uploaded photo that is not attached to anything within 24 h is deleted.

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `PHOTO_TYPE_NOT_ALLOWED` | not an allowed image type | รองรับเฉพาะไฟล์รูปภาพ |
| 400 | `PHOTO_TOO_LARGE` | over the limit | รูปนี้ใหญ่เกิน 10 MB |
| 500 | `PHOTO_STORAGE_FAILED` | CPAC BOX did not take or serve the file (CR-098) | บันทึกรูปไม่สำเร็จ ลองใหม่อีกครั้ง |

### 4. GET /api/v1/repair/photos/{id}?size=thumb|full
Returns the image bytes (`Cache-Control: private, max-age=86400`). 403 `FORBIDDEN` when the viewer cannot see the ticket (or is not the uploader of an unattached photo); 404 `PHOTO_NOT_FOUND`.

### 66. POST /api/v1/repair/videos (CR-099)
`multipart/form-data`, field `file`: one clip, MP4 / MOV / M4V (ISO-BMFF), max **50 MB**, max **20 s** — the server reads the length from the file (`mvhd`) and accepts up to 20.5 s (phones label that 0:20). Sent like photos: only when the form is submitted, then attached by the action with `videoId` (one clip per submission); not attached within 24 h → deleted. Stored like photos (`FILE_STORAGE`, CR-098).
Response 201 `{ "data": <Video> }`.

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `VIDEO_TYPE_NOT_ALLOWED` | not MP4 / MOV, or no readable length | รองรับเฉพาะคลิป MP4 หรือ MOV |
| 400 | `VIDEO_TOO_LARGE` | over 50 MB | คลิปนี้ใหญ่เกิน 50 MB |
| 400 | `VIDEO_TOO_LONG` | over 20 s | คลิปยาวเกิน 20 วินาที ตัดให้สั้นลงก่อนแนบ |
| 500 | `VIDEO_STORAGE_FAILED` | CPAC BOX did not take or serve the file | บันทึกคลิปไม่สำเร็จ ลองใหม่อีกครั้ง |

### 67. GET /api/v1/repair/videos/{id} (CR-099)
The clip's bytes with `Accept-Ranges: bytes`: no `Range` → 200 whole file; `Range: bytes=a-b` / `a-` / `-n` → **206** + `Content-Range` (iOS Safari plays only with 206; CPAC BOX itself has no Range, so the server reads from the start and stops after the range); past the end → 416. Same access as #4; 404 `VIDEO_NOT_FOUND`.

**`videoId` (CR-099):** optional on #5 (the report; `teamHandled.videoId` for a team result, not with `mode: "open"`), #9 send-back, #10 resolve, #23 follow, #37 progress, #44 team-close. Must be the caller's own unattached upload from the last 24 h, else 422 `VIDEO_NOT_FOUND`.

### 5. POST /api/v1/repair/tickets
Request (normal):
```json
{
  "categoryId": "6f1c2a90-…",
  "symptomIds": ["11a0…", "11a1…"],
  "buildingId": "b1…",
  "floorId": "f5…",
  "roomId": "r5b…",
  "locationDetail": "ฝั่งหน้าต่าง",
  "details": "น้ำหยดใส่โต๊ะประชุม เริ่มตั้งแต่เช้า",
  "categoryOther": null,
  "symptomOther": null,
  "photoIds": ["c7e4…", "c7e5…"],
  "assetCode": "AC-05-012",
  "teamHandled": null
}
```
(CR-100) `photoIds` 0–5: photos, the clip (`videoId`) or both — at least one. The same for a team result closed now (`teamHandled.photoIds` / `teamHandled.videoId`).

Team handled (Stage 5, leads only, BR-F04-1/2): `"teamHandled": { "note": "เช็ดพื้นและวางป้ายระวังลื่นแล้ว", "photoIds": ["d1…"] }` → ticket is created `closed` / `team_handled`. (CR-079) `"teamHandled": { "mode": "open" }` → created `team_working` with no note / after photos (sent anyway → 400 `teamHandled.mode` OPEN_HAS_RESULT); the lead closes it later with #44. `mode` omitted or `"close"` = the record above.

Rules (CR-008): **no `priority` in the request** — the server sets it (highest symptom priority → category default when only `symptomOther` → `medium` for category "อื่นๆ") and stores `prioritySource`. Required: `categoryId` **or** `categoryOther` (1–100, then `symptomIds` must be empty and `symptomOther` is required); with `categoryId`: ≥ 1 symptom of that category **or** `symptomOther` (1–100); building, floor of that building, 1–5 photos. A `priority` field sent by an old client is ignored. `locationDetail` ≤ 100, `details` ≤ 500, `teamHandled.note` ≤ 500 and 1–5 photos. Ticket number per BR-F02-4/5. New ticket goes after same-priority tickets in its category queue (BR-F02-3, BR-F22-2). The duplicate check is a separate call (#22) made by the FE before this one.

(CR-014) Replaces the category part of the rules above: `categoryId` is **always required** (an active category); `categoryOther` (optional, 1–100) is allowed only with the `isOther` category; ≥ 1 symptom of that category **or** `symptomOther` for every category, including `อื่น ๆ`. **`roomId` required**: an active room of `floorId`, else `MASTER_DATA_CHANGED`. `locationDetail` (optional ≤ 100) is the extra spot. Priority: highest symptom priority → the category default when only `symptomOther` (`อื่น ๆ` default `medium`).

Response 201 `{ "data": <TicketDetail> }`.

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | fields: `categoryId` REQUIRED (no `categoryOther` either) · `categoryOther` TOO_LONG · `symptomIds` MIN_ITEMS (no `symptomOther` either) · `symptomOther` REQUIRED (category "อื่นๆ") / TOO_LONG · `buildingId` REQUIRED · `floorId` REQUIRED · `roomId` REQUIRED (CR-014) · `categoryOther` NOT_ALLOWED (not the `isOther` category, CR-014) · `locationDetail` TOO_LONG · `photoIds` MIN_ITEMS (no photo and no `videoId`, CR-100) / MAX_ITEMS · `details` TOO_LONG · `teamHandled.note` REQUIRED/TOO_LONG · `teamHandled.photoIds` MIN_ITEMS (no after photo and no `teamHandled.videoId`, CR-100; CR-008) | per field, S03 Validation |
| 422 | `MASTER_DATA_CHANGED` | category/symptom/floor/room (CR-014) inactive or mismatched | ข้อมูลบางอย่างเปลี่ยนไป กรุณาเลือกใหม่ |
| 422 | `CATEGORY_NOT_FOR_BUILDING` | (CR-025) the category is not used in the building type of `buildingId` (BR-F02-8; never for `isOther`) | หมวดงานนี้ไม่มีในอาคารที่เลือก กรุณาเลือกใหม่ |
| 422 | `PHOTO_NOT_FOUND` | a photo id is unknown, expired or not the caller's | มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น |
| 409 | `DUPLICATE_FOUND` | an open ticket matches (BR-F03-1, CR-009, Stage 4) with no extra spot or the same `locationDetail` (CR-020; another spot is allowed); `details.tickets` = those matches (`DuplicateTicket`, all `blocksReport: true`, max 10) | S03 blocking dialog: ติดตามเคสเดิม / ยกเลิกการแจ้ง |
| 409 | `OWN_TICKET_AWAITING_RATING` | the match is the caller's own ticket waiting for ประเมินความพึงพอใจ (BR-F03-4, CR-009, Stage 4); `details.ticketId` | คุณแจ้งเรื่องนี้ไว้แล้ว ช่างซ่อมเสร็จแล้ว ไปประเมินความพึงพอใจที่งานเดิม |
| 403 | `TEAM_HANDLED_NOT_ALLOWED` | `teamHandled` sent by a non-lead | คุณไม่มีสิทธิ์ทำรายการนี้ |

### 6. GET /api/v1/repair/tickets
Query: `scope=mine|all` (default `mine`) · `status` (comma list of statuses) · `step` (comma list of steps, CR-005) · `closedReason` · `q` (ticket no or location text) · `createdFrom`, `createdTo` (RFC 3339) · `relation=all|reported|following` (mine only) · `categoryId`, `buildingId` (one id or a comma list `a,b` — any of these buildings, max 50, CR-048; also on #7 counts), `floorId`, `priority` (all only) · `page`, `pageSize` · `sort`: `updatedAt:desc` (default) · `createdAt:desc` · `createdAt:asc` · `closedAt:desc` (default for `status=closed`). ~~`priority:asc`~~ removed (CR-015): S09 / S11 open lists use `createdAt:asc`; an unknown sort → 400.

- `mine` = tickets I reported or follow (BR-F06-1). Tickets awaiting my confirmation come first for any status set (BR-F06-2).
- Paging is server-side (CR-019): `LIMIT pageSize OFFSET (page-1)*pageSize` plus one `count(*)` with the same filters; `pageSize` default 20, max 100; `page` max 10 000; a page past the end returns `data: []` with the real `total`. Clients fetch one page at a time — never the whole list.
- `category.icon` (CR-019, additive, also on #8 / #27 attention rows): the category's lucide icon, `wrench` when unset, so lists draw the category tile without loading the master (#1).
- `all` = every ticket (technician, admin — CR-005, CR-024).
- (CR-065) `transfer=to_me` (scope `all`, needs `repair.ticket.transfer`): only open tickets whose pending transfer targets the caller; default order = oldest transfer first (`transferAt:asc`). Other roles → 403 `FORBIDDEN`.
- (CR-075) `adminOwner=me` (also on #7 counts): only tickets the caller looks after — the owner Admin of a moved job while still an Admin, else an Admin of its category (`repair.category_admins`); no every-Admin fallback. Any other value → 400 `adminOwner: INVALID`. A non-Admin simply gets none. (CR-099) Also an Admin's id with `scope=all` (the แดชบอร์ด ผู้รับผิดชอบ, same rule).
- (CR-099, also on #7) the แดชบอร์ด's own filters, same rules as #44: `source=technician|team` · `workBy=in_house|outside` (contractor or CPO) · `dueState=overdue|soon|watch` — open in repair (`in_progress`) with the expected date before today (`overdue`), today up to the next working day (`soon`, holiday calendar), or either (`watch`). Bad values → 400.

```json
{ "data": [ <TicketSummary> ], "meta": { "page": 1, "pageSize": 20, "total": 3 } }
```

| Status | code | When |
|---|---|---|
| 403 | `FORBIDDEN` | `scope=all` by other roles |
| 400 | `VALIDATION_FAILED` | bad filter value |

### 35. GET /api/v1/repair/tickets/mine (CR-019)
(CR-034) Caller needs `repair.ticket.report`, else 403 `FORBIDDEN` (`ไม่มีสิทธิ์ดูรายการนี้`).
The S06 table's own paging endpoint: one page, only the columns S06 shows. Query: `relation`, `status`, `step`, `closedReason` (CR-021, S06 lead tab `ทีมแก้เอง` = `relation=reported&closedReason=team_handled`; CR-079: `relation=reported&team=true` = open (`team_working`) and closed team jobs — `team` also works on #6 / #7), `q`, `sort` as #6 mine (other #6 filters are ignored) · `page` · `pageSize` default **10** (max 100).

- Always the caller's tickets (reported or followed, BR-F06-1); awaiting my confirmation first (BR-F06-2); same `total` as #6 mine with the same filters.
- One list query (tickets + category / building / floor / room; the title is joined in SQL) plus one `count(*)` — no people, contractor, photo or symptom-row lookups.

```json
{ "data": [ {
  "id": "0b9c…", "ticketNo": "RP-2569-000142", "status": "resolved", "step": "awaiting_rating", "closedReason": null, "priority": "high",
  "category": { "id": "6f1c…", "name": "ระบบปรับอากาศ", "icon": "snowflake" }, "categoryOther": null,
  "title": "แอร์ไม่เย็น · มีน้ำหยด",
  "building": { "id": "b1…", "name": "อาคารหลัก" }, "floor": { "id": "f5…", "name": "5" },
  "room": { "id": "r5b…", "name": "ห้องประชุม 5B" }, "locationDetail": "ฝั่งหน้าต่าง",
  "viewerRelation": "reporter", "awaitingMyConfirmation": true,
  "expectedDoneOn": "2026-10-15", "autoCloseAt": "2026-10-17T02:10:00Z", "rating": null,
  "resolvedAt": "2026-10-14T02:10:00Z", "updatedAt": "2026-10-14T02:10:00Z"
} ], "meta": { "page": 1, "pageSize": 10, "total": 3 } }
```
`title` = symptom names (report order), then `symptomOther`, joined with ` · `. `viewerRelation`: `reporter` · `subscriber` only. `priority` (CR-052): `critical` · `high` · `medium` · `low`. Errors as #6 (`VALIDATION_FAILED` for a bad filter value).

### 7. GET /api/v1/repair/tickets/counts
Query: `scope`, `q` and the same filters as #6 except `status`.
```json
{ "data": { "inProgress": 2, "resolved": 1, "closed": 12, "awaitingAssessment": 1, "awaitingDate": 0, "inRepair": 1, "awaitingMyConfirmation": 1 } }
```
`inProgress` = `awaitingAssessment + awaitingDate + inRepair` (`inRepair` includes reworking; (CR-081) `awaitingDate` = started without an expected date, no longer in `inRepair`). (CR-065) `transferToMe` = open tickets with a pending transfer to the caller (same filters; `0` for callers without `repair.ticket.transfer`). S06 "กำลังดำเนินการ" = `inProgress`; S09 tabs use `awaitingAssessment`, `inRepair`, `resolved`.

### 8. GET /api/v1/repair/tickets/{id}
Response `{ "data": <TicketDetail> }`. Who can see it: reporter, subscribers, the technician (every ticket, CR-005), admin (CR-024).

| Status | code | When | UI |
|---|---|---|---|
| 404 | `TICKET_NOT_FOUND` | unknown id | ไม่พบงานนี้ (S07 not-found state) |
| 403 | `FORBIDDEN` | not allowed to see | S07 forbidden state |

---

### 28. GET /api/v1/repair/me/recent-places (CR-008, Stage 2R)
The caller's own reported tickets, newest first, distinct by building + floor + location detail, max 3; only active buildings / floors. (CR-014) Distinct by building + floor + room; each item adds `"room": { "id", "name" }`; tickets without a room or with an inactive room are skipped.
```json
{ "data": [ { "building": { "id": "b1…", "name": "อาคารฝั่ง Office" }, "floor": { "id": "f5…", "name": "5" }, "locationDetail": "ห้องประชุม 5B", "lastReportedAt": "2026-10-14T01:40:00Z" } ] }
```
Empty list for a first-time reporter. S03 shows them as one-tap shortcuts, never preselected.

## Stage 2 — technician work, reporter rating, contractors (CR-005)

Every action locks the ticket row first; a closed ticket → 409 `TICKET_CLOSED`, a ticket in another status → 409 `INVALID_STATE`. Each returns 200 `{ "data": <TicketDetail> }`.

### 9. POST /api/v1/repair/tickets/{id}/assess
Request `{ "expectedDoneOn": "2026-10-20", "workBy": "contractor", "contractorId": "5c0a…", "reason": "รออะไหล่" }` — (CR-034) `assigneeId` (uuid) **required for `in_house`** (active user with `repair.ticket.work`), ignored for `contractor` (assignee cleared); stored as the ticket `assignee`. (CR-034) `reason` **required** (≤ 100) when `expectedDoneOn` changes on an assessed ticket that is not `reworking`, otherwise optional ≤ 100; kept only on a change (event `assessment_changed` `data.reason`, shown to the reporter in the S07 timeline, CR-008); `expectedDoneOn` today or later (Asia/Bangkok); `workBy` `in_house` · `contractor`; `contractorId` (active contractor) required for `contractor`, ignored for `in_house` (CR-006). First call → event `assessed`; later calls → `assessment_changed` (event `data`: `expectedDoneOn`, `workBy`). Sets `technician` = me. (CR-064) `workBy` may also be `cpo` (จัดหาผ่าน CPO: no `contractorId`, no `assigneeId`); a later call that changes the repairer (kind, shop or assignee) also writes `repairer_changed` (see #38). Allowed while `in_progress` (also during rework). Changing the contractor clears the previous contractor's rating on this ticket.

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | `expectedDoneOn` REQUIRED / INVALID / PAST · `workBy` REQUIRED / INVALID · `contractorId` REQUIRED / INVALID | เลือกวันที่คาดว่าจะเสร็จ · เลือกวันนี้หรือหลังจากนี้ · เลือกผู้ดำเนินการ · เลือกช่างภายนอก |
| 403 | `NOT_TECHNICIAN` | caller is not a technician | เฉพาะช่างเท่านั้นที่ทำรายการนี้ได้ |
| 422 | `CONTRACTOR_NOT_FOUND` | unknown or inactive contractor | ไม่พบช่างภายนอกนี้ หรือถูกปิดใช้งานแล้ว |
| 400 | `VALIDATION_FAILED` | (CR-034) `assigneeId` REQUIRED · `reason` REQUIRED | เลือกช่างผู้รับผิดชอบ · กรุณาใส่เหตุผลที่เลื่อน |
| 422 | `ASSIGNEE_INVALID` | (CR-034) unknown / inactive user, or no `repair.ticket.work` | ช่างคนนี้รับงานซ่อมไม่ได้แล้ว เลือกคนอื่น |

(CR-034) Ticket payloads (#7 detail, #9 / #10 responses, #6 / #35 / admin list rows) carry `assignee: { id, name, roleName } | null` — in-house jobs only; null for contractor jobs and for old in-house tickets without one (backfill = `technician_id` of assessed in-house tickets).

### 36. GET /api/v1/repair/technicians (CR-034)
Caller needs `repair.ticket.work` (else 403 `NOT_TECHNICIAN`). Returns every active user with `repair.ticket.work`, by name: `{ "data": [{ "id", "name", "roleName" }] }`. Used by the S17 `ช่างผู้รับผิดชอบ` picker.

### 10. POST /api/v1/repair/tickets/{id}/resolve
Request:
```json
{ "note": "ล้างแผงคอยล์เย็น เปลี่ยนท่อน้ำทิ้ง", "photoIds": ["e1…"], "contractorRating": 4, "contractorRatingComment": "มาตรงเวลา" }
```
`note` 1–500 and photos 1–5 required (BR-F21-4). (CR-062) `costType` **required**: `ga` · `capex` · `none`; `costBudget` (number, baht, > 0, ≤ 2 decimals, < 10^12) required for `ga` / `capex`; `costPoNo` (1–30) required for `capex`; extra cost fields of other types are ignored; stored on the ticket (a rework's result replaces them), returned as `result.cost` to staff only. Who did the work comes from the assessment (CR-006). For a **contractor job** `contractorRating` 1–5 is required unless this ticket already has one (a second resolve after a send back keeps it; a new value replaces it), comment ≤ 500 optional (BR-F24-3); for an in-house job both are ignored. → `resolved`, `autoCloseAt` = now + 72 h (BR-F07-4); event `resolved` carries the note and the photos.

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | `note` REQUIRED/TOO_LONG · `photoIds` MIN_ITEMS/MAX_ITEMS · `contractorRating` REQUIRED/INVALID · `contractorRatingComment` TOO_LONG · (CR-062) `costType` REQUIRED/INVALID · `costBudget` REQUIRED/INVALID · `costPoNo` REQUIRED/TOO_LONG | S10 messages |
| 403 | `NOT_TECHNICIAN` | | เฉพาะช่างเท่านั้นที่ทำรายการนี้ได้ |
| 422 | `ASSESSMENT_REQUIRED` | no expected date or no `workBy` yet | ประเมินงาน (วันที่คาดว่าจะเสร็จ และผู้ดำเนินการ) ก่อนบันทึกผล |
| 422 | `REPAIRER_REQUIRED` | (CR-064) `workBy` is `cpo` — name the repairer (#38) first | งานนี้ยังจัดหาผ่าน CPO อยู่ ระบุผู้ซ่อมก่อนบันทึกผล |
| 422 | `PHOTO_NOT_FOUND` | | มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น |

### 11. POST /api/v1/repair/tickets/{id}/confirm
Request `{ "rating": 4, "comment": "ช่างมาไว และอธิบายสิ่งที่ทำ" }` — `rating` 1–5 **required** (BR-F07-2, CR-005), `comment` ≤ 500 optional → `closed` / `confirmed`; event `confirmed` (`data.rating`, `note` = comment).

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | `rating` REQUIRED/INVALID · `comment` TOO_LONG | กรุณาให้คะแนน |
| 403 | `NOT_REPORTER` | caller is not the reporter (BR-F07-1) | เฉพาะผู้แจ้งเท่านั้นที่ประเมินงานได้ |
| 409 | `TICKET_CLOSED` | auto-closed / admin-closed meanwhile | งานนี้ปิดไปแล้ว |

### 12. POST /api/v1/repair/tickets/{id}/send-back
Request `{ "reason": "ยังมีน้ำหยดตอนเปิดแอร์เกิน 1 ชั่วโมง", "photoIds": [] }` (reason 1–500 required, photos 0–5) → `in_progress`, `sendBackCount` + 1, step `reworking`; event `sent_back` with the reason and photos. The tracker moves forward (ส่งกลับให้แก้ → แก้ไขเสร็จ), it does not go back (CR-005).

Errors: 400 `VALIDATION_FAILED` (`reason` REQUIRED → กรุณาบอกสิ่งที่ยังไม่เรียบร้อย), 403 `NOT_REPORTER`, 409 `TICKET_CLOSED`, 409 `INVALID_STATE`, 422 `PHOTO_NOT_FOUND`.

(CR-066) While the system switch `repair.send_back_enabled` is off (settings #60 / #61): `allowedActions` never has `send_back`, and this call answers 409 `SEND_BACK_DISABLED` (ตอนนี้ระบบปิดการส่งกลับให้แก้ ประเมินความพึงพอใจได้อย่างเดียว). Jobs already being reworked carry on.

(CR-066) #8 timeline: transfer events (`transfer_*`) reach only callers with `repair.ticket.transfer` (was: `view_all` or `work`). S11 (#6 `scope=all`) is also the work list: `/repair/work` redirects there. `CostType` CAPEX shows `เลขที่ IO` / `IO {poNo}` (field name `poNo` unchanged).

### 37. POST /api/v1/repair/tickets/{id}/progress (CR-059)
Request `{ "note": "สั่งอะไหล่คอมเพรสเซอร์แล้ว คาดว่าของถึงวันพฤหัส", "photoIds": ["e1…"] }` — `note` 1–500 **required**, photos 0–5 (uploaded by the caller, #3). Caller needs `repair.ticket.update_progress` and must be able to see the ticket (#8). Allowed while `in_progress` **after** the assessment (steps `in_repair`, `reworking`). Writes event `progress_updated` (`note`, photos kind `progress`) and touches the ticket's `updatedAt`; no status change. → 200 `<TicketDetail>`.

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | `note` REQUIRED / TOO_LONG · `photoIds` MAX_ITEMS / INVALID | กรุณาเขียนความคืบหน้า · ไม่เกิน 500 ตัวอักษร · แนบได้สูงสุด 5 รูป |
| 403 | `FORBIDDEN` | no `repair.ticket.update_progress`, or cannot see the ticket | คุณไม่มีสิทธิ์ทำรายการนี้ |
| 404 | `TICKET_NOT_FOUND` | | ไม่พบงานนี้ |
| 409 | `TICKET_CLOSED` | closed meanwhile | งานนี้ปิดไปแล้ว |
| 409 | `INVALID_STATE` | not assessed yet (`awaiting_assessment`) or `resolved` | |
| 422 | `PHOTO_NOT_FOUND` | | มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น |

### 38. POST /api/v1/repair/tickets/{id}/repairer (CR-064)
Request `{ "workBy": "contractor", "contractorId": "5c0a…", "reason": "CPO ได้ร้านแล้ว" }` — same repairer fields as #9 (`assigneeId` for `in_house`, `contractorId` for `contractor`, neither for `cpo`); `reason` ≤ 200 optional (the reporter sees it). Caller needs `repair.ticket.work`. Allowed while `in_progress` **after** the assessment (steps `in_repair`, `reworking`); the expected date does not change. Updates `workBy` / `contractor` / `assignee` (a new contractor drops the previous contractor's rating, as #9), touches `updatedAt`, writes event `repairer_changed`. → 200 `<TicketDetail>`.

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | `workBy` REQUIRED / INVALID / UNCHANGED (same repairer) · `contractorId` / `assigneeId` REQUIRED / INVALID · `reason` TOO_LONG | เลือกประเภทผู้ดำเนินการซ่อม · เลือกผู้ซ่อมคนใหม่ ยังเป็นผู้ซ่อมเดิมอยู่ · เลือกช่างภายนอก · เลือกช่างผู้รับผิดชอบ · ไม่เกิน 200 ตัวอักษร |
| 403 | `NOT_TECHNICIAN` | | เฉพาะช่างเท่านั้นที่ทำรายการนี้ได้ |
| 409 | `TICKET_CLOSED` / `INVALID_STATE` | closed · not assessed yet or `resolved` | งานนี้มีการเปลี่ยนแปลง โหลดข้อมูลล่าสุดให้แล้ว |
| 422 | `CONTRACTOR_NOT_FOUND` / `ASSIGNEE_INVALID` | as #9 | as #9 |

**E-mail (CR-063, no endpoint):** every action above (and #5 report, #23 follow, #24 hand over, #21 close, auto-close) queues e-mail in the same transaction — see `changes/CR-063.md`.

**Auto-close job (no endpoint):** at API start and every 15 min, `resolved` tickets with `autoCloseAt <= now` → `closed` / `auto_closed`, event `auto_closed` without actor (BR-F07-4). ~~Stage 6 adds the reminder notification 24 h before.~~ (CR-024)

### `Contractor` (F24)
```json
{ "id": "5c0a…", "name": "ร้านแอร์เย็นฉ่ำ", "types": [ { "id": "t1…", "name": "แอร์" } ],
  "contactName": "คุณสมชาย", "phone": "081-234-5678", "note": null, "isActive": true,
  "jobCount": 7, "ratedCount": 6, "avgRating": 4.3,
  "createdAt": "2026-10-15T03:00:00Z", "updatedAt": "2026-10-15T03:00:00Z" }
```
`avgRating` is `null` until the contractor has a rating. Contractors are never deleted (deactivate, BR-F24-1).

### 13. GET /api/v1/repair/contractor-types → `{ "data": [ <Ref> ] }` sorted by name. 403 for other roles.

### 14. POST /api/v1/repair/contractor-types
Request `{ "name": "แอร์" }` (1–50, spaces collapsed). An existing name (case-insensitive) returns that type (BR-F24-2). → 200 `{ "data": <Ref> }`. 400 `name` REQUIRED/TOO_LONG, 403 `NOT_TECHNICIAN`.

### 15. GET /api/v1/repair/contractors
Query: `q` (name / contact), `typeId`, `includeInactive=true`, `page`, `pageSize`. Active first, then by name. → `{ "data": [ <Contractor> ], "meta": … }`. 403 for other roles.

### 16. POST /api/v1/repair/contractors
Request `{ "name": "ร้านแอร์เย็นฉ่ำ", "typeIds": ["t1…"], "contactName": "คุณสมชาย", "phone": "081-234-5678", "note": "" }` → 201 `{ "data": <Contractor> }`.

| Status | code | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | `name` REQUIRED/TOO_LONG (100) · `typeIds` MIN_ITEMS/INVALID · `contactName` TOO_LONG (100) · `phone` TOO_LONG (30) · `note` TOO_LONG (500) |
| 422 | `CONTRACTOR_TYPE_NOT_FOUND` | a type id does not exist |
| 403 | `NOT_TECHNICIAN` | |
| 409 | `CONTRACTOR_NAME_TAKEN` | (CR-023) another contractor has this name, ignoring case and repeated spaces, inactive ones included — `details: { "contractorId": "5c0a…", "isActive": true }` |

`name` is trimmed and inner spaces collapsed before it is saved and compared (CR-023).

### 17. GET /api/v1/repair/contractors/{id} → `{ "data": <Contractor> }`. 404 `CONTRACTOR_NOT_FOUND`.

### 18. PUT /api/v1/repair/contractors/{id}
Same body as #16 plus `isActive` (default `true`) → 200 `<Contractor>`. Errors as #16 + 404 `CONTRACTOR_NOT_FOUND` (409 `CONTRACTOR_NAME_TAKEN` only when another contractor has the name, CR-023).

### 19. GET /api/v1/repair/contractors/{id}/jobs?page=&pageSize=
Tickets done by the contractor, newest first:
```json
{ "data": [ { "ticketId": "0b9c…", "ticketNo": "RP-2569-000142", "status": "closed", "category": { "id": "6f1c…", "name": "ระบบปรับอากาศ" },
  "resolvedAt": "2026-10-14T02:10:00Z", "contractorRating": 4, "contractorRatingComment": "มาตรงเวลา", "reporterRating": 5 } ],
  "meta": { "page": 1, "pageSize": 20, "total": 7 } }
```

---

## Stage 3 — admin (CR-005: the admin queue endpoints are removed)

### 20. ~~PATCH /api/v1/repair/tickets/{id}/priority~~ — removed (CR-015)
Not built. `priority` is set by the system at creation (BR-F02-2) and never changed; lists are not ordered by it (#6 default for `scope=all` work lists = `createdAt:asc`; `priority:asc` stays accepted but unused by the FE).

### 21. POST /api/v1/repair/tickets/{id}/close
Request `{ "reason": "ส่งเรื่องเปลี่ยนเครื่องใหม่ผ่านฝ่ายจัดซื้อแล้ว" }` (1–500) → 200 `<TicketDetail>` (`closed` / `admin_closed`). Errors: 400 `VALIDATION_FAILED` (`reason` REQUIRED → กรุณาใส่เหตุผล, TOO_LONG), 403 `FORBIDDEN`, 404 `TICKET_NOT_FOUND`, 409 `TICKET_CLOSED`.
Built in Stage 3: works from any open status (BR-F08B-1); writes event `admin_closed` with `note` = reason; `allowedActions` has `close` for admin on every open ticket (CR-024: no executive role).

## CR-065 — โยกงาน (move a job to another Admin; the receiver accepts)

Rules: `02-flows.md` F32. Every call below returns `<TicketDetail>` (except #39), writes one timeline event and queues the transfer e-mail (BR-F32-6) in the same transaction. A ticket closed in any way while a transfer waits cancels it (`transfer_cancelled`, `data.auto: true`, no e-mail).

### 39. GET /api/v1/repair/admins?ticketId=
Targets for the `โยกให้` list: active users whose role has `repair.ticket.transfer` (super_admin always; demo users only while the role switcher is on) (CR-068), by name; with `ticketId` the caller and that ticket's owner Admin are left out. Needs `repair.ticket.transfer`, else 403 `FORBIDDEN`. (CR-099) `scope=all`: every Admin (the caller too, `categories: []`) for the S11 filter งานที่ดูแล; needs `repair.ticket.view_all`.
```json
{ "data": [ { "id": "e7…", "name": "ชไมพร รัตนพันธ์", "department": "ศูนย์จัดการงานอาคาร", "categories": [ { "id": "6f1c…", "name": "ระบบปรับอากาศ" } ] } ] }
```

### 40. POST /api/v1/repair/tickets/{id}/transfer
Request `{ "toUserId": "e7…", "reason": "งานแอร์อยู่ในหมวดที่คุณชไมพรดูแล" }` (`reason` 1–500, trimmed) → 200 `<TicketDetail>` with `pendingTransfer`. Event `transfer_requested`; e-mail to the receiver (`มีงานโยกมาให้คุณ`).

### 41. POST /api/v1/repair/tickets/{id}/transfer/accept
No body. Caller = the pending transfer's receiver, still holding `repair.ticket.transfer` (CR-068). → `owner_admin_id` = caller, transfer `accepted`, event `transfer_accepted`, e-mail to the sender (`Admin รับงานที่คุณโยกแล้ว`).

### 42. POST /api/v1/repair/tickets/{id}/transfer/decline
Request `{ "reason": "หมวดนี้ไม่ได้อยู่ในความดูแลของฉัน" }` (1–500). Caller = the receiver. → transfer `declined`, owner unchanged, event `transfer_declined`, e-mail to the sender with the reason (`Admin ไม่รับงานที่คุณโยก`).

### 43. POST /api/v1/repair/tickets/{id}/transfer/cancel
No body. Caller = the sender. → transfer `cancelled`, event `transfer_cancelled`, e-mail to the receiver (`ยกเลิกการโยกงานให้คุณแล้ว`). Transfer e-mails have `recipient_role = 'transfer'` and the footer `คุณได้รับอีเมลนี้เพราะเกี่ยวข้องกับการโยกงานนี้`.

### 43a. POST /api/v1/repair/tickets/{id}/transfer/take (CR-084)
Request `{ "reason"?: "งานนี้อยู่ในพื้นที่ที่ฉันดูแล" }` (optional, ≤ 500). Caller holds `repair.ticket.transfer` and is an Admin; open ticket, not `team_working`, nothing pending. → `owner_admin_id` = caller (no accept step), event `transfer_taken` (`note` = reason, `data.from` = the previous Admin ผู้ดูแล — owner, else the category's Admins, caller left out — `data.to` = caller; staff only like every transfer event), e-mail to `data.from` (`Admin รับงานของคุณไปดูแลเอง`, โยกงาน group of the e-mail rules, no CC). Errors: 409 `TRANSFER_PENDING` (a move waits) · 409 `ALREADY_ADMIN_OWNER` (caller already is the only Admin ผู้ดูแล — `คุณเป็น Admin ผู้ดูแลงานนี้อยู่แล้ว`) · 409 `INVALID_STATE` (`team_working`) · 422 `TRANSFER_TARGET_INVALID` (caller not an Admin).

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | `toUserId` REQUIRED · `reason` REQUIRED / TOO_LONG | เลือก Admin ที่จะโยกงานให้ · กรุณาใส่เหตุผลที่โยกงาน / กรุณาใส่เหตุผลที่ไม่รับ · ไม่เกิน 500 ตัวอักษร |
| 403 | `FORBIDDEN` | #39 / #40 without `repair.ticket.transfer` | คุณไม่มีสิทธิ์ทำรายการนี้ |
| 403 | `NOT_TRANSFER_TARGET` | #41 / #42 by anyone but the receiver | เฉพาะ Admin ที่ได้รับการโยกงานเท่านั้นที่ทำรายการนี้ได้ |
| 403 | `NOT_TRANSFER_SENDER` | #43 by anyone but the sender | เฉพาะผู้โยกงานเท่านั้นที่ยกเลิกได้ |
| 409 | `TICKET_CLOSED` | the ticket is closed | งานนี้ปิดไปแล้ว |
| 409 | `TRANSFER_PENDING` | #40 while another transfer waits | งานนี้มีการโยกที่รอรับอยู่แล้ว |
| 409 | `TRANSFER_NOT_PENDING` | #41–#43 when nothing waits (accepted / declined / cancelled meanwhile) | การโยกงานนี้ไม่ได้รอรับแล้ว |
| 422 | `TRANSFER_TARGET_INVALID` | #40 target not an active `admin`, the caller, or the current owner Admin · #41 caller lost the `admin` role | ผู้รับไม่ใช่ Admin แล้ว เลือกคนอื่น |

**E-mail recipients (CR-065 amends CR-063):** the `admin` part of every ticket e-mail goes to the owner Admin → else the category's Admins → else every Admin (`ListTicketEmailRecipients`). Transfer e-mails go only to the Admin named above.

---

## Stage 4 — duplicates, follow, team handled, hand over

### 22. GET /api/v1/repair/tickets/duplicates?categoryId=&floorId=&roomId=&locationDetail= (CR-014: `roomId` replaces `locationDetail` for the match; CR-020: `locationDetail` = the form's extra spot, optional)
Open tickets (`in_progress`, `resolved`) with the same category, floor and room / spot (BR-F03-1, CR-009: trimmed case-insensitive text; an empty spot on either side matches), newest first. (CR-014) Match by `roomId`; old tickets without a room match on the same floor only when their `locationDetail` equals the room name (trimmed, case-insensitive).
```json
{ "data": [ <TicketSummary + "subscriberCount": 2 + "blocksReport": true> ] }
```
(CR-020) `blocksReport`: `true` = the report would be a duplicate of it (no extra spot sent, or the same spot — trimmed, spaces collapsed, any case; old tickets without a room block only an empty spot) → #5 refuses; `false` = another spot in the room, only similar → #5 accepts. Blocking matches first, then newest; max 10. `categoryId` / `floorId` / `roomId` missing → 400 `VALIDATION_FAILED` (`REQUIRED`).
`viewerRelation` tells the FE to show "คุณแจ้งเคสนี้เอง" / "คุณติดตามเคสนี้อยู่แล้ว".

### 23. POST /api/v1/repair/tickets/{id}/follow
Request `{ "note": "น้ำหยดใส่โต๊ะประชุม", "photoIds": ["c7e4…"] }` (note ≤ 500, photos 0–5) → 200 `<TicketDetail>`; event `subscribed` with the note and photos (F03).

| Status | code | When | Thai message |
|---|---|---|---|
| 409 | `TICKET_CLOSED` | closed meanwhile | เคสนี้ปิดไปแล้ว |
| 409 | `ALREADY_FOLLOWING` | already subscriber or reporter | คุณติดตามเคสนี้อยู่แล้ว |

### 24. POST /api/v1/repair/tickets/{id}/handover
Request `{ "reason": "ทีมเช็ดแล้วแต่ยังมีน้ำซึมจากฝ้า" }` (1–500) → 200 `<TicketDetail>` (same ticket → `in_progress`, waiting for the technician's assessment, BR-F05-1/3, CR-005). Event `handed_over`.

| Status | code | When | Thai message |
|---|---|---|---|
| 422 | `NOT_TEAM_HANDLED` | not `closed` / `team_handled` and not `team_working` (CR-079) | งานนี้มีการเปลี่ยนแปลง โหลดข้อมูลล่าสุดให้แล้ว |
| 403 | `FORBIDDEN` | lead who did not record it, or other roles (BR-F05-2) | คุณไม่มีสิทธิ์ทำรายการนี้ |

### 44. POST /api/v1/repair/tickets/{id}/team-close (CR-079)
Request `{ "note": "เช็ดพื้นและวางป้ายระวังลื่นแล้ว", "photoIds": ["d1…"] }` — `note` 1–500, 1–5 after photos (BR-F04-2) → 200 `<TicketDetail>` (`closed` / `team_handled`). Event `team_handled` (note + photos, the same event as a team record) → e-mail group `ปิดงาน`. Offered as `allowedActions` `team_close` to the lead who opened it (`repair.ticket.team_handle`) or `repair.ticket.handover_any`.

| Status | code | When | Thai message |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | `note` REQUIRED / TOO_LONG · `photoIds` MIN_ITEMS / MAX_ITEMS | per field |
| 403 | `FORBIDDEN` | a lead who did not open it, or other roles | คุณไม่มีสิทธิ์ทำรายการนี้ |
| 409 | `TICKET_CLOSED` / `NOT_TEAM_WORKING` | already closed / no longer an open team job (e.g. forwarded) | งานนี้มีการเปลี่ยนแปลง โหลดข้อมูลล่าสุดให้แล้ว |

While `team_working`: #9 / #10 / #37 / #38 → 409 `INVALID_STATE`, #40 โยกงาน → 409 `INVALID_STATE` (no `transfer` action); #21 Admin close and #23 follow work as on any open ticket; #22 counts it as open (duplicates); #7 adds `teamWorking`.

---

## Stage 5 — QR

### 25. GET /api/v1/repair/assets/{code}
```json
{ "data": { "code": "AC-05-012", "name": "เครื่องปรับอากาศ ห้องประชุม 5B",
  "category": { "id": "6f1c…", "name": "ระบบปรับอากาศ" }, "building": { "id": "b1…", "name": "อาคารหลัก" },
  "floor": { "id": "f5…", "name": "5" }, "locationDetail": "ห้องประชุม 5B" } }
```
404 `ASSET_NOT_FOUND` → S03 "ไม่พบอุปกรณ์นี้" / S16 "ไม่พบอุปกรณ์รหัสนี้". Code is matched case-insensitively.
(CR-014) Assets belong to a room: the response adds `"room": { "id", "name" }` and S03 prefills it; `locationDetail` becomes the optional extra spot. Shape fixed in Stage 5.
**Shape as built (Stage 5, 2026-11-01):** `room` always set (the asset's current room, BR-F13B-3); `category` = the first active category of the asset type (`repair.asset_type_categories`) that the building's type uses (`อื่น ๆ` everywhere), **`null` when none** (CR-025 — S03 leaves the category empty); `locationDetail` always `null`. 404 also when the asset is inactive, its room / floor / building is inactive, or the code cannot be an asset code (BR-F31-1). 403 without `repair.ticket.report` (or `repair.ticket.team_handle`, as #5). #5: `assetCode` matching an active asset (ignoring case) sets `tickets.asset_id`; the code is stored as sent, an unknown code stays unlinked. `TicketDetail.asset` = the linked asset (`code`, `name`), kept after the asset is deactivated.

~~**QR content (D-024):** `{FRONTEND_URL}/repair/new?asset={code}`. S16 accepts a QR whose origin equals the current origin and whose path is `/repair/new` with `asset`.~~
~~QR content (D-140, CR-036): `{FRONTEND_URL}/q/{code}` — a frontend route that only redirects to `/repair/new?asset={code}` (no API call; the code is URL-encoded). S16 accepts a QR whose origin equals the current origin and whose path is `/q/{code}`. `/repair/new?asset=` stays the internal URL (S16 manual code, `/q`); printed labels never use it. Labels: settings #56 / #57 (Stage 5B).~~ superseded by CR-094.
**QR content (CR-094, owner 2026-12-18):** `BAM1.<asset code>.<signature>` — no link. Signature = HMAC-SHA256(`QR_SIGNING_SECRET`, `"asset:" + code`), first 16 bytes, base64url (22 chars); the key never leaves the server. Only the in-app scanner (S16) reads it: it checks the shape and asks #65; any other text (a link, the old `/q/{code}` label, another app's QR) → "QR นี้ไม่ใช่ของ BAMBAM". The route `/q/{code}` no longer redirects: it is a public "ป้าย QR นี้เป็นรุ่นเก่า" page (no asset data). `/repair/new?asset=` stays the internal URL, and the S16 manual code stays (owner 2026-12-18, Q1). (CR-094)

### 65. GET /api/v1/repair/qr?payload= (CR-094)
`repair.ticket.report`, else 403. `payload` = the scanned text (≤ 200 chars used). Genuine label → `{ "data": { "code": "AC-05-012" } }`; anything else (shape, version, signature) → 404 `QR_INVALID`. (CR-097) While settings ตั้งค่างานซ่อม has สแกน QR off → 409 `QR_SCAN_DISABLED` (S16 toast "ปิดการสแกน QR ชั่วคราว"). No asset lookup here: S03 does #25 and shows "ไม่พบอุปกรณ์นี้" for an inactive code. Read-only (GET), so it also works in local API mode.

---

## Stage 6 — Home ~~and notifications~~ (CR-024)

### 26. GET /api/v1/repair/home
Fields depend on the role; absent blocks are `null`.
```json
{ "data": {
  "openCount": 3,
  "awaiting": [ <TicketSummary>, "…max 2" ],
  "myOpen": [ <TicketSummary>, "…max 3, excluding awaiting" ],
  "technician": { "awaitingAssessment": 3, "inRepair": 4, "top": [ <TicketSummary>, "…max 5 by priority" ] },
  "admin": { "counts": { "inProgress": 14, "resolved": 3, "criticalOpen": 1 }, "urgent": [ <TicketSummary>, "…max 5, critical/high open" ] }
} }
```

~~P4–P7 notifications~~ — removed (CR-024: no notification system).

<details><summary>Original P4–P7 (history)</summary>

### P4 GET /api/v1/notifications?page=&pageSize=30
```json
{ "data": [ {
  "id": "5d1e…", "type": "ticket_resolved", "readAt": null, "createdAt": "2026-10-14T03:15:00Z",
  "ticket": { "id": "0b9c…", "ticketNo": "RP-2569-000142" },
  "params": { "technicianName": "ธนากร", "categoryName": "ระบบปรับอากาศ", "title": "แอร์ไม่เย็น · มีน้ำหยด", "location": "อาคารหลัก ชั้น 5", "reason": null, "autoCloseAt": null }
} ], "meta": { "page": 1, "pageSize": 30, "total": 9 } }
```
`type` → S13 template: `ticket_new` (technician) · `ticket_assessed` · `ticket_resolved` (reporter) · `ticket_resolved_subscriber` · `ticket_sent_back` · `ticket_auto_close_reminder` · `ticket_auto_closed` · `ticket_admin_closed`. The FE builds the Thai text (F19-A language switch later).

### P5 GET /api/v1/notifications/unread-count → `{ "data": { "count": 2 } }`
### P6 POST /api/v1/notifications/{id}/read → 204 · 404 `NOTIFICATION_NOT_FOUND` (also for others' notifications)
### P7 POST /api/v1/notifications/read-all → 204

</details>

---

## Stage 7 — building overview

### 27. GET /api/v1/repair/admin/overview?status=&categoryId=
`status` = comma list of open statuses (default all three).
```json
{ "data": {
  "totals": { "open": 21, "awaitingAssessment": 6, "inRepair": 12, "resolved": 3, "critical": 2 },
  "buildings": [ { "id": "b1…", "name": "อาคารหลัก", "floors": [
    { "id": "f2…", "name": "2", "level": 2, "openCount": 4, "highestPriority": "critical", "byPriority": { "critical": 1, "high": 1, "medium": 2, "low": 0 } }
  ] } ]
} }
```
Floors with no open tickets are included (`openCount: 0`, `highestPriority: null`). 403 for other roles.

---

## Stage 3D — dashboard Home + assets + 3D อาคาร 1 (CR-016)

Assets live in `platform.assets` (like `platform.rooms`, CR-014) but are served by the repair module until settings Stage 4 moves locations to `platform` (D-073 precedent). Permission: admin now; `super_admin` (always) and a future `asset.manage` permission when settings Stage 1 lands. Executive: read only (#27, #29, #30).

### `Asset`
```json
{ "id": "a55e…", "code": "AC-1-003", "name": "แอร์ห้อง HR ตัวซ้าย", "type": { "id": "…", "key": "aircon", "name": "เครื่องปรับอากาศ" },
  "room": { "id": "r1…", "name": "HR" }, "x": 26.4, "z": 1.2, "rotationDeg": 180, "openTickets": 1 }
```
`x`, `z` = metres on the floor plan (origin top-left, x right, z down); both `null` when not placed yet. `openTickets` counts open tickets with this `asset_id`.

### 27. GET /api/v1/repair/admin/overview (CR-016 shape, replaces the CR-008 one below)
```json
{ "data": {
  "counts": { "open": 12, "awaitingAssessment": 4, "awaitingDate": 1, "inRepair": 5, "reworking": 1, "awaitingRating": 3, "overdue": 2, "reportedToday": 3, "closedToday": 2,
              "closedLast7Days": 18, "ratingAvgLast7Days": 4.6, "oldestAwaitingAssessmentAt": "2026-10-17T02:00:00Z", "nextAutoCloseAt": "2026-10-20T03:10:00Z" },
  "buildings": [ { "id": "b1…", "name": "อาคาร 1", "hasModel": true, "floors": [
    { "id": "f1…", "name": "1", "level": 1, "openCount": 3, "highestPriority": "high" } ] } ],
  "attention": [ "<TicketSummary> × ≤ 5: overdue first, then reworking, then critical / high, oldest first" ]
} }
```
`overdue` = open with `expectedDoneOn` < today (Asia/Bangkok). Every number equals S11 with the same filter (BR-F23-1). 403 for other roles.
(CR-018) `floors[]` also carry `criticalCount` (open ฉุกเฉิน tickets — the emergency marker on the model).
(CR-017) `floors[]` also carry `steps: { awaitingAssessment, awaitingDate (CR-081), inRepair, awaitingRating }` (open tickets per S11 step, `inRepair` includes reworking — they colour the model); `buildings[]` carry `widthM` / `depthM` (footprint = the largest floor plan of the building, `null` without a plan) so the model is built from the database.
(CR-027, D-126, Stage 3D-2) Additive: `buildings[]` carry `modelKey` (`"b1"` / `"b2"` / `null` — which procedural 3D shape draws the building; 3D only when the frontend registry knows the key and `hasModel`), and `data.site` = the S29 site view: `[ { "id", "mapNo": 2, "name": "อาคาร 2", "buildingId": "…" | null, "x": -62.5, "z": 22.2, "rotDeg": 17.1, "widthM": 24, "depthM": 15, "storeys": 4, "side": 1 } ]` ordered by `mapNo` (`side` (CR-028): 1 ฝั่งสำนักงานใหญ่, 2 ฝั่ง Riverside — the site view shows one side) — one block per frame of `Cpac map.png` (`platform.site_blocks`; metres from the centre of อาคาร 1, x east, z south; `rotDeg` clockwise on the map). `buildingId` is set only while that building is active; a linked block is drawn at the building's plan footprint and floor count. Blocks are not buildings: they never appear in #1 / S03 or settings.
(CR-016, D-083, Stage 3D prepare) Added for the approved S29 sub-lines: `reworking` (part of `inRepair`, S11 กำลังดำเนินการ), `closedLast7Days` + `ratingAvgLast7Days` (closed since Bangkok midnight 6 days ago; average of the reporter ratings, one decimal, `null` without ratings), `oldestAwaitingAssessmentAt` and `nextAutoCloseAt` (`null` when none). `overdue` counts **in-progress** tickets only (a resolved ticket waits for the reporter, not the technician). "Today" starts at Bangkok midnight. `attention` rows are in-progress tickets that are overdue, reworking, or critical / high.

### 29. GET /api/v1/repair/asset-types → `{ "data": [ { "id", "key", "name", "codePrefix", "icon", "mount" } ] }`
Active types by sort order. Seed: `aircon` เครื่องปรับอากาศ `AC` wall · `microphone` ไมโครโฟน `MIC` floor · `speaker` ลำโพง `SPK` ceiling · `tv` จอทีวี `TV` wall.

### 30. GET /api/v1/repair/floors/{id}/plan
```json
{ "data": {
  "floor": { "id": "f1…", "name": "1", "level": 1 }, "building": { "id": "b1…", "name": "อาคาร 1" },
  "widthM": 32, "depthM": 15, "modelUrl": null,
  "rooms": [ { "id": "r1…", "name": "Data and Digitization", "areaType": "office",
               "shape": [[0,0],[12,0],[12,6],[0,6]], "openCount": 1, "highestPriority": "medium" } ],
  "assets": [ "<Asset>" ]
} }
```
`widthM` / `depthM` / `shape` are `null` for a floor without a plan (the UI shows the list instead). Only active rooms and assets. 404 `FLOOR_NOT_FOUND`.

### 31. POST /api/v1/repair/assets
Request `{ "assetTypeId", "code", "name", "roomId", "x": 26.4, "z": 1.2, "rotationDeg": 0 }` (`x`, `z`, `rotationDeg` optional) → 201 `<Asset>`.
Errors: 400 `VALIDATION_FAILED` (`code` REQUIRED / TOO_LONG > 50 / INVALID (letters, digits, `-`, `_` only); `name` REQUIRED / TOO_LONG > 100; `x` / `z` INVALID outside the plan) · 409 `ASSET_CODE_TAKEN` · 422 `POINT_OUTSIDE_ROOM` (point not inside the room outline) · 422 `MASTER_DATA_CHANGED` (type / room inactive) · 403.

### 32. PUT /api/v1/repair/assets/{id}
Same body as #31 except `assetTypeId` (type never changes) → 200 `<Asset>`. Moving = new `roomId` / `x` / `z`. 404 `ASSET_NOT_FOUND` (also for inactive), other errors as #31.
(CR-036, Stage 5B) A different `code` when the asset's QR label was printed → 422 `ASSET_CODE_LOCKED` "พิมพ์ป้าย QR ของอุปกรณ์นี้แล้ว จึงเปลี่ยนรหัสไม่ได้" (BR-F13A-5); the 3D asset dialog shows the code read-only then.

### 33. POST /api/v1/repair/assets/{id}/deactivate → 204
`is_active = false`; tickets keep their `asset_id`; the code stays taken (a new asset cannot reuse it). 404 `ASSET_NOT_FOUND`.

### 34. GET /api/v1/repair/assets/suggest-code?assetTypeId=&floorId= → `{ "data": { "code": "AC-1-003" } }`
`{codePrefix}-{floor name}-{lowest free 3-digit number}`; only a suggestion, the user may type any free code.

### 36. GET /api/v1/repair/floors/{id}/room-plan (CR-038)
Same body as #30 with `openCount: 0`, `highestPriority: null`, `assets: []`, plus
`"model": { "key": "b1", "widthM": 32, "depthM": 15, "floors": 6 }` — the building's 3D shape (frontend registry key),
footprint and top floor level; `null` when the building has no shape or plan footprint (S03 then draws the plan in 2D).
For anyone who reports (`repair.ticket.report` / `repair.ticket.team_handle`) or sees every ticket (`repair.ticket.view_all`, CR-045: S07 plan), else 403. 404 `FLOOR_NOT_FOUND`.

Every #31–#33 writes `platform.audit_log` (`asset.created` / `asset.updated` / `asset.deactivated`, data = before / after).

### 44. GET /api/v1/repair/dashboard?period=&month=&from=&to=&buildingId=&floorId=&categoryId=&adminId=&workBy=&source= (CR-074, CR-076, CR-091, CR-096)
แดชบอร์ด (`/dashboard`, mockup `ui/mockups/dashboard-sla.html`). `repair.ticket.view_all` + any of `close_any` / `handover_any` / `overview.view` / `work` (= `seesRepairQueue`), else 403 `FORBIDDEN`.
(CR-091) `period=month&month=YYYY-MM` = any month from 2025 up to this month (omitted = this month; this month runs to today); `period=custom&from=YYYY-MM-DD&to=YYYY-MM-DD` = from ≤ to ≤ today, at most 366 days. Bad values → 400 `VALIDATION_FAILED` with `fields.month` `INVALID` · `fields.from` `INVALID` / `AFTER_TO` · `fields.to` `INVALID` / `RANGE_TOO_LONG`. `period.month` = the month shown (YYYY-MM) or null; `period.label` e.g. `ก.ย. 2569` / `1 – 15 ธ.ค. 2569`. `trend` = the 6 months ending in the month of `period.to`. Previous window = the same length right before `from`. Shared rules: `frontend/src/lib/dashboard-period.ts`.
`period`: `30d` (default) · `month` · `prev` · `quarter` · `year` (Asia/Bangkok). ~~`responsible`~~ (CR-096) `adminId` = an Admin's user id: tickets whose Admin ผู้ดูแล is that Admin (owner Admin while still an Admin, else the category's Admins — as S11 งานที่ดูแล); `workBy`: `in_house` · `outside` (contractor / CPO), other → 400 `workBy: INVALID`. (CR-076) `source`: (empty = all) · `technician` (went to a technician) · `team` (team-handled records, F04); other → 400 `source: INVALID`.
Response (`SlaDashboard` in `modules/repair/types.ts`): `period { key, from, to, label }`, (CR-076) `canSeeEmailRules` (= `settings.repair_options.manage`, makes the Watchlist line `SLA = …` a link → `/settings/email#sla-reminder`), `kpis { reported, reportedPrev, teamHandled, response { met, measured, averageHours }, open, oldestOpenDays, overdueOpen, rescheduledOpen, closed, autoClosed, rescheduledClosed, resolution { met, measured } }`, `trend[6] { month: "YYYY-MM", reported, closed }`, `steps`, `aging[5]`, `watch { overdue, soon, items[≤50] { …, expectedDoneOn, status, daysLate, responsible } }`, `rating`, (CR-076) `breakdown { zones[≤6] { building, floor, count, share, topRoom }, categories[≤6] { name, icon, count, share, topSymptom }, symptoms[≤8] { name, category, count, share } }`, `insights { topCategory, topPlace, topZone, topSymptom }`, `filters { buildings, floors, categories, admins }` (CR-096: `admins` replaces `technicians`).
Definitions (CR-076): SLA = the expected date the technician set (`expected_done_on`). reported / closed / rating / response / resolution / breakdown = tickets reported in the period; open, steps, aging, watch = (CR-096) tickets reported in the period that are still open now. (CR-096) `rescheduledOpen` / `rescheduledClosed` = open / closed tickets whose expected date moved from one date to another at least once (เลื่อนแผน). Response = started (`assessed_at`) within 24 h of the report (measured: started, or not started and older than 24 h; team-handled not measured); `averageHours` = mean hours to start. Resolution met = Bangkok date of `resolved_at` ≤ expected date (measured: finished, or still open after it). Overdue = not ซ่อมเสร็จ and expected date < today; soon = today / tomorrow. Zone = building · floor (no other zone exists). `share` = % of the period's reported tickets.
~~`slaConfigured`, `canConfigure`, `slaDueOn`, `tickets.sla_*`~~ removed (CR-076, migration `20261209000001`).

---

## Error codes (module-wide)

| code | Status | Meaning | Thai message (shown in UI) |
|---|---|---|---|
| `UNAUTHENTICATED` | 401 | no / expired session | (redirect to S01 `?reason=expired`; S01 shows no reason, CR-089) |
| `QR_INVALID` | 404 | #65: not a genuine BAMBAM label (CR-094) | QR นี้ไม่ใช่ของ BAMBAM |
| `VALIDATION_FAILED` | 400 | field errors in `fields` | per field, from the screen spec |
| `FORBIDDEN` | 403 | role / ownership not allowed | คุณไม่มีสิทธิ์ทำรายการนี้ (action) · forbidden state (page) |
| `TICKET_NOT_FOUND` | 404 | | ไม่พบงานนี้ |
| `VIDEO_NOT_FOUND` | 404 / 422 | #67 no such clip · `videoId` not the caller's unattached upload (CR-099) | คลิปหมดอายุหรือไม่พบ กรุณาแนบคลิปใหม่ |
| `PHOTO_NOT_FOUND` | 404 / 422 | missing or not attachable | มีรูปที่อัปโหลดไม่สำเร็จ ลองใหม่หรือลบรูปนั้น |
| `PHOTO_TYPE_NOT_ALLOWED` | 400 | | รองรับเฉพาะไฟล์รูปภาพ |
| `PHOTO_TOO_LARGE` | 400 | | รูปนี้ใหญ่เกิน 10 MB |
| `PHOTO_STORAGE_FAILED` | 500 | upload or photo read when CPAC BOX fails (CR-098) | บันทึกรูปไม่สำเร็จ ลองใหม่อีกครั้ง |
| `MASTER_DATA_CHANGED` | 422 | category / symptom / floor changed | ข้อมูลบางอย่างเปลี่ยนไป กรุณาเลือกใหม่ |
| `TEAM_HANDLED_NOT_ALLOWED` | 403 | non-lead sent `teamHandled` | คุณไม่มีสิทธิ์ทำรายการนี้ |
| `NOT_TECHNICIAN` | 403 | technician-only action | เฉพาะช่างเท่านั้นที่ทำรายการนี้ได้ |
| `NOT_ADMIN_OWNER` | 403 | (CR-083) assess / resolve / repairer by an Admin who does not look after the job | เฉพาะ Admin ผู้ดูแลงานนี้เท่านั้นที่ดำเนินการได้ |
| `NOT_REPORTER` | 403 | confirm / send back by non-reporter | เฉพาะผู้แจ้งเท่านั้นที่ประเมินงานได้ |
| `TICKET_CLOSED` | 409 | ticket closed meanwhile | S08/S04: งานนี้ปิดไปแล้ว / เคสนี้ปิดไปแล้ว · S10/S17: งานนี้ถูกปิดไปแล้ว |
| `INVALID_STATE` | 409 | status moved on | งานนี้มีการเปลี่ยนแปลง โหลดข้อมูลล่าสุดให้แล้ว |
| `ASSET_CODE_TAKEN` | 409 | code used by another asset, active or not (CR-016) | รหัสนี้มีอุปกรณ์อื่นใช้แล้ว |
| `POINT_OUTSIDE_ROOM` | 422 | drop point not inside the room (CR-016) | วางอุปกรณ์ในห้องที่เลือกเท่านั้น |
| `FLOOR_NOT_FOUND` | 404 | (CR-016) | ไม่พบชั้นนี้ |
| `ASSESSMENT_REQUIRED` | 422 | resolve before assessing | ประเมินงาน (วันที่คาดว่าจะเสร็จ และผู้ดำเนินการ) ก่อนบันทึกผล |
| `REPAIRER_REQUIRED` | 422 | (CR-064) #10 on a `cpo` job (จัดหาผ่าน CPO) | งานนี้ยังจัดหาผ่าน CPO อยู่ ระบุผู้ซ่อมก่อนบันทึกผล |
| `CONTRACTOR_NOT_FOUND` | 404 / 422 | unknown, or inactive on resolve | ไม่พบช่างภายนอกนี้ หรือถูกปิดใช้งานแล้ว |
| `CONTRACTOR_TYPE_NOT_FOUND` | 422 | unknown type id | ประเภทช่างบางรายการไม่มีในระบบแล้ว เลือกใหม่อีกครั้ง |
| `ALREADY_FOLLOWING` | 409 | | คุณติดตามเคสนี้อยู่แล้ว |
| `NOT_TEAM_HANDLED` | 422 | hand over a non-team ticket | งานนี้มีการเปลี่ยนแปลง โหลดข้อมูลล่าสุดให้แล้ว |
| `ASSET_NOT_FOUND` | 404 | | ไม่พบอุปกรณ์นี้ (S03) · ไม่พบอุปกรณ์รหัสนี้ (S16) |
| `NOTIFICATION_NOT_FOUND` | 404 | | (silently refetch) |
| `NOT_TRANSFER_TARGET` / `NOT_TRANSFER_SENDER` | 403 | (CR-065) wrong Admin for #41–#43 | see CR-065 section |
| `TRANSFER_PENDING` / `TRANSFER_NOT_PENDING` | 409 | (CR-065) a transfer already waits / no longer waits | งานนี้มีการโยกที่รอรับอยู่แล้ว · การโยกงานนี้ไม่ได้รอรับแล้ว |
| `TRANSFER_TARGET_INVALID` | 422 | (CR-065) receiver is not an active Admin | ผู้รับไม่ใช่ Admin แล้ว เลือกคนอื่น |
| any other / network | 5xx | | ทำรายการไม่สำเร็จ ลองอีกครั้ง |
