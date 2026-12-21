-- +goose Up
-- CR-069 (owner 2026-12-08): floor-plan updates marked in red on the owner's screenshots / plan sheets.
--  1. อาคาร 1 ชั้น 2: new meeting room ห้องประชุม อ.1 ห้อง 201 at the east end of Call center 2 (x 20–24, z 9–15).
--  2. อาคาร 1 ชั้น 5: RMC Network 2 + Franchise become one room, Franchise Management (x 4–16, z 9–15).
--  3. อาคาร 2 ชั้น 3: new room ห้อง Vice President at the west end of น. Digital Construction (x 0–3, z 9–15).
--  4. อาคาร 3: floor 2 (plan sheet A-07): 36 × 10 m over the east half, x 36–72 / z 7–17 of the floor-1 grid (the
--     plan stays 72 × 17 so both floors share coordinates); RMC Metro 325.50 m² + common area 34.50 m² at the east end.
--  5. CPAC Warehouse 2: the CPAC SB&M partition goes; บ.เท็กซ์พลอร์ takes the whole 40 × 15 m floor.
--  6. อาคาร Riverside 2 ชั้น 1: no partitions — one room SSB ออกแบบและติดตั้ง — except the front strip along grid 4–5:
--     common area (x 10–26), ห้องกาแฟ (x 19–23, where the owner's yellow label is) and ห้องน้ำ (x 23–26). The entrance
--     porch (x 10–16, z 10.9–12.6) is not hatched on the sheet and belongs to no room.
-- Rooms that go are switched off, never deleted (D-047): closed tickets keep them. Their active equipment and open tickets
-- move to the room that now covers them (open tickets keep the old room name in front of location_detail, as
-- 20261020000002). Equipment of a shrunk room that now stands inside the new room moves into it.
-- A new room whose name is already used on its floor (added in settings) gets the outline instead of a second row.
-- No temp tables: sqlc reads this file.

-- ---- 4. อาคาร 3 ชั้น 2 (floor first: the rooms below look it up by level) ----
INSERT INTO platform.floors (id, building_id, name, level) VALUES
    ('c069f200-0000-4000-8000-000000000302', 'c030b1d0-0000-4000-8000-000000000003', '2', 2)
ON CONFLICT DO NOTHING;
UPDATE platform.floors SET is_active = true, updated_at = now()
WHERE building_id = 'c030b1d0-0000-4000-8000-000000000003' AND level = 2 AND NOT is_active;
INSERT INTO platform.floor_plans (floor_id, width_m, depth_m)
SELECT f.id, 72, 17 FROM platform.floors f
WHERE f.building_id = 'c030b1d0-0000-4000-8000-000000000003' AND f.level = 2
ON CONFLICT (floor_id) DO NOTHING;
INSERT INTO platform.rooms (id, floor_id, name, area_type, sort_order, plan_shape)
SELECT v.id::uuid, f.id, v.name, v.area_type, v.sort_order, v.shape::jsonb
FROM platform.floors f, (VALUES
    ('c069e000-0000-4000-8000-000000030201', 'RMC Metro', 'office', 1, '[[36,7],[69,7],[69,14],[67.5,14],[67.5,17],[36,17]]'),
    ('c069e000-0000-4000-8000-000000030299', 'พื้นที่ส่วนกลางชั้น 2', 'common_area', 1000, '[[69,7],[72,7],[72,17],[67.5,17],[67.5,14],[69,14]]')
) AS v (id, name, area_type, sort_order, shape)
WHERE f.building_id = 'c030b1d0-0000-4000-8000-000000000003' AND f.level = 2
ON CONFLICT DO NOTHING;
UPDATE platform.site_blocks SET storeys = 2, updated_at = now()
WHERE building_id = 'c030b1d0-0000-4000-8000-000000000003';

-- ---- new rooms on existing floors (1, 3, 6) ----
INSERT INTO platform.rooms (id, floor_id, name, area_type, sort_order, plan_shape) VALUES
    ('c016e002-0000-4000-8000-000000000006', 'c016f100-0000-4000-8000-000000000002', 'ห้องประชุม อ.1 ห้อง 201', 'meeting_room', 6, '[[20,9],[24,9],[24,15],[20,15]]'),
    ('c027e203-0000-4000-8000-000000000009', 'c027f200-0000-4000-8000-000000000003', 'ห้อง Vice President', 'office', 9, '[[0,9],[3,9],[3,15],[0,15]]'),
    ('c031e000-0000-4000-8000-000000080105', 'c031f200-0000-4000-8000-000000000801', 'ห้องกาแฟ', 'pantry', 5, '[[19,10.1],[23,10.1],[23,12.6],[19,12.6]]'),
    ('c031e000-0000-4000-8000-000000080106', 'c031f200-0000-4000-8000-000000000801', 'ห้องน้ำ', 'restroom', 6, '[[23,8.7],[26,8.7],[26,12.6],[23,12.6]]')
ON CONFLICT DO NOTHING;

-- every new room (also one that already existed under that name) gets its outline and is on
UPDATE platform.rooms r SET area_type = v.area_type, plan_shape = v.shape::jsonb, is_active = true, updated_at = now()
FROM platform.floors f, (VALUES
    ('c030b1d0-0000-4000-8000-000000000003', 2, 'RMC Metro', 'office', '[[36,7],[69,7],[69,14],[67.5,14],[67.5,17],[36,17]]'),
    ('c030b1d0-0000-4000-8000-000000000003', 2, 'พื้นที่ส่วนกลางชั้น 2', 'common_area', '[[69,7],[72,7],[72,17],[67.5,17],[67.5,14],[69,14]]'),
    ('c016b1d0-0000-4000-8000-000000000001', 2, 'ห้องประชุม อ.1 ห้อง 201', 'meeting_room', '[[20,9],[24,9],[24,15],[20,15]]'),
    ('c027b1d0-0000-4000-8000-000000000002', 3, 'ห้อง Vice President', 'office', '[[0,9],[3,9],[3,15],[0,15]]'),
    ('c031b1d0-0000-4000-8000-000000000008', 1, 'ห้องกาแฟ', 'pantry', '[[19,10.1],[23,10.1],[23,12.6],[19,12.6]]'),
    ('c031b1d0-0000-4000-8000-000000000008', 1, 'ห้องน้ำ', 'restroom', '[[23,8.7],[26,8.7],[26,12.6],[23,12.6]]')
) AS v (building_id, level, name, area_type, shape)
WHERE f.building_id = v.building_id::uuid AND f.level = v.level AND r.floor_id = f.id AND lower(r.name) = lower(v.name);

-- ---- rooms that change outline / name ----
UPDATE platform.rooms r SET plan_shape = v.shape::jsonb, name = COALESCE(v.name, r.name), updated_at = now()
FROM (VALUES
    -- 1. Call center 2 ends at x 20
    ('c016e002-0000-4000-8000-000000000003', NULL, '[[0,9],[20,9],[20,15],[0,15]]'),
    -- 2. Franchise takes RMC Network 2
    ('c016e005-0000-4000-8000-000000000010', 'Franchise Management', '[[4,9],[16,9],[16,15],[4,15]]'),
    -- 3. น. Digital Construction starts at x 3
    ('c027e203-0000-4000-8000-000000000007', NULL, '[[3,9],[24,9],[24,15],[3,15]]'),
    -- 5. บ.เท็กซ์พลอร์ = the whole warehouse
    ('c031e000-0000-4000-8000-000000120101', NULL, '[[0,0],[40,0],[40,15],[0,15]]'),
    -- 6. one room for Riverside 2 ชั้น 1 and the front strip as common area (ห้องกาแฟ cut out, ห้องน้ำ inside)
    ('c031e000-0000-4000-8000-000000080104', 'SSB ออกแบบและติดตั้ง', '[[0,0],[26,0],[26,8.7],[10,8.7],[10,12.6],[0,12.6]]'),
    ('c031e000-0000-4000-8000-000000080199', NULL, '[[10,8.7],[26,8.7],[26,12.6],[23,12.6],[23,10.1],[19,10.1],[19,12.6],[16,12.6],[16,10.9],[10,10.9]]')
) AS v (id, name, shape)
WHERE r.id = v.id::uuid;

-- ---- equipment and open tickets of the rooms that go → the room that covers them now ----
-- (old room, new room); the old rooms are switched off at the end
UPDATE platform.assets a SET room_id = m.new_id::uuid, updated_at = now()
FROM (VALUES
    ('c016e005-0000-4000-8000-000000000009', 'c016e005-0000-4000-8000-000000000010'),
    ('c031e000-0000-4000-8000-000000120102', 'c031e000-0000-4000-8000-000000120101'),
    ('c031e000-0000-4000-8000-000000080101', 'c031e000-0000-4000-8000-000000080104'),
    ('c031e000-0000-4000-8000-000000080102', 'c031e000-0000-4000-8000-000000080104'),
    ('c031e000-0000-4000-8000-000000080103', 'c031e000-0000-4000-8000-000000080104')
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
    ('c016e005-0000-4000-8000-000000000009', 'c016e005-0000-4000-8000-000000000010'),
    ('c031e000-0000-4000-8000-000000120102', 'c031e000-0000-4000-8000-000000120101'),
    ('c031e000-0000-4000-8000-000000080101', 'c031e000-0000-4000-8000-000000080104'),
    ('c031e000-0000-4000-8000-000000080102', 'c031e000-0000-4000-8000-000000080104'),
    ('c031e000-0000-4000-8000-000000080103', 'c031e000-0000-4000-8000-000000080104')
) AS m (old_id, new_id), platform.rooms old_room
WHERE t.room_id = m.old_id::uuid AND old_room.id = m.old_id::uuid AND t.status <> 'closed';

UPDATE platform.rooms SET is_active = false, updated_at = now()
WHERE id IN ('c016e005-0000-4000-8000-000000000009', 'c031e000-0000-4000-8000-000000120102',
    'c031e000-0000-4000-8000-000000080101', 'c031e000-0000-4000-8000-000000080102', 'c031e000-0000-4000-8000-000000080103');

-- ---- equipment standing where a room was cut off → the new room there ----
UPDATE platform.assets a SET room_id = r.id, updated_at = now()
FROM platform.rooms r, (VALUES
    -- Call center 2 east of x 20 → ห้องประชุม อ.1 ห้อง 201
    ('c016e002-0000-4000-8000-000000000003', 'c016f100-0000-4000-8000-000000000002', 'ห้องประชุม อ.1 ห้อง 201', 20.0, 24.0, 9.0, 15.0),
    -- น. Digital Construction west of x 3 → ห้อง Vice President
    ('c027e203-0000-4000-8000-000000000007', 'c027f200-0000-4000-8000-000000000003', 'ห้อง Vice President', 0.0, 3.0, 9.0, 15.0),
    -- Riverside 2 common area inside ห้องกาแฟ / ห้องน้ำ
    ('c031e000-0000-4000-8000-000000080199', 'c031f200-0000-4000-8000-000000000801', 'ห้องกาแฟ', 19.0, 23.0, 10.1, 12.6),
    ('c031e000-0000-4000-8000-000000080199', 'c031f200-0000-4000-8000-000000000801', 'ห้องน้ำ', 23.0, 26.0, 8.7, 12.6)
) AS v (old_id, floor_id, new_name, x1, x2, z1, z2)
WHERE a.room_id = v.old_id::uuid AND r.floor_id = v.floor_id::uuid AND lower(r.name) = lower(v.new_name)
    AND a.pos_x > v.x1 AND a.pos_x < v.x2 AND a.pos_z > v.z1 AND a.pos_z < v.z2;

-- +goose Down
-- Outlines, names and switched-off rooms come back; equipment and tickets stay where the Up moved them. New rooms and
-- อาคาร 3 ชั้น 2 are deleted when nothing uses them, otherwise switched off.
UPDATE platform.rooms r SET plan_shape = v.shape::jsonb, name = COALESCE(v.name, r.name), is_active = true, updated_at = now()
FROM (VALUES
    ('c016e002-0000-4000-8000-000000000003', NULL, '[[0,9],[24,9],[24,15],[0,15]]'),
    ('c016e005-0000-4000-8000-000000000009', NULL, '[[4,9],[12,9],[12,15],[4,15]]'),
    ('c016e005-0000-4000-8000-000000000010', 'Franchise', '[[12,9],[16,9],[16,15],[12,15]]'),
    ('c027e203-0000-4000-8000-000000000007', NULL, '[[0,9],[24,9],[24,15],[0,15]]'),
    ('c031e000-0000-4000-8000-000000120101', NULL, '[[0,0],[40,0],[40,15],[5,15],[5,10],[0,10]]'),
    ('c031e000-0000-4000-8000-000000120102', NULL, '[[0,10],[5,10],[5,15],[0,15]]'),
    ('c031e000-0000-4000-8000-000000080101', NULL, '[[0,0],[5,0],[5,12.6],[0,12.6]]'),
    ('c031e000-0000-4000-8000-000000080102', NULL, '[[5,0],[10,0],[10,3.45],[5,3.45]]'),
    ('c031e000-0000-4000-8000-000000080103', NULL, '[[5,3.45],[10,3.45],[10,12.6],[5,12.6]]'),
    ('c031e000-0000-4000-8000-000000080104', 'น.SSB ห้องติดตั้ง', '[[10,0],[26,0],[26,8.7],[10,8.7]]'),
    ('c031e000-0000-4000-8000-000000080199', NULL, '[[13,8.7],[26,8.7],[26,12.6],[13,12.6]]')
) AS v (id, name, shape)
WHERE r.id = v.id::uuid;

UPDATE platform.site_blocks SET storeys = 1, updated_at = now()
WHERE building_id = 'c030b1d0-0000-4000-8000-000000000003';

UPDATE platform.rooms SET is_active = false, updated_at = now()
WHERE id IN ('c016e002-0000-4000-8000-000000000006', 'c027e203-0000-4000-8000-000000000009',
    'c031e000-0000-4000-8000-000000080105', 'c031e000-0000-4000-8000-000000080106',
    'c069e000-0000-4000-8000-000000030201', 'c069e000-0000-4000-8000-000000030299');
DELETE FROM platform.rooms r
WHERE r.id IN ('c016e002-0000-4000-8000-000000000006', 'c027e203-0000-4000-8000-000000000009',
    'c031e000-0000-4000-8000-000000080105', 'c031e000-0000-4000-8000-000000080106',
    'c069e000-0000-4000-8000-000000030201', 'c069e000-0000-4000-8000-000000030299')
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.room_id = r.id)
    AND NOT EXISTS (SELECT 1 FROM platform.assets a WHERE a.room_id = r.id);
UPDATE platform.floors SET is_active = false, updated_at = now() WHERE id = 'c069f200-0000-4000-8000-000000000302';
DELETE FROM platform.floor_plans fp WHERE fp.floor_id = 'c069f200-0000-4000-8000-000000000302'
    AND NOT EXISTS (SELECT 1 FROM platform.rooms r WHERE r.floor_id = fp.floor_id);
DELETE FROM platform.floors f WHERE f.id = 'c069f200-0000-4000-8000-000000000302'
    AND NOT EXISTS (SELECT 1 FROM platform.rooms r WHERE r.floor_id = f.id)
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.floor_id = f.id);
