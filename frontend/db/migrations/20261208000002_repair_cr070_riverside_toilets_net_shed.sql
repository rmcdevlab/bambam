-- +goose Up
-- CR-070 (owner 2026-12-08): site / plan updates from the owner's photos and plan sheets.
--  1. The shared toilets between อาคาร Riverside 1 and 2 (sheet "ห้องน้ำระหว่างอาคาร Riverside 1 และ Riverside 2",
--     measured on site: 2 × 4 × 6.8 m = 54.40 m²) belong to Riverside 1 ชั้น 1 (owner: "อยู่ใน Sub ของอาคาร
--     Riverside 1"). Riverside 2 stands 10 m behind Riverside 1 (1.6 m + 6.8 m toilet + 1.6 m), parallel, left ends
--     in line, its entrance facing Riverside 1 (satellite photo). Riverside 1 ชั้น 1's plan grows from 24 × 8.5 to
--     24 × 18.5 m to hold the gap: the building moves to z 10–18.5 (its rooms and equipment shift +10 m), the gap
--     z 0–10 is the floor's common area (the walkway ทางเดินเชื่อมต่อ Riverside 1–2), ห้องน้ำชาย at x 0–4 and
--     ห้องน้ำหญิง at x 18.5–22.5, z 1.6–8.4 inside it. Riverside 1 ชั้น 2 keeps its own 24 × 8.5 m plan.
--     Site blocks: Riverside 1's centre moves 5 m back so the building itself stays put (its footprint is now
--     24 × 18.5); Riverside 2 moves next to it and turns to Riverside 1's angle.
--  2. New building CPAC Warehouse โรงตาข่าย (map no. 19) against the left end of CPAC Warehouse 1, same angle, back
--     walls in line (sheet "ภาพประกอบอาคารพื้นที่ติดกัน"): an open shed 55 × 19 m (grid 1–10 at 5 m + a 10 m bay;
--     rows 9.5 + 9.5) and the office container 8.4 × 3 m behind its left end. Plan 55 × 22 m, shed at z 3–22.
--     Zones as hatched: RMC Metro 475 m² (x 0–25), SCG Living 80 m² (x 25–45, z 3–7), RMC Metro 300 m²
--     (x 25–45, z 7–22), SCG Living 190 m² (ห้องช่าง 10 × 19, x 45–55); container Office RMC Metro 25.2 m².
--     Names on one floor are unique, so the two zones of a tenant are numbered 1 / 2 (rename in settings).
--  3. อาคาร CCTC ชั้น 1: the toilet (grid 2–3 / A–B) is already room ห้องน้ำ — the floor plan now draws it (code only).
-- No temp tables: sqlc reads this file.

-- ---- 1. Riverside 1 ชั้น 1: shift the building +10 m in z (before the toilets are added) ----
UPDATE platform.floor_plans SET depth_m = 18.5, updated_at = now()
WHERE floor_id = 'c031f200-0000-4000-8000-000000000701' AND depth_m = 8.5;
UPDATE platform.rooms r SET plan_shape = (
        SELECT jsonb_agg(jsonb_build_array(p -> 0, (p ->> 1)::numeric + 10) ORDER BY i)
        FROM jsonb_array_elements(r.plan_shape) WITH ORDINALITY AS e (p, i)),
    updated_at = now()
WHERE r.floor_id = 'c031f200-0000-4000-8000-000000000701' AND jsonb_typeof(r.plan_shape) = 'array'
    AND r.id NOT IN ('c070e000-0000-4000-8000-000000070102', 'c070e000-0000-4000-8000-000000070103');
UPDATE platform.assets a SET pos_z = a.pos_z + 10, updated_at = now()
FROM platform.rooms r
WHERE a.room_id = r.id AND r.floor_id = 'c031f200-0000-4000-8000-000000000701' AND a.pos_z IS NOT NULL;
-- the walkway strip is the common area (it had no outline)
UPDATE platform.rooms SET plan_shape = '[[0,0],[24,0],[24,10],[0,10]]', updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000070199' AND plan_shape IS NULL;

INSERT INTO platform.rooms (id, floor_id, name, area_type, sort_order, plan_shape) VALUES
    ('c070e000-0000-4000-8000-000000070102', 'c031f200-0000-4000-8000-000000000701', 'ห้องน้ำชาย', 'restroom', 2, '[[0,1.6],[4,1.6],[4,8.4],[0,8.4]]'),
    ('c070e000-0000-4000-8000-000000070103', 'c031f200-0000-4000-8000-000000000701', 'ห้องน้ำหญิง', 'restroom', 3, '[[18.5,1.6],[22.5,1.6],[22.5,8.4],[18.5,8.4]]')
