-- +goose Up
-- CR-071 follow-up (owner 2026-12-08): every Riverside building keeps the block it had before CR-071 — อเนกประสงค์,
-- CCTC, Warehouse 2, Warehouse 3 and โรงเรือน go back (Riverside 1–3, Warehouse 1 and โรงตาข่าย never moved).
-- The new โกดังประตู 4 block stays.
UPDATE platform.site_blocks s SET x_m = v.x, z_m = v.z, rot_deg = v.r, updated_at = now()
FROM (VALUES (6, -122.2, 124.6, -24.4), (10, -258.5, 202.1, 118.3), (12, -287.9, 181.1, -61.4),
             (13, -317.1, 235.7, -61.9), (18, -276.1, 230.7, -60.9)) AS v (map_no, x, z, r)
WHERE s.map_no = v.map_no;

-- +goose Down
UPDATE platform.site_blocks s SET x_m = v.x, z_m = v.z, rot_deg = v.r, updated_at = now()
FROM (VALUES (6, -163.7, 173.1, -24.4), (10, -275.1, 206.3, 119.9), (12, -303.6, 163.6, -150.1),
             (13, -328.3, 206.6, -60.1), (18, -353.5, 250.1, 29.9)) AS v (map_no, x, z, r)
WHERE s.map_no = v.map_no;
