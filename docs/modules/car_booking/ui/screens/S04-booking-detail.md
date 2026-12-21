# S04 — Booking detail

Status: APPROVED (2026-11-27)

- **Flows:** F02 steps 2–5 (see ../../02-flows.md)
- **Persona:** Employee reviewing or managing their own car booking (see ../../01-users.md)
- **Purpose of this screen:** Show one booking's identity, requester, approver, request and pickup details, then provide the applicable F02 cancellation, pickup, or return actions. (CR-015, CR-018)
- **Route:** Car Booking detail view; production route to be finalized in the stage plan
- **Mockup:** `../mockups/S04-booking-detail.html`
- **Data:** Illustrative local Toyota booking records and browser-session mock submissions from S02, requester/approver identities, and pickup-event metadata. Values entered in a new booking form are displayed here. Real data sources and lifecycle mapping need the API contract. (CR-018, CR-027)

## Layout — mobile first

1. Reuse the BAMBAM navigation and five-item booking bar from S01/S03. Show a breadcrumb and `กลับไปรายการ` link that returns to the S03 status group used to open this record; after a mock F02 action changes its status, return to the updated group. (CR-015)
2. Keep the detail content in one readable vertical column, centred at a maximum width consistent with the design system. Stack the vehicle summary, request information, next-action section, and completed-return information. Do not use a side-by-side detail layout. (CR-015)
3. Show the vehicle name, registration plate, booking period, and text status together in a summary panel. Status is never conveyed by colour alone. (CR-015)
4. Show the `CB` booking number in the vehicle summary, using the same number as the matching S03 card. Sample numbers are illustrative; production numbers come from the data source. (CR-018)
5. Show requester name, email, contact phone, and Cost Center in a `ข้อมูลผู้จอง` section. Show destination province, destination, and optional additional details in `ข้อมูลคำขอ`. Show approver name and email in `ข้อมูลผู้อนุมัติ`. Requester and approver identity sources remain for the API contract; do not add form inputs to S02. (CR-018)
6. Show read-only pickup evidence (pickup time, recipient, and pickup odometer) after pickup in `กำลังใช้งาน` and `คืนรถแล้ว`; do not show mileage before pickup or in pending/cancelled/not-approved states. Pickup time and recipient come from pickup-event metadata, not manual inputs. Show return odometer and photos only when returned. (CR-018)
7. Show the applicable F02 actions by status:
   - Awaiting approval: show the pending status and allow cancellation before pickup.
   - Approved (`ยืนยันแล้ว`): show requester, request, approver details, and read-only pickup/return odometer summary (without mileage input); allow cancellation before pickup. (CR-025)
   - Waiting pickup (`รอรับรถ`): show the pickup-odometer input and cancellation before pickup.
   - In use: show the return-odometer input and four photo upload slots.
   - Returned: show the recorded pickup time, recipient, pickup / return odometers, and four photo slots as read-only examples. (CR-018)
   - Cancelled or not approved: show a read-only outcome with no further action.
8. Require confirmation before cancelling. Do not show cancellation after pickup. (CR-015)
9. Keep odometer bounds/validation and return-photo requiredness/view rules undefined. Show four photo slots per F02, but do not label them required or assign vehicle sides until the open questions in F02 are answered. (CR-015)
10. The mockup may preview cancellation, pickup, and return transitions using browser-session-only sample state; pickup time and recipient are generated as local event metadata. It does not persist requests to a server or define production persistence. (CR-015, CR-018)

## Components

| Area | Component (design-system.md) | Notes |
|---|---|---|
| Vehicle summary | Card + status badge | Vehicle, plate, booking number, booking period, and text status (CR-018) |
| Requester / approver | Stacked labelled values | Requester name/email/phone/Cost Center and approver name/email; identity data sources remain for the API contract (CR-018) |
| Request details | Stacked labelled values | Destination province, destination, and optional details |
| Pickup / return | Labelled inputs and file fields | Actions follow F02; mileage validation bounds and photo requirements remain open |
| Cancellation | Destructive outline button + confirmation dialog | Only before pickup |
| Pickup / return evidence | Read-only labelled values + photo placeholders | Pickup time/recipient/odometer after pickup; return odometer and four generic slots after return; no assumed photo angles (CR-018) |
| Navigation | Shared app shell and booking bar | Back link returns to the originating S03 group |

## Content and copy

