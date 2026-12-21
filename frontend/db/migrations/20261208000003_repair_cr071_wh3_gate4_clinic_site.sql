-- +goose Up
-- CR-071 (owner 2026-12-08):
-- 1. CPAC Warehouse 3 ชั้น 1: บจก.เมคเซนต์ เอ็กซ์เพรส takes the 10 × 10 m corner of น.WPS 2 under the restroom
--    (700 → 800 m², น.WPS 2 400 → 300 m²); Marketing and Branding is a storage area, not an office (no desks);
--    SCG Express gave its space back → renamed น.WPS. Equipment placed in the moved corner follows it.
-- 2. New building โกดังประตู 4 (Riverside side, map 20): 7 bays × 6 m × 8 m = 336 m² — Marketing and Branding 48,
--    อรพรรณ 48, WPS 240.
-- 3. New building อาคารสถานพยาบาล (office side, map 21, beside the west end of อาคาร 3): 6.7 × 12 m = 80.4 m², one room น.HR.
-- 4. Riverside site blocks placed on the owner's satellite photos: อเนกประสงค์, CCTC, Warehouse 2 (across the
--    north end of Warehouse 3), Warehouse 3, โรงเรือน (at the south-west end of Warehouse 3).

-- ---- 1. CPAC Warehouse 3 ----
UPDATE platform.assets SET room_id = 'c031e000-0000-4000-8000-000000130110', updated_at = now()
WHERE room_id = 'c031e000-0000-4000-8000-000000130105' AND pos_x > 50 AND pos_z < 20;
UPDATE platform.rooms SET plan_shape = '[[40,10],[50,10],[50,20],[60,20],[60,30],[40,30]]', updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000130105' AND plan_shape = '[[40,10],[60,10],[60,30],[40,30]]'::jsonb;
UPDATE platform.rooms SET plan_shape = '[[50,10],[80,10],[80,40],[50,40],[50,30],[60,30],[60,20],[50,20]]', updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000130110' AND plan_shape = '[[60,10],[80,10],[80,40],[50,40],[50,30],[60,30]]'::jsonb;
UPDATE platform.rooms SET area_type = 'other', updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000130107' AND area_type = 'office';
UPDATE platform.rooms SET name = 'น.WPS', updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000130109' AND name = 'SCG Express';

-- ---- 2. โกดังประตู 4 ----
INSERT INTO platform.buildings (id, name, sort_order, building_type_id, model_key) VALUES
    ('c071b1d0-0000-4000-8000-000000000020', 'โกดังประตู 4', 17, 'c025b700-0000-4000-8000-000000000002', 'b20')
ON CONFLICT (id) DO UPDATE SET model_key = EXCLUDED.model_key, is_active = true;
INSERT INTO platform.floors (id, building_id, name, level) VALUES
    ('c071f200-0000-4000-8000-000000002001', 'c071b1d0-0000-4000-8000-000000000020', '1', 1)
ON CONFLICT DO NOTHING;
UPDATE platform.floors SET is_active = true, updated_at = now()
WHERE id = 'c071f200-0000-4000-8000-000000002001' AND NOT is_active;
INSERT INTO platform.floor_plans (floor_id, width_m, depth_m) VALUES
    ('c071f200-0000-4000-8000-000000002001', 42, 8)
ON CONFLICT (floor_id) DO NOTHING;
INSERT INTO platform.rooms (id, floor_id, name, area_type, sort_order, plan_shape) VALUES
    ('c071e000-0000-4000-8000-000000200101', 'c071f200-0000-4000-8000-000000002001', 'Marketing and Branding', 'other', 1, '[[0,0],[6,0],[6,8],[0,8]]'),
    ('c071e000-0000-4000-8000-000000200102', 'c071f200-0000-4000-8000-000000002001', 'อรพรรณ', 'other', 2, '[[6,0],[12,0],[12,8],[6,8]]'),
    ('c071e000-0000-4000-8000-000000200103', 'c071f200-0000-4000-8000-000000002001', 'WPS', 'other', 3, '[[12,0],[42,0],[42,8],[12,8]]'),
    ('c071e000-0000-4000-8000-000000200199', 'c071f200-0000-4000-8000-000000002001', 'พื้นที่ส่วนกลางชั้น 1', 'common_area', 1000, NULL)
ON CONFLICT (id) DO UPDATE SET is_active = true, updated_at = now();
INSERT INTO platform.site_blocks (id, map_no, name, building_id, x_m, z_m, rot_deg, width_m, depth_m, storeys, side) VALUES
    ('c0715b00-0000-4000-8000-000000000020', 20, 'โกดังประตู 4', 'c071b1d0-0000-4000-8000-000000000020', -124.9, 292.9, 140.9, 42, 8, 1, 2)
ON CONFLICT DO NOTHING;

-- ---- 3. อาคารสถานพยาบาล ----
INSERT INTO platform.buildings (id, name, sort_order, building_type_id, model_key) VALUES
    ('c071b1d0-0000-4000-8000-000000000021', 'อาคารสถานพยาบาล', 5, 'c025b700-0000-4000-8000-000000000001', 'b21')
ON CONFLICT (id) DO UPDATE SET model_key = EXCLUDED.model_key, is_active = true;
INSERT INTO platform.floors (id, building_id, name, level) VALUES
    ('c071f200-0000-4000-8000-000000002101', 'c071b1d0-0000-4000-8000-000000000021', '1', 1)
