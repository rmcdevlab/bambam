# S07 — รายละเอียดงาน

> **CR-084 (2026-12-10, owner):** `โยกงาน` (outline, `ChevronDown`) opens a menu `โยกงานไปที่`: **`โยกมาที่ฉัน`** (`UserRoundCheck`, `เป็น Admin ผู้ดูแลทันที ไม่ต้องรอใครกดรับ`; greyed `คุณเป็น Admin ผู้ดูแลงานนี้อยู่แล้ว` without `take_transfer`) · **`โยกให้ Admin คนอื่น`** (`ผู้รับต้องกดรับงานก่อน งานจึงจะย้ายไป` → the CR-065 dialog). Take dialog `โยกงานมาที่คุณ` / `{no} · มีผลทันที ไม่ต้องรอใครกดรับ`: cards `ผู้ดูแลตอนนี้` (names, or `ยังไม่มีผู้ดูแลเฉพาะ`) → `ผู้ดูแลใหม่ คุณ`, what happens (you get the mail; the previous Admin is mailed and stops getting it), `หมายเหตุ (ไม่บังคับ)` ≤ 500 → `โยกมาที่ฉัน` → #43a → toast `คุณเป็น Admin ผู้ดูแลงาน {no} แล้ว`. Timeline (staff): `รับงานมาดูแลเอง` · `{name} เป็น Admin ผู้ดูแลงาน · แทน {previous} · หมายเหตุ: …`.

> **CR-083 (2026-12-09, owner):** staff see a chip `Admin ผู้ดูแล {names}` (`UserCog`) beside the status badge in the heading (the info-tab fact stays). Only the job's Admin ผู้ดูแล works it: when `blockedActions.assess = NOT_ADMIN_OWNER` the technician band has no เริ่มดำเนินการ / เลื่อนวันเสร็จ / เปลี่ยนผู้ซ่อม / บันทึกผลซ่อม; `awaiting_assessment` reads `งานใหม่ รอ Admin ผู้ดูแลเริ่มดำเนินการ`, and every in-progress step adds the note `งานนี้อยู่ในความดูแลของ {names} · เฉพาะ Admin ผู้ดูแลเท่านั้นที่เริ่มดำเนินการ เลื่อนวันเสร็จ เปลี่ยนผู้ซ่อม และบันทึกผลซ่อมได้`. Progress panel: `รอ Admin ผู้ดูแลกำหนดวันเสร็จและกดเริ่มดำเนินการ`. โยกงาน / ปิดงาน / อัปเดตความคืบหน้า unchanged.

> **CR-081 (2026-12-09, owner):** step `awaiting_date` = badge `รอประเมินงาน` (violet `--status-awaiting-date`, icon CalendarClock). Technician band `รอประเมินงาน · คุณยังไม่ได้ระบุวันที่คาดว่าจะเสร็จ` + `ระบุวันที่คาดว่าจะเสร็จ` (CR-072 rules unchanged); reporter band `ช่างรับงานแล้ว · รอประเมินงาน`; progress tracker's third stage and the timeline stage read `รอประเมินงาน` until the date is set, then `กำลังดำเนินการ`.
> **CR-081 (2026-12-09, owner):** every "ประเมินตรวจงาน" now reads "ประเมินความพึงพอใจ" (step `awaiting_rating` = `รอประเมินความพึงพอใจ`, reporter `รอคุณประเมินความพึงพอใจ`).

> **CR-079 (2026-12-09, owner):** `team_working` (badge `ทีมกำลังแก้ไข`, `UsersRound`, in-progress colour). Opener (reporter band): `ทีมกำลังแก้ไขงานนี้` + `แก้เสร็จแล้ว กด ปิดงานทีม …`, buttons `ปิดงานทีม` (primary, `allowedActions` `team_close`) + `ส่งต่อให้ช่าง (ซ่อมเองไม่ได้)`; Admin sees the same two buttons beside `ปิดงาน`, no `โยกงาน`; technician / others: `หัวหน้าทีมเปิดเคสไว้ ทีมกำลังแก้ไขเอง`. Dialog `ปิดงานทีม`: `สิ่งที่ทีมทำ *` (1–500, `กรุณาบอกสิ่งที่ทีมทำ`) + `รูปหลังทำ *` (1–5, `แนบรูปหลังทำอย่างน้อย 1 รูป`) → confirm `ปิดงานทีม?` / `ปิดงาน` → #44 → toast `ปิดงานทีมแล้ว · นับเป็นผลงานของทีม`. Progress: `แจ้งงาน` → `ทีมกำลังแก้ไข` (now) → `ปิดงาน` (later); once closed the team stage shows the note + after photos as before.

Status: APPROVED (2026-10-14) · header card changed by CR-003 (approved 2026-10-14) · layout replaced by CR-011 (approved 2026-10-18) · **refined by CR-012 (approved 2026-10-19)** · **layout replaced by CR-019 (approved 2026-10-24)** · CR-024 applied 2026-10-26 (block below) · CR-034 applied 2026-11-01 (block below) · **print report replaced by CR-039 (approved 2026-11-09)** · CR-045 accepted 2026-11-17 (block below) · CR-052 applied 2026-11-18 (block below) · CR-059 applied 2026-11-23 (block below)

