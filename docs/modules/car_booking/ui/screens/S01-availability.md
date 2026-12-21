# S01 — Car availability

Status: APPROVED (2026-11-27)

- **Flows:** F01 steps 1–3 and handoffs to S02 and F02/S03 (see ../../02-flows.md) (CR-007, CR-008, CR-009, CR-026)
- **Persona:** Employee requesting a shared car on mobile or desktop (see ../../01-users.md)
- **Purpose of this screen:** Let an employee review their own bookings, then review monthly, day-level availability, choose an available date and pickup/return date/time, and explicitly search for available cars. A green date may still be unavailable for the exact requested range. (CR-001, CR-002, CR-026)
- **Route:** `/(app)/car-booking`
- **Mockup:** `../mockups/S01-availability.html`
- **Data:** Show the current employee's existing bookings using the same records as S03; the review mockup uses illustrative records plus browser-session submissions. Static local Toyota vehicle examples are also used for availability (CR-014). API endpoints and refresh behavior are pending the approved API contract. (CR-026, CR-027)

## Layout — mobile first

1. Use the existing BAMBAM app navigation and provide working links to หน้าแรก (`/`) and แจ้งซ่อม (`/repair/my`). The mockup reflects the target employee navigation without a QR item; the real app navigation remains permission-dependent. (CR-001, CR-006)
2. Above the breadcrumb, show a five-item booking bar with a distinct outlined icon before each text label. Match the shared repair icon's stroke style, hide decorative SVGs from assistive technology, and keep the labels visible. The first item, `การจองของฉัน`, returns to S01 and is selected here; the remaining four items open S03 with their respective filters: `การจองทั้งหมด`, `รออนุมัติ/รอรับรถ`, `ยืนยันแล้ว/คืนรถแล้ว`, and `ยกเลิก/ไม่อนุมัติ`. Filters apply only to the current employee's bookings. On narrow phones, keep all five options reachable with horizontal scrolling. (CR-008, CR-009, CR-011)
3. Show the page title `จองรถ` and a short instruction.
4. Before the calendar, show a `รายการจองรถของฉัน` section containing all existing bookings for the current employee, reusing S03's records and exact card pattern: car icon on the left; vehicle title with status beside it; booking number on its own compact line; plate/province; calendar icon and period; then matching S03 `ดูรายละเอียด` and eligible `ยกเลิก` actions aligned at the lower-right. Open the matching S04 record from either S01 or S03. On eligible pre-pickup bookings, use the existing S03 cancellation confirmation and eligibility rules. If there are no bookings, show `ยังไม่มีรายการจองรถ`. A successful mock submission appears immediately in both lists as one shared browser-session record. (CR-026, CR-027, CR-028)
5. Replace the search-method tabs with a monthly availability summary. Show the current month and future months only. Disable previous-month navigation while on the current month; enable it on future months, but never navigate before the current month. Dates before today are gray and disabled. A current or future date is green and selectable if at least one car is available at some time that day; it is red and disabled only when no car is available at any time that day. Show a separate legend for ว่าง (green), จองเต็ม (red), and ผ่านมาแล้ว (gray); align it left and the month/year controls right when space permits, stacking the legend above the right-aligned controls on narrow phones. Day cells continue to show only the centered day number, with date and availability in each button's accessible name. (CR-001, CR-002, CR-003, CR-004, CR-006)
6. After selecting an available date, show required pickup and return date/time controls and a `ดูรถว่าง` action, and scroll those controls into view (`nearest`) while clearing the sticky topbar and mobile bottom navigation. Automatically fill pickup with the selected date at 08:00 and return with the following day at 17:00; allow editing both values. Validate that the pickup date matches the selected calendar date and that the return date/time is later than pickup. (CR-001, CR-002, CR-003, CR-004, CR-023)
7. Hide the results section until the employee selects `ดูรถว่าง`. After a valid search, automatically scroll down to the results section (both when vehicles are found and when no vehicles are available), leaving clearance below the sticky topbar. Then show a neutral results heading with the selected date, month, and year, and responsive vehicle cards. Each card includes a visible mock registration plate. (CR-001, CR-002, CR-022)
8. When no car is available in the selected range, show the suggested nearby time ranges from F01, even if the selected date remains green because a car is available at another time that day. (CR-001, CR-002)

Desktop (≥1024px): Keep the calendar and time controls in one vertical reading order. Show vehicle cards in a three-column grid. Do not put form fields in a side-by-side reading layout.

## Components

