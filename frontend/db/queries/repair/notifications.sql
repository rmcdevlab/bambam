-- CR-063: who gets e-mail about a ticket. Rows come in rank order (reporter → subscriber → technician → admin);
-- the service keeps the first row per person, drops the person who acted (except the reporter's own report) and
-- people without an e-mail address.

-- name: ListTicketEmailRecipients :many
-- `technician` = the responsible in-house technician (assignee) and the technician who holds the job.
-- `admin` (CR-065, BR-F06-5): the owner Admin (accepted a moved job) if still an Admin → else the category's Admins →
-- else every Admin. Same rule as TicketAdminOwners. CR-067: the last step only when `all_admins_fallback` (settings
-- อีเมลแจ้งเตือน → หมวดที่ไม่มี Admin ผู้ดูแล = ส่งถึง Admin ทุกคน); otherwise no Admin gets the mail.
SELECT u.id, u.email, p.name, x.role
FROM (
    SELECT t.reporter_id AS user_id, 'reporter' AS role, 1 AS rank FROM repair.tickets t WHERE t.id = @ticket_id
    UNION ALL
    SELECT s.user_id, 'subscriber', 2 FROM repair.ticket_subscribers s WHERE s.ticket_id = @ticket_id
    UNION ALL
    SELECT t.assignee_id, 'technician', 3 FROM repair.tickets t WHERE t.id = @ticket_id AND t.assignee_id IS NOT NULL
    UNION ALL
    SELECT t.holder_id, 'technician', 3 FROM repair.tickets t WHERE t.id = @ticket_id AND t.holder_id IS NOT NULL
    UNION ALL
    SELECT a.id, 'admin', 4
    FROM repair.admins a
    CROSS JOIN repair.tickets t
    WHERE t.id = @ticket_id AND CASE
        WHEN EXISTS (SELECT 1 FROM repair.admins o WHERE o.id = t.owner_admin_id) THEN a.id = t.owner_admin_id
        WHEN EXISTS (SELECT 1 FROM repair.category_admins ca JOIN repair.admins ca_a ON ca_a.id = ca.user_id
                     WHERE ca.category_id = t.category_id)
            THEN EXISTS (SELECT 1 FROM repair.category_admins ca WHERE ca.category_id = t.category_id AND ca.user_id = a.id)
        ELSE @all_admins_fallback::boolean END
) x
JOIN platform.users u ON u.id = x.user_id
JOIN repair.people p ON p.id = u.id
WHERE u.email IS NOT NULL AND btrim(u.email) <> ''
ORDER BY x.rank, u.id;

-- name: DueAssessReminders :many
-- CR-072 (2): open tickets nobody has started (no repairer chosen) since they reached the queue — the report, or the
-- latest hand-over (F05) — at or before @due_before. CR-077 (owner 2026-12-09): repeated once a day until someone starts
-- it — due again when the last reminder is at or before @due_before (24 h ago). Locked so two maintenance runs never both send.
-- CR-095: the 24 h are working hours (holiday calendar), so @due_before only narrows the candidates (no job is due
-- sooner than 24 clock hours); `jobs.ts` decides with `lib/working-calendar.ts`. `queued_at` = report or latest hand-over.
SELECT t.id, t.assess_reminded_at, x.queued_at FROM repair.tickets t
CROSS JOIN LATERAL (SELECT GREATEST(t.created_at, COALESCE((SELECT max(e.created_at) FROM repair.ticket_events e
                                       WHERE e.ticket_id = t.id AND e.type = 'handed_over'), t.created_at)) AS queued_at) x
WHERE t.status = 'in_progress' AND t.work_by IS NULL
  AND (t.assess_reminded_at IS NULL OR t.assess_reminded_at <= @due_before)
  AND x.queued_at <= @due_before
ORDER BY t.created_at, t.id
LIMIT 1000
FOR UPDATE OF t SKIP LOCKED;

-- name: MarkAssessReminded :exec
UPDATE repair.tickets SET assess_reminded_at = @now WHERE id = ANY(@ids::uuid[]);
