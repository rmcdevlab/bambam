-- repair CR-074 / CR-076: the daily SLA reminder and the dashboard. CR-076: SLA = the technician's expected date
-- (`expected_done_on`); the CR-074 per-category SLA settings and `tickets.sla_*` are gone.

-- name: SlaDigestTickets :many
-- Open jobs (not yet ซ่อมเสร็จ) whose expected date is on or before @until (CR-095: the next working day).
-- `technician_*` = the responsible in-house technician (assignee, else the holder).
SELECT t.id, t.ticket_no, t.category_id, c.name AS category_name, t.category_other, t.symptom_other, t.priority,
       t.expected_done_on, t.work_by, t.created_at, t.send_back_count,
       b.name AS building_name, f.name AS floor_name, rm.name AS room_name, t.location_detail,
       ct.name AS contractor_name, COALESCE(asg.name, hp.name) AS technician_name,
       (SELECT string_agg(s.name, ' · ' ORDER BY ts.sort_order) FROM repair.ticket_symptoms ts
        JOIN repair.symptoms s ON s.id = ts.symptom_id WHERE ts.ticket_id = t.id) AS symptoms
FROM repair.tickets t
LEFT JOIN repair.categories c ON c.id = t.category_id
JOIN platform.buildings b ON b.id = t.building_id
JOIN platform.floors f ON f.id = t.floor_id
LEFT JOIN platform.rooms rm ON rm.id = t.room_id
LEFT JOIN repair.contractors ct ON ct.id = t.contractor_id
LEFT JOIN repair.people asg ON asg.id = t.assignee_id
LEFT JOIN repair.people hp ON hp.id = t.holder_id
WHERE t.status = 'in_progress' AND t.expected_done_on IS NOT NULL AND t.expected_done_on <= @until::date
ORDER BY t.expected_done_on, t.created_at, t.id;

-- name: DashboardTickets :many
-- Dashboard (CR-074): every ticket created since @since plus every ticket not closed yet, with the place / category /
-- responsible / source filters applied. CR-076 @source: '' (all) · 'technician' (went to a technician) · 'team'
-- (team-handled records, F04). CR-096: @admin_owner = an Admin's id (the job's Admin ผู้ดูแล, same rule as S11
-- งานที่ดูแล: the owner Admin while still an Admin, else the category's Admins); @work_by: '' (all) · 'in_house' ·
-- 'outside' (contractor or CPO). reschedule_count = expected-date changes from one date to another (เลื่อนแผน).
SELECT t.id, t.ticket_no, t.status, t.closed_reason, t.priority, t.category_id, c.name AS category_name, c.icon AS category_icon,
       t.category_other, t.symptom_other, t.building_id, b.name AS building_name, t.floor_id, f.name AS floor_name,
       rm.name AS room_name, t.location_detail, t.work_by, t.send_back_count, t.rating,
       t.created_at, t.assessed_at, t.resolved_at, t.closed_at, t.auto_close_at, t.expected_done_on,
       (SELECT count(*) FROM (
          SELECT e.type, e.data->>'expectedDoneOn' AS day,
                 lag(e.data->>'expectedDoneOn') OVER (ORDER BY e.created_at, e.id) AS before
          FROM repair.ticket_events e
          WHERE e.ticket_id = t.id AND e.type IN ('assessed', 'assessment_changed')) d
        WHERE d.type = 'assessment_changed' AND d.before IS NOT NULL AND d.day IS NOT NULL AND d.day <> d.before) AS reschedule_count,
       GREATEST(t.created_at, (SELECT max(e.created_at) FROM repair.ticket_events e
                               WHERE e.ticket_id = t.id AND e.type = 'handed_over')) AS queued_at,
       t.assignee_id, COALESCE(asg.name, hp.name) AS technician_name, ct.name AS contractor_name,
       (SELECT string_agg(s.name, ' · ' ORDER BY ts.sort_order) FROM repair.ticket_symptoms ts
        JOIN repair.symptoms s ON s.id = ts.symptom_id WHERE ts.ticket_id = t.id) AS symptoms,
       ARRAY(SELECT s.name FROM repair.ticket_symptoms ts JOIN repair.symptoms s ON s.id = ts.symptom_id
             WHERE ts.ticket_id = t.id ORDER BY ts.sort_order) AS symptom_list