ON CONFLICT DO NOTHING;
UPDATE platform.floors SET is_active = true, updated_at = now()
WHERE id = 'c071f200-0000-4000-8000-000000002101' AND NOT is_active;
INSERT INTO platform.floor_plans (floor_id, width_m, depth_m) VALUES
    ('c071f200-0000-4000-8000-000000002101', 6.7, 12)
ON CONFLICT (floor_id) DO NOTHING;
INSERT INTO platform.rooms (id, floor_id, name, area_type, sort_order, plan_shape) VALUES
    ('c071e000-0000-4000-8000-000000210101', 'c071f200-0000-4000-8000-000000002101', 'น.HR', 'other', 1, '[[0,0],[6.7,0],[6.7,12],[0,12]]'),
    ('c071e000-0000-4000-8000-000000210199', 'c071f200-0000-4000-8000-000000002101', 'พื้นที่ส่วนกลางชั้น 1', 'common_area', 1000, NULL)
ON CONFLICT (id) DO UPDATE SET is_active = true, updated_at = now();
INSERT INTO platform.site_blocks (id, map_no, name, building_id, x_m, z_m, rot_deg, width_m, depth_m, storeys, side) VALUES
    ('c0715b00-0000-4000-8000-000000000021', 21, 'อาคารสถานพยาบาล', 'c071b1d0-0000-4000-8000-000000000021', 34.64, 52.02, 7.6, 6.7, 12, 1, 1)
ON CONFLICT DO NOTHING;

-- ---- 4. Riverside site blocks on the satellite photos ----
UPDATE platform.site_blocks s SET x_m = v.x, z_m = v.z, rot_deg = v.r, updated_at = now()
FROM (VALUES (6, -163.7, 173.1, -24.4), (10, -275.1, 206.3, 119.9), (12, -303.6, 163.6, -150.1),
             (13, -328.3, 206.6, -60.1), (18, -353.5, 250.1, 29.9)) AS v (map_no, x, z, r)
WHERE s.map_no = v.map_no;

-- +goose Down
UPDATE platform.site_blocks s SET x_m = v.x, z_m = v.z, rot_deg = v.r, updated_at = now()
FROM (VALUES (6, -122.2, 124.6, -24.4), (10, -258.5, 202.1, 118.3), (12, -287.9, 181.1, -61.4),
             (13, -317.1, 235.7, -61.9), (18, -276.1, 230.7, -60.9)) AS v (map_no, x, z, r)
WHERE s.map_no = v.map_no;

-- the new buildings: deleted when nothing uses them, otherwise switched off
DELETE FROM platform.site_blocks WHERE id IN ('c0715b00-0000-4000-8000-000000000020', 'c0715b00-0000-4000-8000-000000000021');
UPDATE platform.buildings SET is_active = false, model_key = NULL, updated_at = now()
WHERE id IN ('c071b1d0-0000-4000-8000-000000000020', 'c071b1d0-0000-4000-8000-000000000021');
DELETE FROM platform.rooms r USING platform.floors f
WHERE r.floor_id = f.id AND f.building_id IN ('c071b1d0-0000-4000-8000-000000000020', 'c071b1d0-0000-4000-8000-000000000021')
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.building_id = f.building_id)
    AND NOT EXISTS (SELECT 1 FROM platform.assets a JOIN platform.rooms ar ON ar.id = a.room_id WHERE ar.floor_id = f.id);
DELETE FROM platform.floor_plans fp
WHERE fp.floor_id IN ('c071f200-0000-4000-8000-000000002001', 'c071f200-0000-4000-8000-000000002101')
    AND NOT EXISTS (SELECT 1 FROM platform.rooms r WHERE r.floor_id = fp.floor_id);
DELETE FROM platform.floors f
WHERE f.id IN ('c071f200-0000-4000-8000-000000002001', 'c071f200-0000-4000-8000-000000002101')
    AND NOT EXISTS (SELECT 1 FROM platform.rooms r WHERE r.floor_id = f.id)
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.floor_id = f.id);
DELETE FROM platform.buildings b
WHERE b.id IN ('c071b1d0-0000-4000-8000-000000000020', 'c071b1d0-0000-4000-8000-000000000021')
    AND NOT EXISTS (SELECT 1 FROM platform.floors f WHERE f.building_id = b.id)
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.building_id = b.id);

-- CPAC Warehouse 3 back as before
UPDATE platform.rooms SET name = 'SCG Express', updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000130109' AND name = 'น.WPS';
UPDATE platform.rooms SET area_type = 'office', updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000130107' AND area_type = 'other';
UPDATE platform.rooms SET plan_shape = '[[60,10],[80,10],[80,40],[50,40],[50,30],[60,30]]', updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000130110' AND plan_shape = '[[50,10],[80,10],[80,40],[50,40],[50,30],[60,30],[60,20],[50,20]]'::jsonb;
UPDATE platform.rooms SET plan_shape = '[[40,10],[60,10],[60,30],[40,30]]', updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000130105' AND plan_shape = '[[40,10],[50,10],[50,20],[60,20],[60,30],[40,30]]'::jsonb;
UPDATE platform.assets SET room_id = 'c031e000-0000-4000-8000-000000130105', updated_at = now()
WHERE room_id = 'c031e000-0000-4000-8000-000000130110' AND pos_x > 50 AND pos_x < 60 AND pos_z > 10 AND pos_z < 20;
