# S03 — My bookings

Status: APPROVED (2026-11-27)

- **Flows:** F02 steps 1–2 (see ../../02-flows.md)
- **Persona:** Employee reviewing or managing their own car requests (see ../../01-users.md)
- **Purpose of this screen:** Show the employee's bookings, let them filter by the four status groups from S01, open a booking detail, and cancel eligible bookings before pickup. (CR-008, CR-009, CR-015)
- **Route:** Car Booking view; production route to be finalized in the stage plan
- **Mockup:** `../mockups/S03-my-bookings.html`
- **Data:** Illustrative local Toyota records plus newly submitted browser-session mock bookings shared with S01; booking-number examples use the `CB` prefix (CR-014, CR-017, CR-027). The API-supplied booking-number source and sequence are pending.

## Layout — mobile first

1. Use the shared BAMBAM navigation and show the five-item booking bar at the top of the page, above the breadcrumb. Put a distinct outlined icon before each visible text label, matching the repair icon's stroke style; hide decorative SVGs from assistive technology. Its first link, `การจองของฉัน`, returns to S01; the remaining four links select the booking group shown in S03. (CR-008, CR-009, CR-011)
2. Set the page title, current breadcrumb, and browser title to match the selected group:
   - All bookings: `รายการจองทั้งหมดของฉัน`
   - Pending / waiting pickup: `รายการรออนุมัติ/รอรับรถ`
   - Confirmed / returned: `รายการยืนยันแล้ว/คืนรถแล้ว`
   - Cancelled / not approved: `รายการยกเลิก/ไม่อนุมัติ` (CR-009, CR-010)
3. Show one vertical list of the current employee's bookings, including browser-session submissions from S02. Every card uses the same content order: car icon on the left; vehicle name with its text status visually anchored beside it, wrapping to a left-aligned line beneath when needed; a compact `รหัสการจอง` line; registration plate and province; booking date/time on its own line. On narrow phones, use a compact status badge and smaller date-range typography; preserve the full status, date, and time without clipping. Keep card actions aligned at the lower-right. The `ดูรายละเอียด` link opens the matching S04 record with submitted request values while retaining the selected status group and has no underline at rest or hover. (CR-015, CR-016, CR-017, CR-019, CR-027)
4. Selecting a status group filters the same employee's list. The active group is visually selected and exposed accessibly. (CR-008)
5. Keep list cards in a single column on phone and desktop. Do not expose other employees' bookings.
6. Keep cards visually balanced and compact across status groups and screen widths. Do not remove the left car icon or combine the booking number, plate/province, or booking date/time into an ambiguous line. (CR-015, CR-016, CR-017)
7. For the `รออนุมัติ/รอรับรถ` filter, show `ยกเลิก` only on bookings that have not been picked up. Ask for confirmation before cancellation; do not offer cancellation after pickup. On mobile, keep `ยกเลิก` as the rightmost action at the lower-right of its card with comfortable inset spacing. Keep both actions at a 44px minimum touch target; the compact inline desktop action group is the CR-015 update. (CR-009, CR-012, CR-015)

## Components

| Area | Component (design-system.md) | Notes |
|---|---|---|
| Booking navigation | Segmented links with outlined icons | Distinct icon before each text label, in the repair icon's stroke style; icons are decorative. `การจองของฉัน` returns to S01; four status groups filter S03; horizontally scrollable on narrow phones (CR-008, CR-009, CR-011) |
| Booking list | Cards / list | Every card has a left car icon and consistent information order: vehicle/status, booking number, plate/province, date/time. On narrow phones the badge and date range are compact, with all text preserved and no clipping (CR-019). The `ดูรายละเอียด` link opens S04 without a text underline. (CR-015, CR-016, CR-017) |
| Booking number | Compact metadata line | Label `รหัสการจอง`; mock examples use the `CB` prefix and repair-like number format. Production number is supplied by the data source, not generated in the UI. (CR-017) |
| Status | Badge | Always include the status text; never rely on colour alone |
| Cancellation | Button + confirmation dialog | Available only on eligible pre-pickup bookings; preserve confirmation and the approved card action placement. (CR-009, CR-012, CR-015, CR-016) |
| Navigation | Shared app shell | Return to S01 through the `จองรถ` breadcrumb; render the account name and role in the design-system Anuphan font (CR-013) |

## Content and copy