FROM repair.tickets t
LEFT JOIN repair.categories c ON c.id = t.category_id
JOIN platform.buildings b ON b.id = t.building_id
JOIN platform.floors f ON f.id = t.floor_id
LEFT JOIN platform.rooms rm ON rm.id = t.room_id
LEFT JOIN repair.contractors ct ON ct.id = t.contractor_id
LEFT JOIN repair.people asg ON asg.id = t.assignee_id
LEFT JOIN repair.people hp ON hp.id = t.holder_id
WHERE (t.created_at >= @since OR t.status <> 'closed')
  AND (@source::text = ''
       OR (@source::text = 'team' AND (t.closed_reason = 'team_handled' OR t.status = 'team_working'))
       OR (@source::text = 'technician' AND t.closed_reason IS DISTINCT FROM 'team_handled' AND t.status <> 'team_working'))
  AND (sqlc.narg('building_id')::uuid IS NULL OR t.building_id = sqlc.narg('building_id')::uuid)
  AND (sqlc.narg('floor_id')::uuid IS NULL OR t.floor_id = sqlc.narg('floor_id')::uuid)
  AND (sqlc.narg('category_id')::uuid IS NULL OR t.category_id = sqlc.narg('category_id')::uuid)
  AND (@work_by::text = ''
       OR (@work_by::text = 'in_house' AND t.work_by = 'in_house')
       OR (@work_by::text = 'outside' AND t.work_by IN ('contractor', 'cpo')))
  AND (sqlc.narg('admin_owner')::uuid IS NULL OR CASE
        WHEN EXISTS (SELECT 1 FROM repair.admins o WHERE o.id = t.owner_admin_id) THEN t.owner_admin_id = sqlc.narg('admin_owner')::uuid
        ELSE EXISTS (SELECT 1 FROM repair.category_admins ca WHERE ca.category_id = t.category_id AND ca.user_id = sqlc.narg('admin_owner')::uuid) END)
ORDER BY t.created_at;

-- name: DateReminderTickets :many
-- CR-093: jobs started without an expected date (step awaiting_date, รอประเมินงาน): in progress, a repairer chosen
-- (`work_by`), no `expected_done_on`. `assessed_at` = when เริ่มดำเนินการ was pressed.
SELECT t.id, t.ticket_no, t.category_id, c.name AS category_name, t.category_other, t.symptom_other, t.priority,
       t.work_by, t.created_at, t.assessed_at,
       b.name AS building_name, f.name AS floor_name, rm.name AS room_name, t.location_detail,
       ct.name AS contractor_name, COALESCE(asg.name, hp.name) AS technician_name,
       (SELECT string_agg(s.name, ' · ' ORDER BY ts.sort_order) FROM repair.ticket_symptoms ts
        JOIN repair.symptoms s ON s.id = ts.symptom_id WHERE ts.ticket_id = t.id) AS symptoms
FROM repair.tickets t
LEFT JOIN repair.categories c ON c.id = t.category_id
JOIN platform.buildings b ON b.id = t.building_id
JOIN platform.floors f ON f.id = t.floor_id
LEFT JOIN platform.rooms rm ON rm.id = t.room_id
LEFT JOIN repair.contractors ct ON ct.id = t.contractor_id
LEFT JOIN repair.people asg ON asg.id = t.assignee_id
LEFT JOIN repair.people hp ON hp.id = t.holder_id
WHERE t.status = 'in_progress' AND t.work_by IS NOT NULL AND t.expected_done_on IS NULL
ORDER BY t.assessed_at NULLS FIRST, t.created_at, t.id;
