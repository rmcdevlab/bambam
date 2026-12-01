-- CR-063: who gets e-mail about a ticket. Rows come in rank order (reporter → subscriber → technician → admin);
-- the service keeps the first row per person, drops the person who acted (except the reporter's own report) and
-- people without an e-mail address.

-- name: ListTicketEmailRecipients :many
-- `technician` = the responsible in-house technician (assignee) and the technician who holds the job.
-- `admin` = every Admin for now. CR-063 item 4 (designed, not built) replaces this one branch with the Admins of the
-- ticket's category, or the Admin the job was moved to.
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
    SELECT au.id, 'admin', 4
    FROM platform.users au
    JOIN platform.user_roles ur ON ur.employee_code = au.employee_code
    JOIN platform.roles r ON r.id = ur.role_id
    WHERE r.key = 'admin'
) x
JOIN platform.users u ON u.id = x.user_id
JOIN repair.people p ON p.id = u.id
WHERE u.email IS NOT NULL AND btrim(u.email) <> ''
ORDER BY x.rank, u.id;