| Element | Text |
|---|---|
| Page title | รายละเอียดการจอง |
| Back action | กลับไปรายการ |
| Vehicle summary | ชื่อรถ · ทะเบียน · รหัสการจอง · ช่วงเวลาจอง · สถานะ (CR-018) |
| Requester details | ชื่อ · อีเมล · เบอร์โทรศัพท์ · Cost Center (CR-018) |
| Request details | จังหวัดปลายทาง · จุดหมาย · รายละเอียดเพิ่มเติม |
| Approver details | ชื่อ · อีเมล (CR-018) |
| Pickup field | เลขไมล์ ณ วันรับรถ (กม.) |
| Pickup evidence | เวลารับรถ · ผู้รับรถ · เลขไมล์ ณ วันรับรถ (CR-018) |
| Pickup action | บันทึกเลขไมล์รับรถ |
| Return field | เลขไมล์ ณ วันคืนรถ (กม.) |
| Return photo slots | รูปภาพ 1 · รูปภาพ 2 · รูปภาพ 3 · รูปภาพ 4 |
| Return action | บันทึกการคืนรถ |
| Cancel action | ยกเลิกการจอง |
| Cancel confirmation | ยืนยันการยกเลิก · ต้องการยกเลิกการจองรถคันนี้ใช่หรือไม่? |
| Not found / forbidden | ไม่พบรายการจอง · ไม่มีสิทธิ์ดูรายการนี้ |

## States

| State | What shows |
|---|---|
| Loading | Skeleton summary and detail panels |
| Empty / not found | `ไม่พบรายการจอง` and a link back to S03 |
| Error | Retryable detail-loading error |
| Forbidden | Do not reveal booking details; provide a link back to S03 |
| Pending approval | Requester, request, approver details, status, and cancel action; no pickup mileage |
| Waiting pickup / approved | Requester, request, approver details, pickup odometer action, and cancel-before-pickup action; no pickup mileage until pickup is recorded (CR-018) |
| In use | Requester, request, approver details, read-only pickup time/recipient/odometer, return odometer and four photo inputs (CR-018) |
| Returned | Requester, request, approver details, and read-only pickup time/recipient plus pickup / return odometers and photos (CR-018) |
| Cancelled / not approved | Requester, request, approver details, and read-only outcome; no pickup mileage |

## Interactions

- Select `ดูรายละเอียด` on an S01 or S03 card → load the matching booking and its request fields, including values entered in S02 for session-created bookings; keep the originating status group as the back destination. (CR-015, CR-027)
- Show the same booking number as the S03 card; render requester, approver, and pickup-event values from the booking detail data. (CR-018)
- Open a pending or approved booking before pickup → show cancellation with a confirmation dialog. Confirming updates only the browser-session mock state; declining leaves the record unchanged. (CR-015)
- On an eligible pickup action → enter a pickup odometer reading; record the local event time and current requester as recipient metadata, then preview `กำลังใช้งาน` with the read-only pickup evidence. (CR-015, CR-018)
- On an in-use booking → enter the return odometer and select up to four illustrative photo files; preview the returned state. Photo-count validation remains undefined. (CR-015)
- Return to S03 → show the same mock record in the matching status group while the browser session remains open; use the updated group after a status transition. (CR-015)
- A missing or invalid record shows the not-found state; a forbidden preview reveals no booking data. (CR-015)

## Acceptance checklist

- [ ] Each S03 status group can open the corresponding booking in S04 and return to the same group unless an F02 action moved the record to another group.
- [ ] A booking created in S02 opens from S01/S03 and shows the submitted phone, destination province, destination, Cost Center, optional details, and approver in the matching S04 sections. (CR-027)
- [ ] Vehicle, booking period, status, and every S02 booking-request field are readable in a single-column responsive layout.
- [ ] S04 shows the matching S03 booking number, requester name/email/phone/Cost Center, and approver name/email. (CR-018)
- [ ] Pickup time, recipient, and odometer appear after pickup in `กำลังใช้งาน` and `คืนรถแล้ว`; pickup mileage is absent before pickup and for cancelled/not-approved records. (CR-018)
- [ ] Return odometer and photo evidence remain visible only for returned bookings.
- [ ] Pending and approved pre-pickup bookings expose cancellation with confirmation; in-use and terminal states do not.
- [ ] Pickup and return actions show the F02 odometer fields; return shows four generic photo slots without invented requiredness or angles.
- [ ] Local preview transitions work without API or database persistence.
- [ ] Loading, error, forbidden, and not-found states are represented.
- [ ] No horizontal overflow and all action targets remain usable at 320px and desktop widths.

## Open questions

- What odometer validation rules apply?
- Are all four return photos mandatory, and what vehicle views should they show?
- What persistent lifecycle states and S03 groups will the API return?
- Which authenticated profile/directory fields provide requester and approver names/emails, and how will pickup-event metadata be exposed by the future API contract? (CR-018)