ON CONFLICT DO NOTHING;
-- also when a room of that name was already added in settings
UPDATE platform.rooms r SET area_type = 'restroom', plan_shape = v.shape::jsonb, is_active = true, updated_at = now()
FROM (VALUES
    ('ห้องน้ำชาย', '[[0,1.6],[4,1.6],[4,8.4],[0,8.4]]'),
    ('ห้องน้ำหญิง', '[[18.5,1.6],[22.5,1.6],[22.5,8.4],[18.5,8.4]]')
) AS v (name, shape)
WHERE r.floor_id = 'c031f200-0000-4000-8000-000000000701' AND lower(r.name) = lower(v.name);

UPDATE platform.site_blocks s SET x_m = v.x, z_m = v.z, rot_deg = v.r, depth_m = v.d, updated_at = now()
FROM (VALUES (7, -190.97, 142.45, -24.4, 18.5), (8, -196.48, 127.87, -24.4, 12.6)) AS v (map_no, x, z, r, d)
WHERE s.map_no = v.map_no;

-- ---- 2. CPAC Warehouse โรงตาข่าย ----
INSERT INTO platform.buildings (id, name, sort_order, building_type_id, model_key) VALUES
    ('c070b1d0-0000-4000-8000-000000000019', 'CPAC Warehouse โรงตาข่าย', 13, 'c025b700-0000-4000-8000-000000000002', 'b19')
ON CONFLICT (id) DO UPDATE SET model_key = EXCLUDED.model_key, is_active = true;
INSERT INTO platform.floors (id, building_id, name, level) VALUES
    ('c070f200-0000-4000-8000-000000001901', 'c070b1d0-0000-4000-8000-000000000019', '1', 1)
ON CONFLICT DO NOTHING;
UPDATE platform.floors SET is_active = true, updated_at = now()
WHERE id = 'c070f200-0000-4000-8000-000000001901' AND NOT is_active;
INSERT INTO platform.floor_plans (floor_id, width_m, depth_m) VALUES
    ('c070f200-0000-4000-8000-000000001901', 55, 22)
ON CONFLICT (floor_id) DO NOTHING;
INSERT INTO platform.rooms (id, floor_id, name, area_type, sort_order, plan_shape) VALUES
    ('c070e000-0000-4000-8000-000000190101', 'c070f200-0000-4000-8000-000000001901', 'RMC Metro 1', 'other', 1, '[[0,3],[25,3],[25,22],[0,22]]'),
    ('c070e000-0000-4000-8000-000000190102', 'c070f200-0000-4000-8000-000000001901', 'RMC Metro 2', 'other', 2, '[[25,7],[45,7],[45,22],[25,22]]'),
    ('c070e000-0000-4000-8000-000000190103', 'c070f200-0000-4000-8000-000000001901', 'SCG Living 1', 'other', 3, '[[25,3],[45,3],[45,7],[25,7]]'),
    ('c070e000-0000-4000-8000-000000190104', 'c070f200-0000-4000-8000-000000001901', 'SCG Living 2', 'other', 4, '[[45,3],[55,3],[55,22],[45,22]]'),
    ('c070e000-0000-4000-8000-000000190105', 'c070f200-0000-4000-8000-000000001901', 'Office RMC Metro', 'office', 5, '[[0,0],[8.4,0],[8.4,3],[0,3]]'),
    ('c070e000-0000-4000-8000-000000190199', 'c070f200-0000-4000-8000-000000001901', 'พื้นที่ส่วนกลางชั้น 1', 'common_area', 1000, NULL)
ON CONFLICT (id) DO UPDATE SET is_active = true, updated_at = now();
INSERT INTO platform.site_blocks (id, map_no, name, building_id, x_m, z_m, rot_deg, width_m, depth_m, storeys, side) VALUES
    ('c0705b00-0000-4000-8000-000000000019', 19, 'CPAC Warehouse โรงตาข่าย', 'c070b1d0-0000-4000-8000-000000000019', -254.13, 120.52, -28.3, 55, 22, 1, 2)
ON CONFLICT DO NOTHING;

