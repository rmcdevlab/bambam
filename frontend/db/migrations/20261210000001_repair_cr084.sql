-- +goose Up
-- CR-084 (owner 2026-12-10):
--  (1) SLA reminder CC is its own list per category. `repair.email_cc` gets `slaByCategory` next to `byCategory`; it
--      starts as a copy of today's list, so the T + 1 / T + n mail goes to the same addresses until the owner edits it.
--  (4) โยกงานมาที่ตัวเอง: timeline event `transfer_taken` (an Admin makes themself the job's Admin ผู้ดูแล at once).
--  (5) พื้นที่ภายนอกอาคาร: a last zone `อื่น ๆ` with one spot `อื่น ๆ` whose place the reporter types (rooms.is_other →
--      บอกจุดเพิ่มเติม becomes required). Only when the CR-014 outdoor building exists.

UPDATE platform.app_settings
SET value = value || jsonb_build_object('slaByCategory', COALESCE(value -> 'byCategory', '{}'::jsonb))
WHERE key = 'repair.email_cc' AND NOT value ? 'slaByCategory';

ALTER TABLE repair.ticket_events DROP CONSTRAINT ticket_events_type_check;
ALTER TABLE repair.ticket_events ADD CONSTRAINT ticket_events_type_check CHECK (type IN (
    'created', 'subscribed', 'assessed', 'assessment_changed', 'resolved', 'sent_back', 'confirmed',
    'auto_closed', 'team_handled', 'handed_over', 'admin_closed', 'priority_changed', 'progress_updated',
    'repairer_changed', 'transfer_requested', 'transfer_accepted', 'transfer_declined', 'transfer_cancelled',
    'transfer_taken'));

ALTER TABLE platform.rooms ADD COLUMN is_other boolean NOT NULL DEFAULT false;

INSERT INTO platform.floors (id, building_id, name, level)
SELECT 'c084f100-0000-4000-8000-000000000001', b.id, 'อื่น ๆ', COALESCE(max(f.level), 0) + 1
FROM platform.buildings b
LEFT JOIN platform.floors f ON f.building_id = b.id
WHERE b.id = 'c014b1d0-0000-4000-8000-000000000001'
GROUP BY b.id
ON CONFLICT (id) DO NOTHING;

INSERT INTO platform.rooms (id, floor_id, name, area_type, sort_order, is_other)
SELECT 'c084e000-0000-4000-8000-000000000001', f.id, 'อื่น ๆ', 'other', 0, true
FROM platform.floors f WHERE f.id = 'c084f100-0000-4000-8000-000000000001'
ON CONFLICT (id) DO NOTHING;

-- +goose Down
-- The zone stays if a ticket already uses it (switched off instead).
UPDATE platform.rooms SET is_active = false WHERE id = 'c084e000-0000-4000-8000-000000000001'
    AND EXISTS (SELECT 1 FROM repair.tickets t WHERE t.room_id = 'c084e000-0000-4000-8000-000000000001');
UPDATE platform.floors SET is_active = false WHERE id = 'c084f100-0000-4000-8000-000000000001'
    AND EXISTS (SELECT 1 FROM repair.tickets t WHERE t.floor_id = 'c084f100-0000-4000-8000-000000000001');
DELETE FROM platform.rooms WHERE id = 'c084e000-0000-4000-8000-000000000001'
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.room_id = 'c084e000-0000-4000-8000-000000000001');
DELETE FROM platform.floors WHERE id = 'c084f100-0000-4000-8000-000000000001'
    AND NOT EXISTS (SELECT 1 FROM platform.rooms r WHERE r.floor_id = 'c084f100-0000-4000-8000-000000000001');
ALTER TABLE platform.rooms DROP COLUMN is_other;

DELETE FROM repair.ticket_events WHERE type = 'transfer_taken';
ALTER TABLE repair.ticket_events DROP CONSTRAINT ticket_events_type_check;
ALTER TABLE repair.ticket_events ADD CONSTRAINT ticket_events_type_check CHECK (type IN (
    'created', 'subscribed', 'assessed', 'assessment_changed', 'resolved', 'sent_back', 'confirmed',
    'auto_closed', 'team_handled', 'handed_over', 'admin_closed', 'priority_changed', 'progress_updated',
    'repairer_changed', 'transfer_requested', 'transfer_accepted', 'transfer_declined', 'transfer_cancelled'));

UPDATE platform.app_settings SET value = value - 'slaByCategory' WHERE key = 'repair.email_cc';
