# ระบบจองรถ — Brief

<!-- ✏️ คุณกรอกไฟล์นี้ (หรือแนบเอกสาร requirement ไว้ในโฟลเดอร์ attachments/ แล้วเขียนสรุปสั้นๆ ตรงนี้)
     ไม่ต้องสมบูรณ์ Claude จะสัมภาษณ์เพิ่มใน /discovery -->

## Known so far

- เป็น 1 ใน 3 ระบบของ BAMBAM ใช้ผู้ใช้และ role ชุดเดียวกับระบบอื่น (D-003, D-004)
- BAMBAM POC เดิมแค่ลิงก์ออกไปจองรถที่ Ploishared (flow F18 ใน `../repair/attachments/BAMBAM-User-Flow02.html`). The owner now wants an internal BAMBAM booking experience.
- A rough Ploishared flow was provided on 2026-11-26. The initial frontend scope is employee booking and personal booking management only (flows 1–2 in that source).
- First frontend implementation is mock-only; no backend or persistence is included.

## Goal

Let employees find an available shared car, submit a booking or vehicle-maintenance request for approval, and manage the booking through pickup and return. (CR-007)

## Problem today

✏️ Current booking process and its pain points are not yet documented.

## Users (rough)

- Employees requesting shared cars.
- The approver is identified by an email entered for each booking request. The approver's role and approval experience are not yet defined.

## Features (must have)

- Find availability primarily through a calendar (the preferred local workflow), while also supporting direct date/time-range search; when none are available, suggest nearby time ranges.
- Select a car and submit a booking request with the fields shown in the supplied flow, including a free-entry approver email.
- After selecting a car, choose whether to book it or submit a maintenance request; the maintenance form asks for maintenance details and an approver. (CR-007)
- Track the request and booking in personal booking lists and details, grouped by the four status tabs on S01/S03. (CR-008)
- Allow the requester to cancel before pickup, both while pending and after approval.
- Record pickup mileage; record return mileage and four vehicle-side photos.

## Nice to have (later)

- Vehicle administration, including vehicle maintenance periods and calendar/queue details (source flow 1 continuation and flow 3). The employee maintenance-request branch added by CR-007 is separate from fleet administration.

## Out of scope

- Vehicle administration and user-account administration are excluded from the initial employee frontend scope. User-account administration overlaps the existing Settings module and needs separate discovery.
- Backend, database, notifications, and persistent booking data are excluded from the initial frontend-only mock.

## Existing user flow (optional)

See the user-provided `ploishared-flow-dialogs.pdf` (2026-11-26). It contains four rough flows: search/book, track/manage bookings, vehicle administration, and user-account administration. The first frontend slice uses only the first two; see `02-flows.md`.

## Constraints

- Keep the initial implementation frontend-only with mock data.
- The booking form fields should follow the supplied flow; the exact required-field list still needs confirmation. The maintenance form asks for maintenance details and an approver email with `@scg.com`; required-field validation and persistence are not defined. (CR-007)
- Approval is required, but the approver action and status lifecycle are not defined yet.

## Attachments

- `ploishared-flow-dialogs.pdf` — user-provided rough Ploishared booking and administration screen flows (not copied into this repository).