> **CR-065 (approved 2026-12-01) — โยกงาน (F32), Admin only; buttons only from `allowedActions`.**
> - **Send** (`transfer`): outline `โยกงาน` (`ArrowLeftRight`) beside `ปิดงาน` in the next-action band → dialog (sheet on phones) title `โยกงานให้ Admin คนอื่น` · `โยกให้ *` (list from #39: name, department, `ดูแล {categories}` or `ยังไม่มีหมวดที่ดูแล`; excludes the caller and the current owner; empty → `ไม่มี Admin คนอื่นให้โยกงาน`) · `เหตุผล *` (≤ 500, counter; empty → `กรุณาใส่เหตุผลที่โยกงาน`) · note `งานจะยังอยู่กับผู้ดูแลเดิมจนกว่าผู้รับจะกดรับงาน` · ยกเลิก / `โยกงาน` → confirm `โยกงานนี้ให้ {B}?` / `{B} จะได้รับอีเมลและต้องกดรับงานก่อน งานจึงจะย้ายไป` → toast `โยกงานแล้ว รอ {B} รับงาน`.
> - **Pending, viewer = receiver** (`accept_transfer` / `decline_transfer`): highlighted strip on top of the band (primary tint, `ArrowLeftRight`): `{A} โยกงานนี้มาให้คุณ · {d MMM HH:mm}` · `เหตุผล: {reason}` · outline `ไม่รับ` + primary `รับงาน`. `รับงาน` → confirm `รับงานนี้?` / `คุณจะเป็น Admin ผู้ดูแลงาน {ticketNo} และได้รับอีเมลอัปเดตของงานนี้แทน Admin คนอื่น` / ยกเลิก · `ยืนยันรับงาน` → toast `รับงานแล้ว คุณเป็นผู้ดูแลงานนี้`. `ไม่รับ` → dialog `ไม่รับงานนี้` · `เหตุผลที่ไม่รับ *` (≤ 500; empty → `กรุณาใส่เหตุผลที่ไม่รับ`) · ยกเลิก / `ไม่รับงาน` → toast `ไม่รับงานแล้ว แจ้ง {A} ทางอีเมลแล้ว`.
> - **Pending, viewer = sender** (`cancel_transfer`): line `รอ {B} รับงาน · โยกเมื่อ {d MMM HH:mm}` + outline `ยกเลิกการโยก` → confirm `ยกเลิกการโยกงาน?` / `{B} จะได้รับอีเมลว่ายกเลิกแล้ว` → toast `ยกเลิกการโยกงานแล้ว`. Other Admins: the same line, no button. Technicians / reporters / followers: nothing.
> - Errors: `TRANSFER_NOT_PENDING` → toast `การโยกงานนี้ไม่ได้รอรับแล้ว` + refetch; `TRANSFER_PENDING` → `งานนี้มีการโยกที่รอรับอยู่แล้ว`; `TRANSFER_TARGET_INVALID` → `ผู้รับไม่ใช่ Admin แล้ว เลือกคนอื่น`.
> - Tab `ข้อมูลแจ้งซ่อม`, staff only (`ownerAdmin`): fact `Admin ผู้ดูแล` = `{name}` · `ตามหมวดงาน · {names}` · `Admin ทุกคน` (no category Admin).
> - Timeline, staff only (Admin + technician), icon `ArrowLeftRight` / neutral: `โยกงาน` · `จาก {A} ให้ {B}` + `เหตุผล: …` · `รับงาน` · `{B} เป็น Admin ผู้ดูแลงาน` · `ไม่รับงาน` + `เหตุผล: …` · `ยกเลิกการโยกงาน` (system cancel: `ยกเลิกเพราะปิดงานแล้ว`). PDF prints these rows for staff only. (CR-065)

> **Owner 2026-12-01:** `ความคืบหน้าของงาน` — the stage list scrolls inside a fixed height (26rem phones, 32rem desktop) instead of growing; heading and `ดูประวัติทั้งหมด` stay outside; it opens scrolled to the newest events; the scroll box is keyboard-focusable (`รายการความคืบหน้า เลื่อนดูได้`).

> **CR-062 / CR-064 (2026-11-30).** Technician band: a `cpo` job shows `รอจัดหาผู้ซ่อมผ่าน CPO · คาดว่าจะเสร็จ {date}` + primary `ระบุผู้ซ่อม` (no บันทึกผลซ่อม); other assessed jobs get outline `เปลี่ยนผู้ซ่อม` (user-cog) after เลื่อนวันเสร็จ. Both open the repairer dialog (#38). Reporter / follower band: `กำลังจัดหาผู้ซ่อมผ่าน CPO`. Info tab: `ผู้ซ่อม · ยังไม่ระบุผู้ซ่อม · จัดหาผ่าน CPO`. Timeline: `ระบุผู้ซ่อม` / `เปลี่ยนผู้ซ่อม` · `จาก … เป็น …` (names for staff). ผลการซ่อม (staff only): `ค่าใช้จ่าย {GA · 12,500.00 บาท | CAPEX · … · PO … | ไม่มีค่าใช้จ่าย}`; PDF row `ค่าใช้จ่าย` for staff. Specs: `changes/CR-064.md`, `changes/CR-062.md`.

> **CR-059 (2026-11-23) — progress updates.** Only when `allowedActions` has `update_progress` (technician / Admin, steps `in_repair` / `reworking`): outline button `อัปเดตความคืบหน้า` (`MessageSquarePlus`) first in the next-action band, and a dashed full-width `+ เพิ่มอัปเดตความคืบหน้า` at the end of the current timeline stage (`กำลังดำเนินการ` or `ส่งกลับให้แก้`). Both open the dialog (sheet on phones): title `อัปเดตความคืบหน้า` · description `บอกผู้แจ้งว่างานซ่อมไปถึงไหนแล้ว เช่น สั่งอะไหล่ รอช่างภายนอก หรือซ่อมไปแล้วบางส่วน` (rework: `บอกผู้แจ้งว่าการแก้ไขตามที่ส่งกลับไปถึงไหนแล้ว`) · `ความคืบหน้าล่าสุด *` (500, counter; empty → `กรุณาเขียนความคืบหน้า`) · `รูปประกอบ` ไม่บังคับ · สูงสุด 5 รูป · note `ผู้แจ้งและผู้ติดตามจะเห็นข้อความและรูปนี้ใน “ความคืบหน้าของงาน” ส่งแล้วแก้ไขหรือลบไม่ได้` · ยกเลิก / `ส่งอัปเดต`; confirm `ส่งอัปเดตความคืบหน้า?` / `ผู้แจ้งและผู้ติดตามจะเห็นทันที แก้ไขหรือลบภายหลังไม่ได้`; toast `ส่งอัปเดตแล้ว ผู้แจ้งเห็นในหน้างานแล้ว`. **Timeline:** each `progress_updated` is a white bordered card nested under its stage (oldest → newest): tag `อัปเดตความคืบหน้า` (megaphone) + date-time, the message as body text, photo thumbnails (lightbox), `โดย {name}` (`คุณ` for the poster). ~~**Band (every viewer, job open):** link card `อัปเดตล่าสุด · {date-time} · {name}` + message (2 lines) + `แนบรูป {n} รูป` + `ดูทั้งหมด ›` (chevron only on phones) → jumps to the timeline; only updates after the last send back count.~~ (CR-065: removed — owner 2026-12-01; updates show in the timeline only) History dialog adds `โดย {name}`; PDF prints the update rows (+ `โดย`) and `ภาพความคืบหน้า n` photos in `ดำเนินการซ่อม` / `ส่งกลับให้แก้`. (CR-059)

> **CR-052 (2026-11-18).** Timeline lists only done and current stages; future stages (and the planned `คาดว่า …` on the future `เสร็จ` stage) are not shown. (CR-052)

> **CR-045 (accepted 2026-11-17).** (1) Reporter, ticket open, not the review band → the next-action band is a solid primary hero band with the `tracking` mascot, white title, pill `คาดว่าจะเสร็จ {d MMM yyyy}` (in repair / rework after re-accept), then the what-next line (`เมื่อซ่อมเสร็จ งานจะขึ้นใน "ติดตามงาน" ให้คุณประเมินความพึงพอใจ`) and date-change note; others keep the white band. (2) Tab `ข้อมูลแจ้งซ่อม`, location section: the floor's 2D plan (#36, read-only, every viewer), reported room highlighted + red pin (pulses while open) + name pill; caption `แปลนชั้น {n}` · `ห้องที่กำลังมีปัญหา` / closed `ห้องที่แจ้งซ่อม`; no plan / no outline / no room → nothing. (3) Review band: `ยังไม่เรียบร้อย · ส่งกลับให้แก้` framed white button, same place. (4) Review stars: hover / focus on star n fills 1…n. (CR-045)

> **CR-039 (approved 2026-11-09) — overrides every "Print" / "print report" line below.** Header button `พิมพ์งานนี้` → `บันทึก PDF` (opens the browser print dialog; the suggested file name is `รายงานการดำเนินงาน {ticketNo}`). Print / PDF shows **only** the report, never the screen card. Layout from the owner's sample (`changes/CR-039.md`): BAMBAM logo left · `รายงานการดำเนินงาน` + `หมายเลขรายการ: {ticketNo}` · QR 22 mm top-right = `{origin}/repair/tickets/{id}` (signed out → S01 `?next=` → back; no access → forbidden state) · primary rule. Sections, each a bordered 4-column key / value table: `ข้อมูลทั่วไป` (สถานะ pill · หมายเลขรายการ · หมวดงาน · ผู้แจ้ง · แผนกผู้แจ้ง · วันที่แจ้ง · ระยะเวลาดำเนินการ `{n} วัน`) → `แจ้งซ่อม` (วันที่และเวลา · ผู้บันทึก · สถานที่ · อุปกรณ์ · หมวดงาน · อาการ · ความเร่งด่วน (staff only) · รายละเอียด · followers; photos `ก่อนซ่อม`) → one section per step that has happened (`รับเรื่อง`, `ดำเนินการซ่อม`, `ส่งกลับให้แก้`, `ผลการซ่อม` + photos `หลังซ่อม`, `ประเมินผล` / the current step). Steps not reached are left out; priority events never reach reporter / follower. No sign-off lines, no full history table. Footer on every page (`@page` margin boxes, Chrome / Edge): `เอกสารนี้ถูกสร้างโดยระบบอัตโนมัติ | วันที่พิมพ์: …` · `หน้า n/total` · `BAMBAM · CPAC`.


> **CR-034 (approved 2026-11-01):** copy `ใครซ่อม` → `ผู้ดำเนินการซ่อม` in the action card / progress; in-house jobs show `ช่างผู้รับผิดชอบ · {name}` to staff (the reporter's view is unchanged).

> **CR-024 (approved 2026-10-26):** no executive row / note / read-only variant; every card text and dialog that promised a notification uses `_common.md` §9.

> **CR-019 (approved 2026-10-24) — layout only, content and actions unchanged; overrides the layout parts below.** One container as wide as the navbar: back link + `พิมพ์งานนี้` · ticket no + status · category tile + category + title + `แจ้งเมื่อ … · โดย {ผู้แจ้ง}` · full-width band (reporter awaiting rating: review band with the `review` mascot, stars, `ประเมินพร้อมความคิดเห็น`, send back; everyone else: next-action band) · tabs `ข้อมูลแจ้งซ่อม` (location · two-column facts: หมวดงาน / กำหนด-เสร็จเมื่อ, อาการ / ความเร่งด่วน (staff) or อุปกรณ์, รายละเอียดที่แจ้ง full width · ผู้แจ้ง / ผู้ซ่อม on the same two columns · รูปภาพประกอบการแจ้ง) and `ผลการซ่อม` (technician note, before / after photos, send-back reason, rating) — opens on ผลการซ่อม when awaiting the rating or closed with a result · timeline on the right (below on phones). Breadcrumb removed. Print shows both tabs. No message box.

> **CR-015 (approved 2026-10-19):** no priority `Select` / change-priority dialog / toast / `priority_changed` event for anyone, including admin; priority stays a read-only row for staff. Overrides any text below.

> **CR-012 (approved 2026-10-19) — replaces items 2–5 of the CR-011 block below (D-067).** Visual source: `output/ticket-detail-redesign/` minus its priority row.
> 1. **Heading** (no card): ticket no + copy · status tag (radius 5px, step colour + icon; closed = folder-check) · H1 title · `แจ้งเมื่อ {date} เวลา {time} น.` (CR-012)
> 2. **Reporter, awaiting rating, `confirm` allowed → review card** (white, full width): `ซ่อมเสร็จแล้ว งานซ่อมเป็นอย่างไรบ้าง?` / `ตรวจผลซ่อมด้านล่าง แล้วให้คะแนนความพึงพอใจ` · five empty stars (tap → S08 with that draft score) · `ประเมินพร้อมความคิดเห็น` (→ S08 without a score) · footer `ประเมินภายใน {date} เวลา {time} น. ก่อนระบบปิดงานอัตโนมัติ` + `ยังไม่เรียบร้อย · ส่งกลับให้แก้` (if `send_back` allowed). Hidden in print. **Everyone else → next-action card** (CR-011 texts and buttons, now a white card; the step colour stays on the icon only; no violet). (CR-012)
> 3. **ข้อมูลงาน:** pin + building name, sub-line `ชั้น {n} · {ห้องหรือจุดที่เกิด}` · rows `หมวดงาน` · `อาการ` (one tag per symptom + typed symptom) · `อุปกรณ์` (if any) · `ความเร่งด่วน` + reason **staff only** · `คาดว่าจะเสร็จ` / `ซ่อมเสร็จเมื่อ` / `ปิดงานเมื่อ` · contractor rating (staff) · footer `ผู้แจ้ง` (name, `(คุณ)` for the reporter, department · ผู้ติดตาม n คน) and `ผู้ซ่อม` (name + work-by, or `รอช่างรับงาน` / `จะแสดงเมื่อช่างเริ่มดำเนินการ`). Owner at approval: no priority for reporter / follower — show the symptoms instead. (CR-012)
> 4. **รายละเอียดการซ่อม** (`ผลซ่อมครั้งก่อน` during rework) + state (`บันทึกผลแล้ว` / `รอผลการซ่อม` / `อยู่ระหว่างแก้ไข` / `ไม่มีบันทึกผลซ่อม`): `สิ่งที่ช่างดำเนินการ` note + `{name} · {date} เวลา {time} น.` (or the waiting / closed-without-result text) · send-back reason during rework · `ก่อนซ่อม` (จากคุณ / จากผู้แจ้ง) and `หลังซ่อม` (จากช่าง) side by side, stacked on phones: one 4:3 photo + thumbnail strip + lightbox; empty → `ไม่มีรูปแนบ` / `ไม่มีรูปหลังซ่อม` / `รอช่างบันทึกผลการซ่อม` · `รายละเอียดที่แจ้ง` + `แจ้งโดย…` · closed by rating → `คะแนนจาก{คุณ/ผู้แจ้ง} n/5 · {label}` + comment (no stars). (CR-012)
> 5. **Timeline:** every done marker and rail blue with a white check, current marker blue ring (rework included), future muted; `ตอนนี้` tag radius 5px. (CR-012)

> **CR-011 (approved 2026-10-18) — replaces the CR-009 / CR-008 layouts below (D-065).** Visual source: `output/navbar-redesign/ticket-detail.html`. Wording, stages and actions from CR-009 stay.
> 1. Breadcrumb `หน้าแรก › แจ้งซ่อม · ติดตามงานซ่อม › รายละเอียดงาน` (technician: `งานซ่อม`) · back link `กลับไปติดตามงานซ่อม` (keeps the S06 filters) · `พิมพ์งานนี้`. (CR-011)
> 2. **Summary card:** ticket no + copy · status badge (violet `รอคุณประเมินความพึงพอใจ` for the reporter) · H1 title · location (building · ชั้น · room). Facts — reporter / follower: `คาดว่าจะเสร็จ` (`รอช่างกำหนด`, `รอช่างกำหนดวันใหม่` after a send back) or `ซ่อมเสร็จเมื่อ` / `ปิดงานเมื่อ` · `ประเภทงาน` · `ความเกี่ยวข้องกับงาน` (`คุณเป็นผู้แจ้ง` / `คุณติดตามงานนี้` + who evaluates). Technician / staff keep `แจ้งเมื่อ` · date · `ผู้ซ่อม` · `ผู้แจ้ง` + หมวดงาน · อุปกรณ์ · ความเร่งด่วน (+ reason) · contractor rating. (CR-011)
> 3. **Next-action panel** inside the card (blue in progress, orange rework, violet awaiting rating, green closed): title + what happens next; date change `เลื่อนจาก … เป็น … · เหตุผล: …`; reporter awaiting rating: `ประเมินความพึงพอใจ` (violet, opens the rating dialog with no score) + `ส่งกลับให้แก้` + auto-close note; follower: information only, never buttons; technician actions unchanged; closed text says how it closed (rating / auto-close without score / Admin / team) — never calls an automatic or admin close an evaluation. Buttons only from `allowedActions`. (CR-011)
> 4. **Evidence card:** `ผลการซ่อม` (or `ผลซ่อมครั้งก่อน` during rework: note, `บันทึกโดย {name} · {date}`, photos, rating or send-back reason) then `รายละเอียดที่แจ้ง` (details, `แจ้งโดยคุณ / {name} · {date}`, photos); no photos → `ไม่มีรูปแนบ` / `ไม่มีรูปหลังซ่อม`. Photos open the lightbox. (CR-011)
> 5. **Timeline** (right column on desktop, sticky below the navbar; after the evidence on phones): `ความคืบหน้าของงาน` / `ตั้งแต่แจ้งเรื่อง จนถึงปิดงาน`, CR-009 stages with real timestamps only (planned `คาดว่า …`), solid done / outlined current / muted future markers, `ดูประวัติทั้งหมด` (outline, full width) → history dialog. Reporter / follower never see priority events (timeline, history, print). (CR-011)
> 6. States unchanged: loading skeleton · not found · forbidden · error. Print: A4, navbar / buttons hidden. (CR-011)

> **CR-009 (approved 2026-10-18) — replaces the CR-008 layout below.** Visual source of truth: `../../changes/CR-008/ticket-detail.html` **as it is on disk (design demo 05 layout)**: back link + ticket no (copy) · header (status badge, title, `แจ้งเมื่อ …`, `พิมพ์รายงาน`) · `next-action` card per viewer (soft violet; green when closed; actions from `allowedActions`: technician `เริ่มดำเนินการ` / `บันทึกผลซ่อม` + `เลื่อนวันเสร็จ`; reporter quick stars + `ส่งกลับให้แก้`) · two columns on desktop (≥ 1100px): left `ข้อมูลงาน` (room headline + building · floor, properties หมวดงาน · อุปกรณ์ · ความเร่งด่วน (+ จากอาการ “…”) · คาดว่าจะเสร็จ / ซ่อมเสร็จเมื่อ, people ผู้แจ้ง · ผู้ซ่อม — the fixer's name only after เริ่มดำเนินการ) and `รายละเอียดและผลการซ่อม` (ก่อนซ่อม | หลังซ่อม side by side; phones switch with a segmented `ก่อนซ่อม | หลังซ่อม`; rating / send-back note under it), right `ความคืบหน้างาน` (sticky): 5 stages แจ้งงาน · รับเรื่อง · กำลังดำเนินการ · (ส่งกลับให้แก้) · เสร็จ · ประเมินความพึงพอใจ, `สิ่งที่ต้องทำต่อ` box, `ดูประวัติทั้งหมด` dialog. Below 1100px one column. Print: A4 with facts, both photo columns, full history table, sign-off lines. ขั้นตอน (CR-009): แจ้งงาน → **รับเรื่อง** (ทันทีที่ส่ง, `awaiting_assessment`) → **กำลังดำเนินการ** (`in_repair`) → **ส่งกลับให้แก้** (`reworking`, เฉพาะเมื่อถูกส่งกลับ) → **รอประเมินความพึงพอใจ** (`awaiting_rating`; ผู้แจ้งเห็น `รอคุณประเมินความพึงพอใจ`) → **ปิดงานแล้ว** (`closed`). ปุ่มช่าง `เริ่มดำเนินการ` (กำหนดวันเสร็จ + ใครซ่อม) · ปุ่มผู้แจ้ง `ประเมินความพึงพอใจ` (ดาว 1–5).


> **CR-008 (approved 2026-10-16) — replaces the layout of this spec.** Visual source of truth: `../../changes/CR-008/ticket-detail.html` (design demo 06). One column (max 820px), top to bottom:
> 1. Back link (`กลับไปติดตามงานซ่อม`; technician `กลับไปงานซ่อม`) + `พิมพ์รายงาน`.
> 2. **Header card**: solid status band in the step colour (`รอช่างรับเรื่อง` amber · `กำลังซ่อม` blue · `กำลังแก้ไขตามที่ส่งกลับ` orange · `ซ่อมเสร็จ รอคุณให้คะแนน` / `ซ่อมเสร็จ รอผู้แจ้งให้คะแนน` violet · `ปิดงานแล้ว` green) with icon, ticket no + copy; title; room as headline + building · floor; `แจ้งเมื่อ … · โดย คุณ / {ชื่อ}`.
> 3. **"สิ่งที่ต้องทำตอนนี้" card** (solid step colour, white text) per viewer and step; actions come from `allowedActions`: reporter waiting for rating → 5 large stars (no default; a tap opens S08 with that score) + `ยังไม่เรียบร้อย ส่งกลับให้แก้` + chip `ปิดเองอัตโนมัติ {d MMM HH:mm} ถ้าไม่ได้ตอบ`; reporter in other steps → what happens next, no buttons; follower → `คุณติดตามงานนี้` … `ผู้แจ้งเป็นคนให้คะแนนเมื่อซ่อมเสร็จ`; technician → `รับเรื่อง` (S17) · `บันทึกผลซ่อม` (S10) + `เลื่อนวันเสร็จ` · after a send back `กำหนดวันใหม่` + `บันทึกผลอีกครั้ง` · waiting / closed info.
> 4. **ความคืบหน้า**: 4 stages แจ้งซ่อม · ช่างรับเรื่อง · ซ่อม · ให้คะแนนและปิดงาน (done = blue check + time, current = step colour + `ตอนนี้ · …`, later = number + what will happen). Smaller events nested under their stage (follower added, `เลื่อนวันเสร็จ · จาก … เป็น … · {เหตุผล}`, `ส่งกลับให้แก้ · “…”`, `ช่างรับแก้ไข`, an earlier resolve). No separate history list on screen (the print report has the full table).
> 5. **ข้อมูลงาน**: หมวดงาน · ความเร่งด่วน (badge + `ระบบกำหนดจากอาการ “…”`) · อุปกรณ์ · คาดว่าจะเสร็จ / ซ่อมเสร็จเมื่อ · ผู้แจ้ง (+ ผู้ติดตาม {n} คน) · ผู้ซ่อม (`ช่างของบริษัท` / `ช่างภายนอก · {ประเภท}`; contractor name for staff only).
> 6. **รูปและผลการซ่อม**: `ก่อนซ่อม` card (large photo 16:9, thumbs, text) then `หลังซ่อม` card (or a dashed placeholder until resolved; `ผลซ่อมครั้งก่อน` + send-back reason while reworking; the reporter's rating at the bottom when closed). Lightbox on tap.
> 7. Print (A4, `@media print`): header, facts, photos, full history table, sign-off lines ผู้แจ้ง · ผู้ซ่อม · ผู้อนุมัติ.


> **CR-005 (2026-10-15):** badge from `step` (`STEP` labels in `ticket-presentation.ts`); "รอคุณตรวจรับ" → "รอคุณประเมิน"; chip "คาดว่าจะเสร็จ {d MMM yyyy}" while in progress; result card adds "ผู้ดำเนินการ" (ช่างในระบบ / ช่างภายนอก · {types}, + name for staff) and, for staff, the contractor score; reporter score titled "คะแนนจากผู้แจ้ง". Info rows: ช่างผู้รับผิดชอบ ("รอช่างประเมิน" when empty), คาดว่าจะเสร็จ, ผู้ดำเนินการ, ส่งกลับให้แก้ (when > 0). Action bar (desktop aside + mobile bottom bar, dialogs rendered once): technician → **ประเมินงาน / เลื่อนวันคาดว่าเสร็จ** (S17), **บันทึกผลซ่อม** (→ S10, disabled with "ประเมินงาน (วันที่คาดว่าจะเสร็จ) ก่อนบันทึกผล" until assessed); reporter → **ส่งกลับให้แก้**, **ประเมินงาน** (S08). Timeline types: assessed / assessment_changed (คาดว่าจะเสร็จ …), resolved (ดำเนินการโดย …), sent_back, confirmed. Reserved-job and queue-move UI removed.


**CR-003 header card:** ticket no + copy · status badge (or solid "รอคุณตรวจรับ") · extra badges · title · one meta line (หมวดงาน · priority · location) · asset · the 4-step progress tracker from S06 (`TicketProgress`, captions per S06 "Progress tracker") · awaiting-mine deadline chip. Desktop: รายละเอียดจากผู้แจ้ง and ผลการซ่อม side by side from `2xl`. Visual reference: the S06 desktop preview pane (`../mockups/S06-my-tickets.html`); `../mockups/S07-ticket-detail.html` stays the reference for everything else.

- **Flows:** F06 (detail + timeline), F07 entry, F05 (hand over), F08-B (admin close), F21 (claim, start reserved, give back, go to record result), F22 (priority change) (see ../../02-flows.md)
- **Persona:** every role; reporter and technician on mobile, admin and executive on desktop (see ../../01-users.md)
- **Purpose of this screen (one sentence):** show everything about one ticket and offer exactly the actions this viewer may take in its current state.
- **Route:** `/repair/tickets/[id]` · `?action=confirm|sendback` opens S08 on load
- **Mockup:** `../mockups/S07-ticket-detail.html` (reporter on resolved ticket, technician on new / in_progress, admin desktop, executive read-only, S08 sheets)
- **Data:** ticket detail incl. photos, result, rating, timeline, allowed actions for the viewer; action calls (claim, start, give back, hand over, close, change priority) → `modules/repair/api.ts` (names fixed in 04-api-contract.md)

**The server decides which actions the viewer has** (field like `allowedActions`); the UI only renders them. The table below is what the server is expected to return — the UI must not re-implement these rules.

## Actions by viewer and status

| Viewer | Ticket | Actions shown (primary first) |
|---|---|---|
| Reporter | `resolved` | ตรวจรับงาน · ส่งกลับให้แก้ → S08 |
| Team lead who recorded it, or admin | `closed` + `team_handled` | ส่งต่อให้ช่าง (dialog, `_common.md` §7) |
| Technician of the category | `new`, not reserved, not holding a job | รับงาน (claim dialog) |
| Technician of the category | `new`, not reserved, holding a job | รับงาน **disabled** + helper "จบงานปัจจุบันก่อน (บันทึกผล หรือ คืนงาน)" + link "ไปที่งานปัจจุบัน" |
| Technician it is reserved for | `new` reserved (sent back) | เริ่มงาน (disabled with the same helper while holding another job) |
| Technician holding it | `in_progress` | บันทึกผลซ่อม → S10 · คืนงาน (dialog) |
| Admin | `new` / `in_progress` / `resolved` | ปิดงาน (destructive outline) · ความเร่งด่วน `Select` in the info card |
| Executive | any | none — read-only note "ผู้บริหารดูได้อย่างเดียว" (desktop info card only) |
| Subscriber, other viewers | any | none |

## Layout — mobile first

```
┌────────────────────────────┐
│ [UAT strip — dev/UAT only]  │
│ ←     รายละเอียดงาน          │ ← white top bar
│┌──────────────────────────┐│ ← header card
││ RP-2569-000142 [⧉]  [● ซ่อมเสร็จ รอตรวจรับ] ││
││ [รอคุณตรวจรับ]  ปิดอัตโนมัติ 17 ต.ค. 2569 10:15 หากไม่ตรวจรับ ││
││ แอร์ไม่เย็น · มีน้ำหยด         ││ ← H2 (18), wraps
││ ระบบปรับอากาศ · ▮▮▮ สูง        ││
││ 📍 อาคารหลัก ชั้น 5 · ห้องประชุม 5B ││
││ 🏷 AC-05-012 เครื่องปรับอากาศ ห้องประชุม 5B ││ ← only when linked to an asset
│└──────────────────────────┘│
│┌ รายละเอียดจากผู้แจ้ง ───────┐│
││ น้ำหยดใส่โต๊ะประชุม เริ่มตั้งแต่เช้า ││
││ [▢][▢] (photos, 88px, tap → lightbox) ││
││ แจ้งโดย วรรณา สุขประเสริฐ · ฝ่ายบัญชี ││
││ 14 ต.ค. 2569 08:40 · ผู้ติดตาม 2 คน ││
│└──────────────────────────┘│
│┌ ผลการซ่อม (resolved/closed) ┐│
││ ล้างแผงคอยล์เย็น เปลี่ยนท่อน้ำทิ้ง… ││
││ [▢][▢] รูปหลังซ่อม            ││
││ ช่างธนากร พึ่งบุญ · 14 ต.ค. 2569 10:15 ││
││ (closed+confirmed) ★★★★★ ยอดเยี่ยม "ขอบคุณค่ะ" ││
│└──────────────────────────┘│
│┌ ความคืบหน้า (timeline) ────┐│
││ ● ช่างบันทึกผล  10:15         ││ ← newest first, icon circle 32px per event
││ │ ช่างธนากร พึ่งบุญ            ││
││ ● ช่างรับงาน   09:20         ││
││ ● แจ้งซ่อม     08:40         ││
│└──────────────────────────┘│
├────────────────────────────┤
│ [ส่งกลับให้แก้] [✓ ตรวจรับงาน] │ ← sticky action bar (only when actions exist)
└────────────────────────────┘
```

Action bar variants (mobile, sticky bottom, white, `shadow-nav`):
- one primary action → one full-width button
- two actions → outline (left, 40%) + default (right, 60%)
- disabled claim/start → button disabled + helper text above it (Caption, `text-warning`) + link "ไปที่งานปัจจุบัน"
- admin → "ปิดงาน" outline destructive full width (priority is changed in the header card: tap the priority → `Select` sheet)

Desktop (≥1024px): sidebar + top bar (title "รายละเอียดงาน", back link "‹ กลับ" before the title). Grid `minmax(0,1fr) 340px`, gap 18:
- left: header card, รายละเอียดจากผู้แจ้ง, ผลการซ่อม, ความคืบหน้า
- right (sticky): **actions card** (buttons stacked, full width; helper text; executive note) and **info card**: สถานะ, ความเร่งด่วน (admin: `Select`), หมวดงาน, สถานที่, อุปกรณ์, ผู้แจ้ง, ช่างผู้รับผิดชอบ, ผู้ติดตาม {n} คน, ส่งกลับให้แก้ {n} ครั้ง (admin/executive only, F07 Added by Claude), อัปเดตล่าสุด

## Timeline events (newest first)

| Event | Label | Extra line | Icon / color | Visible to |
|---|---|---|---|---|
| created | แจ้งซ่อม | {reporter} | `Plus` / primary | all |
| subscriber added | {name} ติดตามเคสนี้ | their note + photos (if any) | `Bookmark` / muted | all |
| claimed | ช่างรับงาน | ช่าง{name} | `Wrench` / status-in-progress | all |
| given back | ช่างคืนงาน | เหตุผล: {reason} | `Undo2` / status-new | all |
| resolved | ช่างบันทึกผล | ช่าง{name} | `ClipboardCheck` / status-resolved | all |
| sent back | ส่งกลับให้แก้ | เหตุผล: {reason} + photos; if reserved: "รอช่าง{name}เริ่มงาน" | `RotateCcw` / status-resolved | all |
| started reserved | ช่างเริ่มงานแก้ | ช่าง{name} | `Wrench` / status-in-progress | all |
| confirmed | ตรวจรับแล้ว | ★ {n} (when rated) | `CircleCheck` / status-closed | all |
| auto closed | ปิดอัตโนมัติ | ไม่ได้ตรวจรับภายใน 3 วัน | `Clock` / status-closed | all |
| team handled | ทีมดำเนินการเอง | {what the team did} + photos | `Users` / status-closed | all |
| handed over | ส่งต่อให้ช่าง | เหตุผล: {reason} | `Forward` / status-new | all |
| admin closed | Admin ปิดงาน | เหตุผล: {reason} | `CircleX` / destructive | all |
| priority changed | เปลี่ยนความเร่งด่วน | {จาก} → {ไป} โดย {name} | `Gauge` / muted | all |
| queue moved | เลื่อนลำดับคิว | {จากลำดับ} → {ไปลำดับ} โดย {name} | `ArrowUpDown` / muted | admin, executive only (BR-F06-3) |

Each event shows actor and full date-time (`14 ต.ค. 2569 10:15`). Photos in events open the lightbox.

## Components

| Area | Component (design-system.md) | Notes |
|---|---|---|
| Top bar | white top bar (mobile) / desktop top bar | |
| Header card | `Card` + ticket no + copy `Button` ghost icon + status `Badge` + extra badges (`_common.md` §2) + `PriorityIndicator` | |
| Photos | thumbnails radius 12 + `Dialog` lightbox (full screen, swipe / arrow keys, counter "1/3", close) | |
| Result | `Card` + stars (read-only, `Star` icons filled `text-warning`) | |
| Timeline | vertical list, 2px `border` line, icon circles 32px | |
| Action bar | sticky bottom bar (mobile) / actions `Card` (desktop) with `Button`s | |
| Priority change | `Select` + change-priority dialog (`_common.md` §7) | admin only |
| Dialogs | claim, give back, hand over, close (`_common.md` §7); S08 | |

## Content and copy (exact Thai text)

| Element | Text |
|---|---|
| Title | รายละเอียดงาน |
| Section titles | รายละเอียดจากผู้แจ้ง · ผลการซ่อม · ความคืบหน้า |
| Header meta | แจ้งโดย {ชื่อ} · {ฝ่าย} · {date} · ผู้ติดตาม {n} คน |
| Auto-close notice (CR-003) | same deadline chip as S06: ปิดอัตโนมัติใน {n} วัน ({d MMM}) หากไม่ตรวจรับ · less than 1 day: ปิดอัตโนมัติวันนี้ {HH:mm} หากไม่ตรวจรับ |
| Result meta | ช่าง{ชื่อเต็ม} · {date} · label for photos: รูปหลังซ่อม |
| Rating labels | 1 ต้องปรับปรุง · 2 พอใช้ · 3 ดี · 4 ดีมาก · 5 ยอดเยี่ยม |
| No details | ไม่มีรายละเอียดเพิ่มเติม |
| Buttons | ตรวจรับงาน · ส่งกลับให้แก้ · รับงาน · เริ่มงาน · บันทึกผลซ่อม · คืนงาน · ส่งต่อให้ช่าง · ปิดงาน |
| Holding helper | จบงานปัจจุบันก่อน (บันทึกผล หรือ คืนงาน) · link ไปที่งานปัจจุบัน |
| ~~Executive note~~ | ~~ผู้บริหารดูได้อย่างเดียว~~ removed (CR-024) |
| Info card labels (desktop) | สถานะ · ความเร่งด่วน · หมวดงาน · สถานที่ · อุปกรณ์ · ผู้แจ้ง · ช่างผู้รับผิดชอบ · ผู้ติดตาม · ส่งกลับให้แก้ · อัปเดตล่าสุด |
| Info values | ผู้ติดตาม {n} คน · ส่งกลับให้แก้ {n} ครั้ง · ช่างผู้รับผิดชอบ none: ยังไม่มี |
| Toasts | รับงานแล้ว · เริ่มงานแล้ว · คืนงานแล้ว · ส่งต่อให้ช่างแล้ว · ปิดงานแล้ว · เปลี่ยนความเร่งด่วนแล้ว · คัดลอกเลขงานแล้ว |
| Error — already claimed | toast: งานนี้มีช่างรับไปแล้ว → navigate to S09 |
| Error — holding another job | toast: จบงานปัจจุบันก่อน (บันทึกผล หรือ คืนงาน) → refresh |
| Error — state changed (ticket closed / status moved on) | Alert at top: งานนี้มีการเปลี่ยนแปลง / โหลดข้อมูลล่าสุดให้แล้ว → refresh |
| Error — action not allowed | toast: คุณไม่มีสิทธิ์ทำรายการนี้ → refresh |
| Forbidden reason | งานนี้ไม่ได้อยู่ในรายการที่คุณแจ้ง ติดตาม หรือรับผิดชอบ |

## States

| State | What shows |
|---|---|
| Loading | Skeleton: header card (3 lines), photo row (3 squares), timeline (4 rows); action bar hidden until loaded. |
| Empty | No photos in an event → nothing; no details → "ไม่มีรายละเอียดเพิ่มเติม"; result card hidden until resolved. |
| Error | Load fails → whole-page error. Action fails → messages above; data never partially updates (refetch after every action). |
| Forbidden | `_common.md` §6 with the reason above. Not found → ticket-not-found state. |
| Success feedback | Toast after each action, then the page refetches; give back / claim errors navigate as listed. |

## Interactions

- Copy button copies `ticket_no`.
- `?action=confirm` / `?action=sendback` → open S08 in that mode once the ticket loads (only if the action is allowed; otherwise ignore and remove the query).
- รับงาน → claim dialog → on success toast "รับงานแล้ว", page shows the holder actions.
- เริ่มงาน (reserved) → no dialog → toast "เริ่มงานแล้ว".
- บันทึกผลซ่อม → S10 `/repair/tickets/{id}/resolve`.
- คืนงาน → give-back dialog → toast → navigate to S09.
- ส่งต่อให้ช่าง → hand-over dialog → toast → page refetches (status `new`).
- ปิดงาน → close dialog → toast → refetch.
- Priority `Select` (admin) → change-priority dialog → toast → refetch. Cancel restores the old value.
- "ไปที่งานปัจจุบัน" → S07 of the held ticket.
- Back (top bar) → previous page, or S06 when opened directly.
- Data refreshes when the page regains focus.
- Validation: reason fields in dialogs (`_common.md` §7).

## Acceptance checklist (Codex reports results in ../HANDOFF.md — does not edit this file)

- [ ] Matches `S07-ticket-detail.html` at 375px and 1280px for every frame
- [ ] Actions come only from the server's allowed-actions field; every row of the actions table is covered by a mock ticket
- [ ] Disabled claim / start shows the helper and link
- [ ] Timeline shows all event types with the exact labels; queue moves only for admin / executive
- [ ] Lightbox works with touch and keyboard
- [ ] All dialogs keep typed text on failure and show the exact copy
- [ ] Uses only design-system tokens and shadcn components
- [ ] Keyboard and screen-reader basics (action bar reachable, timeline is a list, status text not color-only)
- [ ] Works with mocks (`NEXT_PUBLIC_USE_MOCKS=true`)

## CR-099 — คลิปวิดีโอ (owner 2026-12-24)
- รายละเอียด: the report's clip under รูปภาพประกอบการแจ้ง; ผลการซ่อม: คลิปจากผู้แจ้ง / คลิปจากช่าง (คลิปจากทีม) under ก่อนซ่อม / หลังซ่อม; timeline and ประวัติ: the clip of each step (progress, result, send back, follow, team) after its photos. Native player (`controls`, `playsInline`), caption `คลิปที่แนบ · m:ss`.
- A clip the browser cannot play (e.g. iPhone HEVC on a PC): `เปิดคลิปนี้ในเบราว์เซอร์นี้ไม่ได้` + ดาวน์โหลดคลิป.
- Dialogs ส่งกลับให้แก้ (S08), อัปเดตความคืบหน้า, ปิดงานทีม and S10 ผลการซ่อม: field คลิปวิดีโอ (ไม่บังคับ, 1 คลิป ≤ 20 s), same rules as S03.
- PDF report: row `คลิปวิดีโอ — มีคลิปแนบ 1 คลิป (ดูในระบบ)` in แจ้งซ่อม / ผลการซ่อม.

## CR-100 (2026-12-25)

- A report (or result) sent with a clip and no photos: the photo area reads `แนบคลิปแทนรูป` instead of `ไม่มีรูปแนบ` / `ไม่มีรูปหลังซ่อม`; the clip plays below as in CR-099. `ปิดงานทีม` here still needs ≥ 1 photo. (CR-100)
