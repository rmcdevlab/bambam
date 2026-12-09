# S04 — พบงานซ้ำ

Status: APPROVED (2026-10-14) · card layout changed by CR-021 (approved 2026-10-25) · position changed by CR-025 (approved 2026-10-27) · CR-034 applied 2026-11-01 (block below)

> **CR-034 (approved 2026-11-01):** once a blocking duplicate was found for this room + category, `บอกจุดเพิ่มเติม` keeps `*` and the help `จำเป็นเมื่อพบงานที่ตรงกัน` after the spot is typed (never `ไม่บังคับ`), until the room or category changes.

> **CR-025 (approved 2026-10-27):** the inline card moves from S03 step สถานที่ to step **ปัญหาที่พบ** (step 2), under the symptoms, and shows once a category is picked (room is already known). When a case `blocksReport`, the card contains the spot field `บอกจุดเพิ่มเติม * จำเป็นเมื่อพบงานที่ตรงกัน` (same value as S03 step 1 — editing either updates both; ≤ 100); `ถัดไป` shows `กรุณาระบุจุดที่ต่างจากงานเดิม ก่อนดำเนินการต่อ` under it and focuses it. Card copy, actions and the submit-time dialog are unchanged (CR-020 / CR-021).

> **CR-021 (approved 2026-10-25) — layout from `maintenance-demo.html` (copy and actions stay CR-020).** Card frame: info icon + heading + sub-line on the left, badge `พบ {n} งาน` on the right; one **horizontal row per case** — report photo (or category icon tile) left · ticket no, title, location, step badge middle · action button right (sm and up; phone: button full width under the row); CR-020 spot hint as a note at the bottom of the card. In S03 the card sits between `ห้องหรือจุดที่เกิด` and `บอกจุดเพิ่มเติม`, and a blocking case stops `ถัดไป` at the location step (see S03 CR-021). The submit-time sheet / dialog stays as the fallback and uses the same case rows.