-- +goose Down
-- Riverside 1 ชั้น 1 shifts back; equipment in the toilets goes to น.SSB ชั้น 1 (unplaced), equipment in the walkway
-- loses its spot. The toilets and โรงตาข่าย are deleted when nothing uses them, otherwise switched off.
UPDATE platform.assets a SET room_id = 'c031e000-0000-4000-8000-000000070101', pos_x = NULL, pos_z = NULL, updated_at = now()
WHERE a.room_id IN ('c070e000-0000-4000-8000-000000070102', 'c070e000-0000-4000-8000-000000070103');
UPDATE platform.assets a SET
    pos_x = CASE WHEN a.pos_z >= 10 THEN a.pos_x END,
    pos_z = CASE WHEN a.pos_z >= 10 THEN a.pos_z - 10 END,
    updated_at = now()
FROM platform.rooms r
WHERE a.room_id = r.id AND r.floor_id = 'c031f200-0000-4000-8000-000000000701' AND a.pos_z IS NOT NULL;
UPDATE platform.rooms SET is_active = false, updated_at = now()
WHERE id IN ('c070e000-0000-4000-8000-000000070102', 'c070e000-0000-4000-8000-000000070103');
DELETE FROM platform.rooms r
WHERE r.id IN ('c070e000-0000-4000-8000-000000070102', 'c070e000-0000-4000-8000-000000070103')
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.room_id = r.id)
    AND NOT EXISTS (SELECT 1 FROM platform.assets a WHERE a.room_id = r.id);
UPDATE platform.rooms SET plan_shape = NULL, updated_at = now()
WHERE id = 'c031e000-0000-4000-8000-000000070199' AND plan_shape = '[[0,0],[24,0],[24,10],[0,10]]'::jsonb;
UPDATE platform.rooms r SET plan_shape = (
        SELECT jsonb_agg(jsonb_build_array(p -> 0, greatest((p ->> 1)::numeric - 10, 0)) ORDER BY i)
        FROM jsonb_array_elements(r.plan_shape) WITH ORDINALITY AS e (p, i)),
    updated_at = now()
WHERE r.floor_id = 'c031f200-0000-4000-8000-000000000701' AND jsonb_typeof(r.plan_shape) = 'array'
    AND r.id NOT IN ('c070e000-0000-4000-8000-000000070102', 'c070e000-0000-4000-8000-000000070103');
UPDATE platform.floor_plans SET depth_m = 8.5, updated_at = now()
WHERE floor_id = 'c031f200-0000-4000-8000-000000000701' AND depth_m = 18.5;
UPDATE platform.site_blocks s SET x_m = v.x, z_m = v.z, rot_deg = v.r, depth_m = v.d, updated_at = now()
FROM (VALUES (7, -188.9, 147.0, -24.4, 8.5), (8, -162.0, 111.9, -27.9, 12.6)) AS v (map_no, x, z, r, d)
WHERE s.map_no = v.map_no;

DELETE FROM platform.site_blocks WHERE id = 'c0705b00-0000-4000-8000-000000000019';
UPDATE platform.buildings SET is_active = false, model_key = NULL, updated_at = now()
WHERE id = 'c070b1d0-0000-4000-8000-000000000019';
DELETE FROM platform.rooms r USING platform.floors f
WHERE r.floor_id = f.id AND f.building_id = 'c070b1d0-0000-4000-8000-000000000019'
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.building_id = f.building_id)
    AND NOT EXISTS (SELECT 1 FROM platform.assets a JOIN platform.rooms ar ON ar.id = a.room_id WHERE ar.floor_id = f.id);
DELETE FROM platform.floor_plans fp
WHERE fp.floor_id = 'c070f200-0000-4000-8000-000000001901'
    AND NOT EXISTS (SELECT 1 FROM platform.rooms r WHERE r.floor_id = fp.floor_id);
DELETE FROM platform.floors f
WHERE f.id = 'c070f200-0000-4000-8000-000000001901'
    AND NOT EXISTS (SELECT 1 FROM platform.rooms r WHERE r.floor_id = f.id)
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.floor_id = f.id);
DELETE FROM platform.buildings b
WHERE b.id = 'c070b1d0-0000-4000-8000-000000000019'
    AND NOT EXISTS (SELECT 1 FROM platform.floors f WHERE f.building_id = b.id)
    AND NOT EXISTS (SELECT 1 FROM repair.tickets t WHERE t.building_id = b.id);
