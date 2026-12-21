# Car Booking — User flows

Status: APPROVED (2026-11-26)

<!-- Drafted from the owner's rough Ploishared flow and interview on 2026-11-26. The initial frontend slice covers F01–F02 only. -->

## Flow index

| ID | Flow | Actor | Priority | Screens |
|---|---|---|---|---|
| F01 | Find availability and submit a booking or maintenance request (CR-007, CR-021) | Employee | must | S01 Search and availability calendar, S02 Request type and request form |
| F02 | Track, cancel, pick up, and return own booking | Employee | must | S03 My bookings, S04 Booking detail |

## Deferred source flows

- Vehicle administration (source flow 3), including maintenance periods and calendar/queue details from flow 1 continuation, is deferred.
- The employee maintenance-request branch added by CR-007 is separate from vehicle administration and maintenance-period management.
- User-account administration (source flow 4) is excluded from this module's initial slice; it overlaps the existing Settings module and needs separate discovery.

---

## F01 — Find availability and submit a booking or maintenance request (CR-007)

- **Actor:** Employee with access to car booking (exact default role permissions are an open question).
- **Trigger:** Opens จองรถ and searches for a shared car.
- **Preconditions:** The employee is signed in. Vehicle and availability data are represented by frontend mocks in the initial implementation.
- **Outcome:** The employee submits a booking or vehicle-maintenance request in the mock UI and sees it awaiting approval. A booking creates one browser-session record shared by S01, S03, and S04. (CR-007, CR-027)

```mermaid
flowchart TD
  A[Open จองรถ] --> B{Own bookings exist?}
  B -- Yes --> C[Review own bookings]
  B -- No --> D[See no-bookings empty state]
  C --> E[Review monthly availability summary]
  D --> E
  E --> F[Select an available date]
  F --> G[Choose pickup and return date/time]
  G --> H[Select ดูรถว่าง]
  H --> I{Any cars available?}
  I -- No --> J[Review suggested nearby time ranges]
  J --> K[Choose a suggested range]
  K --> H
  I -- Yes --> L[Select an available car]
  L --> M{Choose request type in S02}
  M -- Booking --> N[Enter booking details and approver email]
  N --> O[Submit booking request]
  O --> P[Show request awaiting approval]
  M -- Maintenance --> Q[Enter maintenance details and approver]
  Q --> R[Submit maintenance request]
  R --> S[Show request awaiting approval]
```

Flow updated by CR-001 through CR-004, CR-007–CR-009, CR-020, CR-026, and CR-027.

**Steps**
1. The employee opens จองรถ and first sees all of their existing bookings, using the same records as S03. If there are none, show `ยังไม่มีรายการจองรถ`. The monthly availability summary follows this section and shows the current month or a future month. The first booking-bar item, `การจองของฉัน`, returns to this page; the other four items open S03 with the chosen group. Past dates are gray and disabled. A current or future date is green and selectable if at least one car is available at some time that day; it is red and disabled only when no car is available at any time that day. Selecting an available date only selects it; the summary does not open vehicle results. The page links to หน้าแรก and แจ้งซ่อม. (CR-001, CR-002, CR-004, CR-008, CR-009, CR-026)
2. The employee selects an available date. Pickup date/time is automatically set to the selected date at 08:00 and remains editable; return date/time is automatically set to the next day at 17:00 and remains editable. The employee can adjust the return range before selecting `ดูรถว่าง`. Selecting a date alone does not show vehicle results. Direct date/time search is removed. (CR-001, CR-002, CR-003, CR-004)
3. After the employee searches, the UI shows cars available for the requested range. A green date may still have no cars for the exact range selected if cars are available at other times that day; in that case, the UI offers nearby time ranges from the rough source flow. Choosing a suggestion lets the employee search again. (CR-001, CR-002)
4. The employee selects an available car and reviews its registration plate. S02 opens with the title `ยืนยันการจองรถ`, the `จองรถ` option selected on the left, and the booking form shown immediately; `ซ่อมบำรุงรถ` remains available on the right. (CR-007, CR-020, CR-021)
5. The booking form is the default and shows only the existing booking fields (excluding `เป้าหมายการใช้รถ`) with the approver email entered as free text for this request. Keep both type choices visible; selecting `จองรถ` shows this form and preserves its values when switching. A successful mock submission creates one browser-session booking record with the selected car, booking period, and entered form values, then immediately shows it in S01 and S03 with the existing summary, status, detail link, and eligible cancellation action. S04 shows the submitted form values. Booking records remain browser-local; the phone default is saved independently through the authenticated contact API before recording the booking. (CR-003, CR-007, CR-020, CR-021, CR-027, CR-032)
6. If the employee selects `ซ่อมบำรุงรถ`, show only the maintenance form for `รายละเอียดการซ่อมบำรุง` and `ผู้อนุมัติ`; update the title to `ส่งคำขอซ่อมบำรุงรถ`. Keep both type choices visible so the employee can switch forms. The employee enters the approver email and the UI appends `@scg.com`. Submitting shows that the maintenance request is awaiting approval. Required-field validation and persistence are not defined. (CR-007, CR-020, CR-021)