| Area | Component (design-system.md) | Notes |
|---|---|---|
| My bookings | Booking list reused from S03 | Use the same card structure and action styling as S03: left car icon, title/status row, booking number, plate/province, period, and lower-right actions. Empty copy is `ยังไม่มีรายการจองรถ`. (CR-026, CR-027, CR-028) |
| Global navigation | Existing `AppNavbar` / `AppBottomNav` | Mockup mirrors the shared shell/account/service icons and target employee navigation without a QR item; หน้าแรก and แจ้งซ่อม links must work (CR-001, CR-005, CR-006) |
| Booking navigation | Five-item segmented links with outlined icons | Place a distinct icon before each visible label; match the repair icon's stroke style and hide decorative icons from assistive technology. `การจองของฉัน` returns to S01; the other four links open S03 filtered to the current employee's bookings (CR-008, CR-009, CR-011) |
| Availability | Monthly calendar summary | Past dates are gray/disabled; green when a car is available at some time that day; red and disabled only when no car is available at any time that day. Show a separate three-colour legend; keep day cells to centered numbers and expose status accessibly. Current month and future only, with backward navigation clamped at current month (CR-001, CR-002, CR-003, CR-004, CR-006) |
| Time range | Labelled date/time fields | Pickup auto-fills the selected date at 08:00; return auto-fills the next day at 17:00; both are editable (CR-001, CR-002, CR-003, CR-004) |
| Vehicle results | Cards / list | Hidden until explicit search; each card shows registration and one clear `จองรถคันนี้` action, which opens S02 with the request-type choices inside the `ยืนยันการจองรถ` panel and the booking form selected and visible by default (CR-001, CR-007, CR-020, CR-021) |
| No availability | Empty state + suggested-time buttons | Suggestions remain mock data |
| Typography and icons | Anuphan + Lucide icon treatment | Use the app's Anuphan weights and 2px icon strokes; static HTML mirrors shared component styling, while the production route will use the actual shared React components (CR-005) |
| Vehicle imagery | Illustrative gray vehicle icon | Real company vehicle photo is deferred until the owner provides an image they may use (CR-006) |

## Content and copy (exact Thai text)

| Element | Text |
|---|---|
| Title | จองรถ |
| My bookings heading | รายการจองรถของฉัน (CR-026) |
| My bookings empty state | ยังไม่มีรายการจองรถ (CR-026) |
| Availability heading | สรุปรถว่างรายเดือน |
| Availability legend | ว่าง · จองเต็ม · ผ่านมาแล้ว · จองไม่ได้ |
| Search button | ดูรถว่าง |
| Vehicle action | จองรถคันนี้ |
| Booking navigation | ไอคอนปฏิทิน การจองของฉัน · ไอคอนรายการ การจองทั้งหมด · ไอคอนนาฬิกา รออนุมัติ/รอรับรถ · ไอคอนวงกลมเครื่องหมายถูก ยืนยันแล้ว/คืนรถแล้ว · ไอคอนวงกลมกากบาท ยกเลิก/ไม่อนุมัติ (CR-008, CR-009, CR-011) |
| No-availability message | ไม่พบรถว่างในช่วงเวลาที่เลือก |
| No-availability helper | วันที่สีเขียวอาจมีรถว่างช่วงอื่น แต่ไม่มีรถในช่วงรับ-คืนที่เลือก |

## States

| State | What shows |
|---|---|
| Loading | Booking-list, calendar, and vehicle-card skeletons shaped like final content |
| My bookings empty | `ยังไม่มีรายการจองรถ`; keep the calendar and booking flow available. (CR-026) |
| My bookings error | Inline retryable loading error for the booking list; keep the calendar usable. (CR-026) |
| Empty | No-availability message, an explanation that day-level status can differ from the requested range, and suggested nearby times |
| Error | Inline retryable search error; preserve selected dates |
| Forbidden | Existing forbidden state for accounts without car-booking access |
| Success feedback | Selected date/range and available vehicles are shown |

## Interactions