| Element | Text |
|---|---|
| Page title | รายการจองของฉัน |
| All bookings title | รายการจองทั้งหมดของฉัน (CR-009) |
| Pending / waiting pickup title | รายการรออนุมัติ/รอรับรถ (CR-010) |
| Confirmed / returned title | รายการยืนยันแล้ว/คืนรถแล้ว (CR-010) |
| Cancelled / not approved title | รายการยกเลิก/ไม่อนุมัติ (CR-010) |
| All bookings | การจองทั้งหมด |
| Pending / waiting pickup | รออนุมัติ/รอรับรถ |
| Confirmed / returned | ยืนยันแล้ว/คืนรถแล้ว |
| Cancelled / not approved | ยกเลิก/ไม่อนุมัติ |
| Empty state | ไม่มีรายการจองในสถานะนี้ |
| Back to availability | จองรถ |
| Cancel action | ยกเลิก (CR-009) |
| Cancel confirmation | ยืนยันการยกเลิก · ต้องการยกเลิกการจองรถคันนี้ใช่หรือไม่? (CR-009) |
| Cancel confirmation actions | ไม่ยกเลิก · ยืนยันยกเลิก (CR-009) |
| Booking number | รหัสการจอง · `CB-2569-000041` (illustrative format) (CR-017) |

## States

| State | What shows |
|---|---|
| Loading | Booking-card skeletons |
| Empty | `ไม่มีรายการจองในสถานะนี้` and a link back to S01 |
| Error | Retryable list-loading error |
| Forbidden | Existing forbidden-state pattern for accounts without car-booking access |

## Interactions

- Open from a status link on S01 → select the corresponding group and show only the current employee's matching bookings, including session submissions from S02; S01 and S03 use the same record. (CR-008, CR-027)
- Select `การจองของฉัน` → return to S01 and show the calendar / booking flow. (CR-009)
- Open S03 directly → select `การจองทั้งหมด`.
- On the all-bookings filter, show `รายการจองทั้งหมดของฉัน` as the page title. (CR-009)
- On each other status filter, show the matching status-specific title in the page heading, current breadcrumb, and browser title. (CR-010)
- Select another status group → update the selected group and filter the list without exposing other employees' bookings. (CR-008)
- Select `ดูรายละเอียด` on any booking card → open S04 for that booking, including the values entered in S02, and keep the selected status group as the return destination, unless an F02 action moves the record into another group. (CR-015, CR-027)
- On the pending / waiting-pickup filter, select `ยกเลิก` on a not-yet-picked-up booking → ask for confirmation. Confirming moves the illustrative booking to the cancelled group; choosing `ไม่ยกเลิก` leaves it unchanged. No cancellation action is available after pickup. (CR-009)
- Select the `จองรถ` breadcrumb or empty-state action → return to S01.
- Status names shown on cards are illustrative; mapping to persistent lifecycle states remains open. (CR-008)

## Acceptance checklist

- [ ] `การจองของฉัน` is first and returns to S01; the other four status groups keep their approved labels and open S03 with the matching group selected. (CR-008, CR-009)
- [ ] Each of the five navigation items has a distinct outlined icon before its visible label; icons match the repair icon's stroke style and do not replace accessible text. (CR-011)
- [ ] The all-bookings filter shows `รายการจองทั้งหมดของฉัน`. (CR-009)
- [ ] Pending, confirmed/returned, and cancelled/not-approved filters show their matching page titles. (CR-010)
- [ ] Selecting a group filters only the current employee's list; newly submitted mock bookings appear here and in S01 without duplication. (CR-008, CR-027)
- [ ] The pending / waiting-pickup filter has a cancel button on eligible bookings and a confirmation dialog; cancellation updates only the local mock record. (CR-009)
- [ ] On mobile, the pending / waiting-pickup cancel button sits at the lower-right of its card with comfortable spacing and at least a 44px touch target; desktop placement and cancellation behavior are unchanged. (CR-012)
- [ ] The account name and role use Anuphan, matching the design system and S01. (CR-013)
- [ ] Each booking card shows vehicle, plate, booking period, and a text status.
- [ ] Every status group's cards retain the left car icon, anchor the status badge beside/beneath the vehicle name, and consistently show plate/province and date/time on separate lines. (CR-016)
- [ ] Every booking card shows its unique booking number with the `CB` prefix in a compact, readable line. (CR-017)
- [ ] Booking cards remain balanced and readable at 320px and desktop widths; the `ดูรายละเอียด` link has no underline and retains its visible keyboard focus style. (CR-017)
- [ ] On narrow phones, status badges use compact sizing and date ranges use smaller type; full status/date/time values remain readable without clipping, while desktop styling is unchanged. (CR-019)
- [ ] Detail and cancel actions remain usable with touch targets of at least 44px. (CR-012, CR-015, CR-016)
- [ ] Every booking card has a `ดูรายละเอียด` action that opens the matching S04 record with S02's entered values; returning from S04 preserves the selected group unless an F02 action changes the record's group. (CR-015, CR-027)
- [ ] Vehicle examples in booking cards use Toyota models only. (CR-014)
- [ ] Empty, loading, error, and forbidden states are represented.
- [ ] Works at 320px and desktop widths with keyboard-accessible horizontal tabs.