**Edge cases**

| Case | What the user sees / what happens |
|---|---|
| No car available in the selected range | Show nearby suggested time ranges; the selected date may remain green if a car is available at another time that day. Exact suggestion rules are undefined. (CR-002) |
| Required booking field is missing | Show field-level validation; the required-field list must be confirmed from the source form. |
| Approver email is malformed or not eligible | ✏️ Validation rules are not defined. |
| Search or submit fails | ✏️ Frontend mock behavior can show a retryable error; real API behavior is out of scope. |
| Maintenance request fields are incomplete | Required/optional validation for the maintenance form is not defined. (CR-007) |
| User lacks car-booking access | Use the existing forbidden-state pattern; default role permissions need confirmation. |

**Business rules**

- BR-F01-1: A booking request requires approval and is shown as awaiting approval after submission.
- BR-F01-2: The requester enters an approver email for every request; it is not prefilled from a saved address.
- BR-F01-3 (CR-027): The first frontend implementation uses mock data only; a successful booking mock is stored in the browser session and shared by S01, S03, and S04, with no server/API persistence.
- BR-F01-4 (CR-002): Availability suggestions are shown when the requested time range has no available car, even if a car is available at another time on the selected date; how nearby ranges are selected is undefined.
- BR-F01-5 (CR-001, CR-002, CR-004): The monthly availability summary is the only date-finding method. It shows the current month and future months; past dates are gray and disabled. Dates with no car available at any time that day cannot be selected, and changing month cannot navigate to a past month.
- BR-F01-6 (CR-001, CR-002, CR-003, CR-004): Selecting an available date does not show vehicles. It fills pickup date/time with the selected date at 08:00 and return date/time with the following day at 17:00; both ranges can be edited. Select `ดูรถว่าง` before results appear.
- BR-F01-7 (CR-001, CR-002, CR-003): Availability status uses green when at least one car is available at some time that day and red when none are available at any time that day. Calendar cells show only the day number; retain accessible status names for screen readers without visible status labels.
- BR-F01-8 (CR-001): Each available vehicle shows its registration plate; the initial UI uses mock registration data.
- BR-F01-9 (CR-007, CR-020, CR-021): After selecting a vehicle, S02 shows side-by-side `จองรถ` and `ซ่อมบำรุงรถ` choices in the `ยืนยันการจองรถ` panel. `จองรถ` is selected by default and its fields appear immediately; selecting `ซ่อมบำรุงรถ` switches the visible form and title. The employee can switch types without leaving the panel, and values are retained.
- BR-F01-10 (CR-007): The maintenance form asks for maintenance details and an approver email, appends `@scg.com`, and shows awaiting-approval feedback after mock submission. Required-field validation and persistence are undefined.
- BR-F01-11 (CR-026): S01 shows all existing bookings belonging to the current employee before the monthly availability summary, reusing the same booking records as S03. If there are no records, show `ยังไม่มีรายการจองรถ`; do not create duplicate booking data or expose other employees' records.
- BR-F01-12 (CR-027): A successful booking mock adds one record with the selected vehicle, period, and S02 form values; S01/S03 show the same summary and status, `ดูรายละเอียด` opens S04 with submitted values, and cancellation updates the shared session record using the existing pre-pickup confirmation logic.
- BR-F01-13 (CR-030, CR-032): Default S02's contact phone from BAMBAM saved contact data, initially imported from Ploishared by email (owner confirmed 2026-12-15). The employee can edit it; a confirmed save adds or updates their BAMBAM phone for subsequent bookings. No source MySQL writes. Contact persistence is real; booking records remain the existing browser-local preview. Phone-save failure preserves the form and creates no local booking. AOK remains read-only.
- BR-F01-14 (CR-031, CR-032): Default S02 Cost Center from the latest source booking's nonblank Cost Center imported into BAMBAM and matched by email. If no BAMBAM Cost Center exists, fill it from verified RMC SSO `COSTCENTER_PAYMENT` at login. Preserve existing values; if both are missing, leave the required field empty for entry. Late loading cannot replace user edits.