- Select an available date → fill pickup date/time with the selected day at 08:00 and return date/time with the next day at 17:00; reveal the controls, scroll them into view (`nearest`, clearing sticky navigation), and do not show vehicle results yet. Dates before today are gray and disabled; dates with no car available at any time that day are red and disabled. (CR-001, CR-002, CR-003, CR-004, CR-023)
- Open S01 → load the current employee's booking records from the same source used by S03 and show all records before the calendar; if there are none, show `ยังไม่มีรายการจองรถ`. A successfully submitted mock booking appears immediately in the shared list. (CR-026, CR-027)
- Select `ดูรายละเอียด` on a booking in S01 → open its S04 details; select `ยกเลิก` on an eligible pre-pickup record → confirm, then update the same record's status in S01 and S03. (CR-027)
- S01 booking card → preserve the S03 order and placement for all card content and actions; keep `ดูรายละเอียด` and eligible `ยกเลิก` visually consistent with S03. (CR-028)
- Select `ดูรถว่าง` after choosing pickup and return date/time → show results for the requested range and automatically scroll to the results section for both available and empty states; keep results hidden until this action. (CR-001, CR-022)
- If the requested range has no car, keep the day green when a car is available at another time that day; explain the distinction and show nearby time suggestions. (CR-002)
- Navigate forward through months; allow backward navigation from a future month to the current month, but disable it at the current month. (CR-001)
- Select a suggested nearby time → update the selected range and allow the employee to search again.
- Select `จองรถคันนี้` → open S02 with `จองรถ` selected and its form visible by default; keep `ซ่อมบำรุงรถ` available as the right-hand choice. (CR-007, CR-021)
- In S02, keep `จองรถ` on the left and `ซ่อมบำรุงรถ` on the right inside the `ยืนยันการจองรถ` panel; keep choices visible while displaying only the selected type's fields. Selecting maintenance switches the form and title; selecting booking returns to the booking form. (CR-020, CR-021)
- Select `การจองของฉัน` → remain on S01 with the calendar and existing booking flow. Select any of the four status links → open S03 with that group selected. (CR-008, CR-009)
- Validation: an available calendar date, pickup date/time matching that date, and a later return date/time are required. Exact business validation remains subject to API contract. (CR-001)

## Acceptance checklist

- [ ] Past dates are gray and disabled; current/future dates use green for some availability and red/disabled for none. The separate legend identifies all three states; day cells show only centered numbers and expose status through accessible names. (CR-002, CR-003, CR-004, CR-006)
- [ ] The legend sits left of the month/year controls when space permits; narrow phones stack the legend above right-aligned controls. (CR-006)
- [ ] Previous month is disabled on the current month and enabled for future months only back to the current month. (CR-001)
- [ ] An available date must be selected and pickup/return date/time searched before vehicle results appear; selecting an available date scrolls the range controls into view (`nearest`) without obscuring them under sticky navigation, and clicking `ดูรถว่าง` with a valid range scrolls down to the results section in both available and empty states. (CR-022, CR-023)
- [ ] Selecting a date fills pickup at 08:00 on that date and return at 17:00 the following day; both values are editable. (CR-003, CR-004)
- [ ] No-result copy explains that a green day may still be unavailable for the exact requested range. (CR-002)
- [ ] Results identify the selected date, month, and year, and each vehicle card displays its registration plate.
- [ ] Vehicle examples in availability results use Toyota models only. (CR-014)
- [ ] Selecting a vehicle opens S02 with the `ยืนยันการจองรถ` title, side-by-side choices, `จองรถ` selected, and the booking fields visible by default. Selecting maintenance switches the visible fields. (CR-007, CR-020, CR-021)
- [ ] S02 keeps both choices visible when a form is selected and displays only the selected type's fields; the maintenance choice updates the title to `ส่งคำขอซ่อมบำรุงรถ`. (CR-020)
- [ ] Five booking links appear above the breadcrumb with a distinct outlined icon before each visible label; icons match the repair icon's stroke style and are decorative to assistive technology. `การจองของฉัน` returns to S01, and each of the other four opens S03 with its filter selected for the current employee. (CR-008, CR-009, CR-011)
- [ ] Navigation links to หน้าแรก and แจ้งซ่อม work; the target employee mockup does not show a QR item. (CR-006)
- [ ] S01 shows the current employee's bookings before the monthly calendar, using the same records and card/action pattern as S03: left car icon, title/status, booking number, plate/province, period, and lower-right actions. No records shows `ยังไม่มีรายการจองรถ`; submitting adds one record to both lists, with no duplicates or other employees' bookings. (CR-026, CR-027, CR-028)
- [ ] Booking-list loading and retryable error states are shown independently of the calendar; a list error does not prevent using the calendar. (CR-026)
- [ ] Empty, error, loading, and forbidden states are represented.
- [ ] Works at 375px, tablet widths, and 1280px with keyboard-accessible controls; switches to mobile navigation below 1024px.
