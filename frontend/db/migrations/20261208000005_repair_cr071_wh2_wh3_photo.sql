-- +goose Up
-- CR-071 follow-up 2 (owner 2026-12-08, annotated satellite photo): CPAC Warehouse 3 and Warehouse 2 on the photo —
-- Warehouse 2 a 15 m strip across the north end of Warehouse 3 (turned 90°, doors to the north-east road). The other
-- Riverside blocks keep their earlier places.
UPDATE platform.site_blocks s SET x_m = v.x, z_m = v.z, rot_deg = v.r, updated_at = now()
FROM (VALUES (12, -303.6, 163.6, -150.1), (13, -328.3, 206.6, -60.1)) AS v (map_no, x, z, r)
WHERE s.map_no = v.map_no;

-- +goose Down
UPDATE platform.site_blocks s SET x_m = v.x, z_m = v.z, rot_deg = v.r, updated_at = now()
FROM (VALUES (12, -287.9, 181.1, -61.4), (13, -317.1, 235.7, -61.9)) AS v (map_no, x, z, r)
WHERE s.map_no = v.map_no;
