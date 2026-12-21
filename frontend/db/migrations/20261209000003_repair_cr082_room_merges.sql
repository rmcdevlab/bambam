-- +goose Up
-- CR-082 (owner 2026-12-09): two room merges.
--  1. อาคาร 1 ชั้น 5: RMC Network 1 + ห้องย่อย + บัญชี become one room, Safety and Environment (x 0–12, z 0–6).
--  2. อาคาร 2 ชั้น 2: ทีม Marketing and Branding + พื้นที่ทำงาน ชั้น 2 become one room, Key Account Management2
--     (x 0–24, z 9–15). ("Key Account Management" is already a room on that floor in bam_workspace, renamed in settings.)
-- The first room of each merge keeps its id and takes the new name and outline. The rooms that go are switched off,
-- never deleted (D-047): closed tickets keep them. Their active equipment and open tickets move to the kept room (open
-- tickets keep the old room name in front of location_detail, as CR-069).
-- No temp tables: sqlc reads this file.

UPDATE platform.rooms r SET name = v.name, plan_shape = v.shape::jsonb, is_active = true, updated_at = now()
FROM (VALUES
    ('c016e005-0000-4000-8000-000000000001', 'Safety and Environment', '[[0,0],[12,0],[12,6],[0,6]]'),
    ('c027e202-0000-4000-8000-000000000007', 'Key Account Management2', '[[0,9],[24,9],[24,15],[0,15]]')
) AS v (id, name, shape)
WHERE r.id = v.id::uuid;

-- (old room, kept room)
UPDATE platform.assets a SET room_id = m.new_id::uuid, updated_at = now()
FROM (VALUES
    ('c016e005-0000-4000-8000-000000000002', 'c016e005-0000-4000-8000-000000000001'),
    ('c016e005-0000-4000-8000-000000000003', 'c016e005-0000-4000-8000-000000000001'),
    ('c027e202-0000-4000-8000-000000000008', 'c027e202-0000-4000-8000-000000000007')
) AS m (old_id, new_id)
WHERE a.room_id = m.old_id::uuid;

UPDATE repair.tickets t SET
    room_id = m.new_id::uuid,
    location_detail = CASE
        WHEN t.location_detail IS NULL OR t.location_detail = '' THEN left(old_room.name, 100)
        ELSE left(old_room.name || ' · ' || t.location_detail, 100)
    END,
    updated_at = now()
FROM (VALUES
    ('c016e005-0000-4000-8000-000000000002', 'c016e005-0000-4000-8000-000000000001'),
    ('c016e005-0000-4000-8000-000000000003', 'c016e005-0000-4000-8000-000000000001'),
    ('c027e202-0000-4000-8000-000000000008', 'c027e202-0000-4000-8000-000000000007')
) AS m (old_id, new_id), platform.rooms old_room
WHERE t.room_id = m.old_id::uuid AND old_room.id = m.old_id::uuid AND t.status <> 'closed';

UPDATE platform.rooms SET is_active = false, updated_at = now()
WHERE id IN ('c016e005-0000-4000-8000-000000000002', 'c016e005-0000-4000-8000-000000000003',
    'c027e202-0000-4000-8000-000000000008');

-- +goose Down
-- Names, outlines and switched-off rooms come back; equipment and tickets stay where the Up moved them.
UPDATE platform.rooms r SET name = v.name, plan_shape = v.shape::jsonb, is_active = true, updated_at = now()
FROM (VALUES
    ('c016e005-0000-4000-8000-000000000001', 'RMC Network 1', '[[0,0],[6,0],[6,6],[0,6]]'),
    ('c016e005-0000-4000-8000-000000000002', 'ห้องย่อย', '[[6,0],[8,0],[8,6],[6,6]]'),
    ('c016e005-0000-4000-8000-000000000003', 'บัญชี', '[[8,0],[12,0],[12,6],[8,6]]'),
    ('c027e202-0000-4000-8000-000000000007', 'ทีม Marketing and Branding', '[[0,9],[12,9],[12,12],[3,12],[3,15],[0,15]]'),
    ('c027e202-0000-4000-8000-000000000008', 'พื้นที่ทำงาน ชั้น 2', '[[12,9],[24,9],[24,15],[3,15],[3,12],[12,12]]')
) AS v (id, name, shape)
WHERE r.id = v.id::uuid;
