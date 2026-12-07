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
