# Car Booking — Users

Status: APPROVED (2026-11-26)

<!-- Drafted from 00-brief.md and the owner's interview and flow review on 2026-11-26. Unknowns remain explicit. -->

## Persona: Employee requesting a shared car (`employee`)

- **Who:** A BAMBAM employee who needs to request a shared car.
- **Where and on what:** Mobile and desktop; primary device and travel context are not yet confirmed.
- **How often:** ✏️
- **Jobs to be done:** Find an available car for a time range, submit a request to an approver, track its status, cancel before pickup when plans change, and record vehicle pickup and return.
- **A day with this task:** The employee opens จองรถ, searches for a date/time range, reviews available cars or suggested nearby times, selects a car, enters the booking details and approver email, then follows the request in ข้อมูลของฉัน. Before pickup, the employee may cancel a pending or approved booking. At pickup, the employee records the odometer; at return, the employee records the odometer and uploads four vehicle-side photos.
- **Frustrations today:** ✏️ Current process and pain points are not yet known.
- **Success looks like:** ✏️
- **Words they use:** จองรถ, รายการจอง, รับรถ, คืนรถ, เลขไมล์, ผู้อนุมัติ

## Persona: Booking approver (email entered per request)

- **Who:** ✏️ The requester enters an approver email for each booking. The approver's relationship to the requester and whether they are a BAMBAM user are unknown.
- **Where and on what:** ✏️
- **Jobs to be done:** ✏️ Approval is required, but the approver's action and experience are not included in the initial employee frontend scope.

## Anti-persona

- Vehicle fleet administrators and BAMBAM user administrators are not part of the initial employee-facing frontend slice.
- Do not assume the approver is an `admin`, a supervisor, or a specific BAMBAM role based only on the entered email.

## Roles and permissions

| Action | Employee (`employee`) | Approver |
|---|---|---|
| Search available cars and submit own booking request | ✏️ Access permission needs confirmation | ❌ |
| View own bookings and details | ✏️ Access permission needs confirmation | ❌ |
| Cancel own booking before pickup while pending or approved | ✅ | ❌ |
| Record pickup and return details for own booking | ✅ | ❌ |
| Approve or reject a booking | ❌ | ✏️ Approval experience and authorization are undefined |

## Open questions

- Which BAMBAM roles receive `car_booking.use` by default?
- Is the approver email validated against BAMBAM users, or may it be any email address?
- What device is primary for employees, and what measurable success criterion should the UI meet?
