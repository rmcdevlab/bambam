# S02 — Request type and vehicle request form (CR-007)

Status: APPROVED (2026-11-26)

- **Flows:** F01 steps 4–6 (see ../../02-flows.md) (CR-007)
- **Persona:** Employee requesting a shared car on mobile or desktop (see ../../01-users.md)
- **Purpose of this screen:** Let the employee submit a booking for the selected vehicle by default or switch to a maintenance request from within the booking-confirmation panel, then show mock awaiting-approval feedback. (CR-007, CR-020, CR-021)
- **Route:** `/(app)/car-booking` (dialog opened from S01)
- **Mockup:** `../mockups/S01-availability.html` (open a vehicle's `จองรถคันนี้` action)
- **Data:** Vehicles and booking records remain the browser-local preview (CR-027). Saved phone/Cost Center use the authenticated own-contact API and PostgreSQL; phone persistence and verified SSO fallback are implemented under CR-032.

## Layout — mobile first

1. Open a labelled dialog from S01 with the title `ยืนยันการจองรถ`. Show the selected vehicle and two side-by-side choices, `จองรถ` on the left and `ซ่อมบำรุงรถ` on the right. Select `จองรถ` by default and show its request fields immediately. Use a bottom-sheet presentation on phones and a centred dialog on desktop. On phones, adapt the dialog to the dynamic viewport and keep focused fields and actions reachable while the native province selector or keyboard is open. Keep the native select; the operating system controls its picker/keyboard size. (CR-003, CR-007, CR-020, CR-021)
2. Keep both choices visible at the top. Mark the selected choice accessibly and show only its matching form below; allow switching types without leaving the dialog or clearing the other form's entered values. Keep the title `ยืนยันการจองรถ` for booking and change it to `ส่งคำขอซ่อมบำรุงรถ` for maintenance. (CR-020, CR-021)
3. With `จองรถ` selected by default, show the booking period summary and existing booking form. Start with a compact summary of the selected vehicle and registration plate. Show the registration plate on the preceding S01 vehicle card as well. (CR-001, CR-007, CR-020, CR-021)
4. Stack booking fields vertically in this order:
   - `เบอร์โทรศัพท์ติดต่อ` (required, editable); default from BAMBAM saved phone matched by the authenticated user's email. If absent, leave blank. Confirmed save adds/updates the phone for future bookings; initial source is Ploishared, with no writes back to MySQL. (CR-030, CR-032)
   - `จังหวัดปลายทาง` (required)
   - `จุดหมาย` (required)
   - `Cost Center` (required, editable); default from the latest imported booking Cost Center matched by email. If missing in BAMBAM, use verified SSO `COSTCENTER_PAYMENT` at login; if still absent, leave blank. Do not replace an in-progress edit with a late response. (CR-031, CR-032)
   - `รายละเอียดเพิ่มเติม` (optional)
   - `ผู้อนุมัติ` (required; free-entry email with the `@scg.com` suffix shown in the source flow)
5. If the employee chooses `ซ่อมบำรุงรถ`, show a maintenance request form with `รายละเอียดการซ่อมบำรุง` and `ผู้อนุมัติ`. The employee enters the approver email and the UI appends `@scg.com`. Required-field validation is not defined. (CR-007, CR-020)
6. Keep `ยกเลิก` and the matching submit action visible at the bottom of the dialog. The employee can change type using the two choices at the top. (CR-007, CR-020)
7. On valid booking submit, create one browser-session mock record from the selected vehicle, period, and entered booking form values; close the dialog, show `ส่งคำขอจองรถแล้ว · สถานะ: รออนุมัติ`, and immediately show the record in S01 and S03. The list card keeps its existing summary/status with `ดูรายละเอียด` and eligible pre-pickup cancellation; S04 displays the entered values. Booking records remain browser-local; confirmed submission first saves the phone through the own-contact API, with failures preserving the form and creating no booking. Maintenance submission remains a mock awaiting-approval interaction. (CR-007, CR-027, CR-032)

## Components

| Area | Component (design-system.md) | Notes |
|---|---|---|
| Dialog | Dialog / phone bottom sheet | Keep focus within the dialog |
| Request type | Two side-by-side selectable actions | `จองรถ` on the left and `ซ่อมบำรุงรถ` on the right; remain visible above the selected form (CR-007, CR-020) |
| Booking summary | Card | Vehicle and selected date/time range |
| Booking fields | Labelled form fields | Existing fields and validation remain unchanged |
| Maintenance fields | Labelled form fields | Maintenance details and approver; approver uses free-entry email with `@scg.com` suffix; required-field validation is undefined (CR-007) |
| Actions | Outline + primary buttons | One primary action |
| Success | Inline alert / toast | State clearly says `รออนุมัติ` |

## Content and copy (exact Thai text)

| Element | Text |
|---|---|
| Initial title | ยืนยันการจองรถ (CR-020) |
| Request type choices | จองรถ (ซ้าย) · ซ่อมบำรุงรถ (ขวา) (CR-007, CR-020) |
| Initial selection | จองรถ; show the booking form immediately (CR-021) |
| Booking title | ยืนยันการจองรถ |
| Booking required fields | เบอร์โทรศัพท์ติดต่อ · จังหวัดปลายทาง · จุดหมาย · Cost Center · ผู้อนุมัติ (CR-003) |
| Booking optional field | รายละเอียดเพิ่มเติม |
| Maintenance title | ส่งคำขอซ่อมบำรุงรถ (CR-007) |
| Maintenance fields | รายละเอียดการซ่อมบำรุง · ผู้อนุมัติ (CR-007) |
| Cancel button | ยกเลิก |
| Submit button | ยืนยัน |
| Booking success feedback | ส่งคำขอจองรถแล้ว · สถานะ: รออนุมัติ |
| Loading saved defaults | กำลังโหลดเบอร์โทรและ Cost Center... (CR-032) |
| Defaults load failure / retry | โหลดเบอร์โทรและ Cost Center ไม่สำเร็จ กรุณาลองใหม่ / ลองใหม่ (CR-032) |
| Own-contact forbidden | คุณไม่มีสิทธิ์ใช้บริการจองรถ (CR-032) |
| Missing authenticated email | บัญชีนี้ยังไม่มีอีเมล กรุณาติดต่อผู้ดูแลระบบ (CR-032) |
| Read-only defaults | โหมดอ่านอย่างเดียว ดูข้อมูลได้ แต่ยังบันทึกเบอร์โทรและส่งคำขอไม่ได้ (CR-032) |
| Save in progress | กำลังบันทึก... (CR-032) |
| Phone save failure | บันทึกเบอร์โทรไม่สำเร็จ กรุณาลองใหม่ ข้อมูลที่กรอกยังอยู่ครบ (CR-032) |
| Maintenance success feedback | ส่งคำขอซ่อมบำรุงแล้ว · สถานะ: รออนุมัติ (CR-007) |

## States

| State | What shows |
|---|---|
| Loading | Submit button is busy and fields remain visible |
| Empty | Not applicable; the dialog is opened for a selected vehicle |
| Error | Booking field-level validation; mock submit failure preserves entered values |
| Forbidden | Inherited from S01; do not allow opening the dialog without service access |
| Contact loading/error | Load only the current user's saved phone/Cost Center; never replace a user edit with a late response. Preserve input on failure and show retry. Phone-save failure prevents submission success; AOK remains read-only. (CR-030, CR-032) |
| Booking success feedback | Dialog closes; show `ส่งคำขอจองรถแล้ว · สถานะ: รออนุมัติ` |
| Maintenance success feedback | Dialog closes; show `ส่งคำขอซ่อมบำรุงแล้ว · สถานะ: รออนุมัติ` (CR-007) |

## Interactions

- Open from S01 → show the `ยืนยันการจองรถ` title, selected vehicle, and side-by-side type choices; select `จองรถ` and show its booking-period summary and form immediately. (CR-007, CR-020, CR-021)
- Choose `จองรถ` → mark the left choice selected and show the booking-period summary and booking form below the choices.
- Choose `ซ่อมบำรุงรถ` → mark the right choice selected, change the title to `ส่งคำขอซ่อมบำรุงรถ`, and show maintenance details and approver fields; append `@scg.com` to the approver email. (CR-007, CR-020, CR-021)
- Choose the other type while a form is open → switch to its fields and retain the current form's entered values. (CR-020)
- On submit, show the matching awaiting-approval feedback. (CR-007)
- Submit booking with missing required fields → show inline errors and focus the first invalid field.
- Submit valid booking mock details → create one browser-session record with the selected vehicle, period, and all entered form values; close the dialog and show awaiting-approval feedback. The same record appears in S01/S03, and S04 shows its details. (CR-027)
- Submit a maintenance mock request → close the dialog and show awaiting-approval feedback; no persistence. Required-field validation is not defined. (CR-007)
- Cancel or close → return to S01 without creating a request.

## Acceptance checklist

- [ ] Selected vehicle and registration plate are visible before submission. (CR-001)
- [ ] The initial `ยืนยันการจองรถ` panel shows `จองรถ` selected on the left, `ซ่อมบำรุงรถ` on the right, and the booking form visible immediately. (CR-020, CR-021)
- [ ] Both choices remain visible after selection, show the selected state accessibly, and reveal only the matching form. Switching types preserves each form's entered values. (CR-020)
- [ ] The maintenance choice changes the title to `ส่งคำขอซ่อมบำรุงรถ`. (CR-020)
- [ ] Booking fields and validation remain unchanged.
- [ ] The maintenance form has maintenance details and an approver email field with an `@scg.com` suffix; submitting shows awaiting-approval feedback. (CR-007)
- [ ] Dialog supports keyboard focus and a mobile bottom-sheet layout that adapts to the dynamic viewport; focused fields remain reachable while the native province selector/keyboard is open. (CR-003)
- [ ] Booking validation preserves entered values; successful mock submission clearly indicates pending approval and adds one shared session record to S01/S03; S04 shows the entered values. (CR-027)