**Open questions**

- What is the exact set of required booking fields shown in the source PDF?
- How does the approver receive and act on the request? Is approval performed inside BAMBAM or elsewhere?
- Which statuses and transitions exist after awaiting approval (approved, rejected, etc.)?
- What does “nearby” mean for suggested time ranges?
- Which maintenance fields are required, and how should a maintenance request be persisted and managed after the mock flow?

---

## F02 — Track, cancel, pick up, and return own booking

- **Actor:** Employee who requested the booking.
- **Trigger:** Opens a booking-status tab from S01 to review or manage a booking; `การจองของฉัน` returns to the S01 calendar. (CR-008, CR-009)
- **Preconditions:** The employee has at least one booking request or booking in the mock data.
- **Outcome:** The employee can review the same booking in S01/S03, inspect its submitted values in S04, cancel before pickup, record pickup mileage, and record return mileage and four vehicle-side photos. (CR-027)

```mermaid
flowchart TD
  A[Select a status group on S01] --> B[Review own bookings in S03]
  B --> C[Open booking detail]
  C --> D{Before pickup?}
  D -- Yes --> E{Cancel booking?}
  E -- Yes --> F[Confirm cancellation]
  F --> G[Show cancelled booking]
  E -- No --> H{Pickup now?}
  H -- Yes --> I[Enter pickup odometer]
  I --> J[Show booking in use]
  H -- No --> B
  D -- No --> K[Record return]
  J --> K
  K --> L[Enter return odometer and four side photos]
  L --> M[Show returned booking]
```

**Steps**
1. The employee views their own booking list in S03 or the unfiltered personal list above the calendar in S01. Both use the same browser-session booking records; new mock bookings appear in both. From S01, the first booking-bar item `การจองของฉัน` returns to this page; the other four items open S03 with the selected group and filter the same user's list. The groups are `การจองทั้งหมด`, `รออนุมัติ/รอรับรถ`, `ยืนยันแล้ว/คืนรถแล้ว`, and `ยกเลิก/ไม่อนุมัติ`. (CR-008, CR-009, CR-026, CR-027)
2. The employee opens a booking's details in S04 to review the vehicle, status, and values entered in S02; the detail link keeps the selected status group as its return destination. (CR-015, CR-027)
3. Before pickup, the employee may cancel while the booking is pending approval or approved. In the `รออนุมัติ/รอรับรถ` group, select `ยกเลิก` on an eligible booking; a confirmation dialog precedes cancellation. Choosing not to confirm leaves the booking unchanged. (CR-009)
4. At pickup, the employee records the odometer reading.
5. At return, the employee records the odometer reading and uploads four vehicle-side photos.

**Edge cases**

| Case | What the user sees / what happens |
|---|---|
| No bookings | Show an empty state and a way to start a booking request. |
| Cancellation attempted after pickup | Do not offer cancellation; continue with the return flow. |
| Odometer is missing or invalid | ✏️ Validation limits are undefined. |
| One or more return photos are missing or fail to upload | ✏️ Required photo count behavior and retry behavior need confirmation. |
| Booking is not owned by the current employee | Do not expose it in the personal list; direct-route behavior follows the forbidden/not-found pattern. |

**Business rules**

- BR-F02-1: Employees can view and manage only their own bookings.
- BR-F02-2: A requester may cancel a booking before pickup, whether it is awaiting approval or already approved.
- BR-F02-3: Pickup records an odometer reading.
- BR-F02-4: Return records an odometer reading and four vehicle-side photos.
- BR-F02-5 (CR-008): S03 groups the current employee's bookings into `การจองทั้งหมด`, `รออนุมัติ/รอรับรถ`, `ยืนยันแล้ว/คืนรถแล้ว`, and `ยกเลิก/ไม่อนุมัติ`. Mapping these groups to persisted lifecycle states and transitions remains open.
- BR-F02-6 (CR-009): The first booking-bar item `การจองของฉัน` opens the S01 calendar; the other four items open S03 with the selected group. On the pending / waiting-pickup group, show a cancellation action only before pickup and require confirmation. The mockup cancellation is local only.

**Open questions**

- Are the four return photos mandatory, and what sides/views do they represent?
- What mileage validation is required (non-negative, greater than pickup, other)?
- Are there notifications or other post-return actions?
- Which persisted lifecycle states belong to each of the four S03 status groups? (CR-008)
