-- +goose Up
-- CR-065 (owner 2026-12-01): Admin work categories + โยกงาน with an accept step.
--  * repair.category_admins: the Admins who look after a category (settings S22). A ticket without an owner Admin
--    mails its category's Admins; a category with none mails every Admin (as before).
--  * repair.tickets.owner_admin_id: the Admin who accepted a moved job; that Admin alone gets the Admin e-mail.
--  * repair.ticket_transfers: one move request; `pending` until the receiver accepts / declines or the sender cancels.
--    At most one pending request per ticket. Closing a ticket cancels its pending request.
--  * timeline events transfer_requested / transfer_accepted / transfer_declined / transfer_cancelled (staff only).
--  * permission repair.ticket.transfer for admin (super_admin holds every key in code; its row is seeded too).
-- Who counts as an Admin for CR-065: users whose role is `admin` (targets, category Admins, e-mail). The env-defined
-- Superadmin has no role row and is never a target (BR-F32-2).
CREATE VIEW repair.admins AS
SELECT DISTINCT u.id
FROM platform.users u
JOIN platform.user_roles ur ON ur.employee_code = u.employee_code
JOIN platform.roles r ON r.id = ur.role_id
WHERE r.key = 'admin';

CREATE TABLE repair.category_admins (
    category_id uuid NOT NULL REFERENCES repair.categories (id) ON DELETE CASCADE,
    user_id     uuid NOT NULL REFERENCES platform.users (id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (category_id, user_id)
);
CREATE INDEX category_admins_user_idx ON repair.category_admins (user_id);

ALTER TABLE repair.tickets ADD COLUMN owner_admin_id uuid REFERENCES platform.users (id) ON DELETE SET NULL;

CREATE TABLE repair.ticket_transfers (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id    uuid NOT NULL REFERENCES repair.tickets (id) ON DELETE CASCADE,
    from_id      uuid NOT NULL REFERENCES platform.users (id),
    to_id        uuid NOT NULL REFERENCES platform.users (id),
    reason       text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
    status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
    decided_note text CHECK (decided_note IS NULL OR char_length(decided_note) <= 500),
    created_at   timestamptz NOT NULL,
    decided_at   timestamptz,
    CHECK (from_id <> to_id)
);
CREATE UNIQUE INDEX ticket_transfers_one_pending ON repair.ticket_transfers (ticket_id) WHERE status = 'pending';
CREATE INDEX ticket_transfers_to_pending ON repair.ticket_transfers (to_id) WHERE status = 'pending';

ALTER TABLE repair.ticket_events DROP CONSTRAINT ticket_events_type_check;
ALTER TABLE repair.ticket_events ADD CONSTRAINT ticket_events_type_check CHECK (type IN (
    'created', 'subscribed', 'assessed', 'assessment_changed', 'resolved', 'sent_back', 'confirmed',
    'auto_closed', 'team_handled', 'handed_over', 'admin_closed', 'priority_changed', 'progress_updated',
    'repairer_changed', 'transfer_requested', 'transfer_accepted', 'transfer_declined', 'transfer_cancelled'));

INSERT INTO platform.role_permissions (role_id, permission)
SELECT r.id, 'repair.ticket.transfer' FROM platform.roles r WHERE r.key IN ('admin', 'super_admin')
ON CONFLICT DO NOTHING;

-- an S24 page open since before this migration gets VERSION_CONFLICT instead of saving over it
UPDATE platform.permission_matrix SET version = version + 1, updated_at = now();

-- +goose Down
DELETE FROM platform.role_permissions WHERE permission = 'repair.ticket.transfer';
UPDATE platform.permission_matrix SET version = version + 1, updated_at = now();

DELETE FROM repair.ticket_events WHERE type IN ('transfer_requested', 'transfer_accepted', 'transfer_declined', 'transfer_cancelled');
ALTER TABLE repair.ticket_events DROP CONSTRAINT ticket_events_type_check;
ALTER TABLE repair.ticket_events ADD CONSTRAINT ticket_events_type_check CHECK (type IN (
    'created', 'subscribed', 'assessed', 'assessment_changed', 'resolved', 'sent_back', 'confirmed',
    'auto_closed', 'team_handled', 'handed_over', 'admin_closed', 'priority_changed', 'progress_updated',
    'repairer_changed'));

DROP TABLE repair.ticket_transfers;
ALTER TABLE repair.tickets DROP COLUMN owner_admin_id;
DROP TABLE repair.category_admins;
DROP VIEW repair.admins;