> **CR-020 (approved 2026-10-24):** a match with **no extra spot or the same spot** (`บอกจุดเพิ่มเติม`) is a duplicate (follow or cancel); **another spot** in the room is only similar — the S03 card says `มีงานคล้ายกันในห้องนี้` and sending is allowed (#22 `blocksReport`). Copy for every case, the S04 dialog text and note: `../../changes/CR-020.md` "Copy" (replaces the copy below). Own ticket awaiting ประเมินความพึงพอใจ → `ไปประเมินความพึงพอใจ`. `ยกเลิกการแจ้ง` → leave confirm (browser, CR-057) → back to where the form was opened (Home without history). Follow → toast + the normal S07 (the follower cannot rate). Report photos of the matching open cases are shown (D-098).

> **CR-009 (approved 2026-10-18):** match = category + floor + room / spot (BR-F03-1). Actions: `ติดตามเคสเดิม` (others' ticket) · own ticket → `ดูงานของคุณ`; own ticket waiting for ประเมินความพึงพอใจ → `ไปประเมินความพึงพอใจ` (blocks a new ticket). The submit-time dialog has `ติดตามเคสเดิม` and `ยกเลิกการแจ้ง` only — `ไม่ใช่เรื่องเดียวกัน ส่งแจ้งใหม่` is removed. Hint: `ถ้าเป็นคนละจุด แก้ห้องหรือจุดที่เกิดในขั้นสถานที่`.


> **CR-008 (approved 2026-10-16):** shown **inline** in S03 as soon as category + building + floor are known (สถานที่ and ตรวจสอบ steps): `มีคนแจ้งเรื่องคล้ายกันไว้แล้ว` / own ticket `คุณเคยแจ้งเรื่องนี้ไว้แล้ว`; per case `ติดตามงานนี้แทน`; own ticket waiting for rating → `ส่งกลับให้แก้ในงานเดิม` (S07 `?action=sendback`, BR-F03-4); own other → `ดูงานของคุณ`; `ไม่ใช่เรื่องเดียวกัน แจ้งต่อ` (undo `ดูงานคล้ายกันอีกครั้ง`). This sheet / dialog stays only as the fallback when the user submits while a duplicate is undecided (`ก่อนส่ง: มีงานคล้ายกันที่ยังไม่ปิด`). Mockup: `../../changes/CR-008/style-and-form.html`. Built in Stage 4.


- **Flows:** F03 (all), F04 BR-F04-3 (team-handled records also go through it) (see ../../02-flows.md)
- **Persona:** every role, mostly mobile (see ../../01-users.md)
- **Purpose of this screen (one sentence):** before a ticket is created, let the reporter follow an open case about the same problem instead of creating a duplicate.
- **Route:** none — bottom `Sheet` (mobile) / `Dialog` (desktop) opened by S03 after "ส่งแจ้งซ่อม"
- **Mockup:** `../mockups/S03-report-form.html` → frame "พบงานซ้ำ"
- **Data:** the duplicate list returned by the create call; "follow this case" (adds the form's details and photos to that case as an activity, BR-F03-3); "create anyway" → `modules/repair/api.ts` (names fixed in 04-api-contract.md)

## Layout — mobile first

```
┌────────────────────────────┐
│ (S03 dimmed behind)         │
│┌──────────────────────────┐│ ← Sheet side=bottom, radius 26 top, max-height 88vh, scrolls
││        ▬▬ (handle)        ││
││ มีคนแจ้งเรื่องนี้ไว้แล้วหรือเปล่า? ✕││ ← H2 (18)
││ พบงานที่ยังไม่ปิดในหมวดและชั้นเดียวกัน ││ ← Small muted
││┌────────────────────────┐││ ← one Card per case, newest first
│││[img] RP-2569-000138  [● ช่างกำลังดำเนินการ]│││
│││ 64px แอร์ไม่เย็น · มีเสียงดัง     │││
│││      📍 อาคารหลัก ชั้น 5 · ห้องประชุม 5A │││
│││      🕘 แจ้งเมื่อ 09:05 · ผู้ติดตาม 2 คน │││
│││ [      ติดตามเคสนี้      ]   │││ ← Button default sm, full width
││└────────────────────────┘││
││ (more cases…)              ││
││ ข้อความและรูปที่คุณกรอกจะถูกเพิ่มในเคสที่เลือก ││ ← Caption, centered
││ [ ไม่ใช่เรื่องเดียวกัน แจ้งใหม่ ] ││ ← Button outline, full width
│└──────────────────────────┘│
└────────────────────────────┘
```

Desktop (≥1024px): `Dialog` 560px wide, same content; case cards in one column; footer row right-aligned: "ไม่ใช่เรื่องเดียวกัน แจ้งใหม่" (outline).

## Components

| Area | Component (design-system.md) | Notes |
|---|---|---|
| Container | `Sheet` side bottom (mobile) / `Dialog` (desktop) | focus trapped; ✕ closes |
| Case card | `Card` + thumbnail (first photo, radius 12, 64px) + ticket no + status `Badge` + title + meta | tap thumbnail → lightbox |
| Follow button | `Button` default sm | spinner while sending |
| Create anyway | `Button` outline | |
| Own case / already following | `Badge` + `Button` outline sm "ดูเคสนี้" | see Interactions |

## Content and copy (exact Thai text)

| Element | Text |
|---|---|
| Title | มีคนแจ้งเรื่องนี้ไว้แล้วหรือเปล่า? |
| Subtitle | พบงานที่ยังไม่ปิดในหมวดและชั้นเดียวกัน |
| Case meta | แจ้งเมื่อ {date} · ผู้ติดตาม {n} คน (omit when 0) |
| Follow button | ติดตามเคสนี้ |
| Note | ข้อความและรูปที่คุณกรอกจะถูกเพิ่มในเคสที่เลือก |
| Create anyway | ไม่ใช่เรื่องเดียวกัน แจ้งใหม่ · team-handled: ไม่ใช่เรื่องเดียวกัน บันทึกงานทีม |
| Own case | badge: คุณแจ้งเคสนี้เอง · button: ดูเคสนี้ |
| Already following | badge: คุณติดตามเคสนี้อยู่แล้ว · button: ดูเคสนี้ |
| Follow success toast | คุณติดตามเคส {ticket_no} แล้ว |
| Case closed meanwhile | toast: เคสนี้ปิดไปแล้ว — the card is removed; if no card is left the sheet shows "ไม่มีเคสที่ยังเปิดอยู่แล้ว" and only the create button |
| Error | toast: ติดตามเคสไม่สำเร็จ ลองอีกครั้ง |

## States

| State | What shows |
|---|---|
| Loading | The list arrives with the S03 submit response — no separate load. Follow / create buttons show a spinner and disable the other buttons. |
| Empty | Only after cases disappear (closed meanwhile): "ไม่มีเคสที่ยังเปิดอยู่แล้ว" + create button. |
| Error | Toast (copy above); the sheet stays open. Create-anyway failure → close the sheet and show the S03 "ส่งไม่สำเร็จ" Alert. |
| Forbidden | — |
| Success feedback | Follow → toast + navigate to S07 of that case. Create anyway → S05. |

## Interactions

- "ติดตามเคสนี้" → follow (BR-F03-2): the reporter becomes a subscriber; the form's details and photos are added to that case as an activity (F03 "Added by Claude"). Then go to S07 `/repair/tickets/{id}` and show the toast. The S03 draft is discarded (no confirm).
- Team-handled draft + follow → same as above; nothing is closed and no team record is created.
- "ไม่ใช่เรื่องเดียวกัน แจ้งใหม่" / "… บันทึกงานทีม" → create the ticket from the same draft without checking duplicates again → S05.
- Case reported by the viewer → no follow button; "ดูเคสนี้" opens S07 in the same tab after the leave confirm (browser, `_common.md` §7, CR-057) because the draft would be lost.
- Already following → same as own case.
- ✕, swipe down, Esc or tapping the backdrop → close, back to S03 step 4 with all data; nothing created.
- Validation: none.

## Acceptance checklist (Codex reports results in ../HANDOFF.md — does not edit this file)

- [ ] Matches the "พบงานซ้ำ" frame in `S03-report-form.html` at 375px and 1280px
- [ ] Cases newest first; each shows photo, ticket no, status badge, title, location, time
- [ ] Follow → toast + S07; create anyway → S05; close → back to S03 with data intact
- [ ] Own case / already-following variants render without a follow button
- [ ] Uses only design-system tokens and shadcn components
- [ ] Keyboard and screen-reader basics (focus trap, Esc closes, dialog title announced)
- [ ] Works with mocks (`NEXT_PUBLIC_USE_MOCKS=true`)
