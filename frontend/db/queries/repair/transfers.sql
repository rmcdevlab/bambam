-- CR-065: โยกงาน (move a job to another Admin, who accepts it) and the Admins who look after each category.
-- "Admin" = repair.admins: users whose role has `repair.ticket.transfer` (super_admin always), demo users only while
-- the role switcher is on (CR-068).

-- name: ListAdmins :many
-- #39 / settings #58: every Admin, by name.
SELECT p.id, p.name, p.department
FROM repair.admins a
JOIN repair.people p ON p.id = a.id
ORDER BY p.name, p.id;

-- name: ListCategoryAdminLinks :many
-- The categories each Admin looks after (#39) and the Admins of each category (settings #32 / #58). Users who are no
-- longer Admins are left out (their rows stay, so giving the role back restores them).
SELECT ca.category_id, c.name AS category_name, ca.user_id, p.name, p.department
FROM repair.category_admins ca
JOIN repair.admins a ON a.id = ca.user_id
JOIN repair.categories c ON c.id = ca.category_id
JOIN repair.people p ON p.id = ca.user_id
ORDER BY c.sort_order, c.name, p.name, p.id;

-- name: IsAdmin :one
SELECT EXISTS (SELECT 1 FROM repair.admins WHERE id = @id)::boolean AS is_admin;

-- name: LockPendingTransfer :many
-- The ticket row is locked first (LockTicket), so this sees every concurrent decision.
SELECT id, ticket_id, from_id, to_id, reason, created_at
FROM repair.ticket_transfers
WHERE ticket_id = @ticket_id AND status = 'pending'
FOR UPDATE;

-- name: InsertTransfer :exec
INSERT INTO repair.ticket_transfers (id, ticket_id, from_id, to_id, reason, created_at)
VALUES (@id, @ticket_id, @from_id, @to_id, @reason, @now);

-- name: DecideTransfer :exec
UPDATE repair.ticket_transfers
SET status = @status, decided_note = sqlc.narg('decided_note')::text, decided_at = @now
WHERE id = @id AND status = 'pending';

-- name: SetTicketOwnerAdmin :exec
-- Staff-only change: updated_at stays (S06 orders the reporter's list by it).
UPDATE repair.tickets SET owner_admin_id = @owner_admin_id WHERE id = @id;

-- name: CancelPendingTransfers :many
-- BR-F08B-2: closing a ticket in any way cancels its pending move (no e-mail).
UPDATE repair.ticket_transfers
SET status = 'cancelled', decided_at = @now
WHERE ticket_id = ANY(@ticket_ids::uuid[]) AND status = 'pending'
RETURNING id, ticket_id, to_id;

-- name: PendingTransfersForTickets :many
SELECT tr.id, tr.ticket_id, tr.reason, tr.created_at,
       tr.from_id, fp.name AS from_name, fp.department AS from_department,
       tr.to_id, tp.name AS to_name, tp.department AS to_department
FROM repair.ticket_transfers tr
JOIN repair.people fp ON fp.id = tr.from_id
JOIN repair.people tp ON tp.id = tr.to_id
WHERE tr.ticket_id = ANY(@ticket_ids::uuid[]) AND tr.status = 'pending';

-- name: TicketAdminOwners :many
-- S07 `Admin ผู้ดูแล`: the owner Admin (`owner`) and the category's Admins (`category`); the service picks owner →
-- category → every Admin (BR-F32-7). Same rule as ListTicketEmailRecipients.
SELECT 'owner'::text AS kind, p.id, p.name, p.department
FROM repair.tickets t
JOIN repair.admins a ON a.id = t.owner_admin_id
JOIN repair.people p ON p.id = t.owner_admin_id
WHERE t.id = @ticket_id
UNION ALL
SELECT 'category'::text, p.id, p.name, p.department
FROM repair.tickets t
JOIN repair.category_admins ca ON ca.category_id = t.category_id
JOIN repair.admins a ON a.id = ca.user_id
JOIN repair.people p ON p.id = ca.user_id
WHERE t.id = @ticket_id
ORDER BY 1 DESC, 3, 2;

-- name: TicketAdminOwnersForTickets :many
-- CR-083: TicketAdminOwners for a page of tickets (S11 column `Admin ผู้ดูแล`); same rows, keyed by ticket.
SELECT t.id AS ticket_id, 'owner'::text AS kind, p.id, p.name, p.department
FROM repair.tickets t
JOIN repair.admins a ON a.id = t.owner_admin_id
JOIN repair.people p ON p.id = t.owner_admin_id
WHERE t.id = ANY(@ticket_ids::uuid[])
UNION ALL
SELECT t.id, 'category'::text, p.id, p.name, p.department
FROM repair.tickets t
JOIN repair.category_admins ca ON ca.category_id = t.category_id
JOIN repair.admins a ON a.id = ca.user_id
JOIN repair.people p ON p.id = ca.user_id
WHERE t.id = ANY(@ticket_ids::uuid[])
ORDER BY 1, 2 DESC, 4, 3;

-- name: UserEmail :one
SELECT u.id, u.email, p.name, p.department FROM platform.users u JOIN repair.people p ON p.id = u.id WHERE u.id = @id;

-- name: LockCategoryAdmins :many
-- settings #59: every stored row (Admin or not) so the change list compares like with like.
SELECT ca.user_id FROM repair.category_admins ca WHERE ca.category_id = @category_id FOR UPDATE;

-- name: DeleteCategoryAdmins :exec
DELETE FROM repair.category_admins WHERE category_id = @category_id AND NOT (user_id = ANY(@keep_ids::uuid[]));

-- name: InsertCategoryAdmins :exec
INSERT INTO repair.category_admins (category_id, user_id)
SELECT @category_id, unnest(@user_ids::uuid[])
ON CONFLICT DO NOTHING;

-- name: PeopleEmails :many
SELECT u.id, u.email, p.name FROM platform.users u JOIN repair.people p ON p.id = u.id WHERE u.id = ANY(@ids::uuid[]);
