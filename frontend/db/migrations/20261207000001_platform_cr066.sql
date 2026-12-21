-- +goose Up
-- repair CR-066 (owner 2026-12-07):
--  * item 8: platform.app_settings — small key/value store for system switches. `repair.send_back_enabled` (default
--    true = as before): when false, a reporter can only rate a repaired job, not send it back. Changed on the settings
--    page ตั้งค่างานซ่อม with the new permission settings.repair_options.manage (admin + super_admin).
--  * item 5: no technician role. Every technician becomes an Admin; Admin gains the technician-only rights
--    (repair.ticket.work, repair.contractor.manage). Who was a technician, and the role's permissions, are kept in
--    backup tables so Down can restore them.
CREATE TABLE platform.app_settings (
    key           text PRIMARY KEY,
    value         jsonb NOT NULL,
    updated_by_id uuid REFERENCES platform.users (id) ON DELETE SET NULL,
    updated_at    timestamptz NOT NULL DEFAULT now()
);
INSERT INTO platform.app_settings (key, value) VALUES ('repair.send_back_enabled', 'true');

INSERT INTO platform.role_permissions (role_id, permission)
SELECT r.id, 'settings.repair_options.manage' FROM platform.roles r WHERE r.key IN ('admin', 'super_admin')
ON CONFLICT DO NOTHING;

CREATE TABLE platform.cr066_former_technicians (
    employee_code text PRIMARY KEY,
    moved_at      timestamptz NOT NULL DEFAULT now()
);
INSERT INTO platform.cr066_former_technicians (employee_code)
SELECT ur.employee_code FROM platform.user_roles ur JOIN platform.roles r ON r.id = ur.role_id WHERE r.key = 'technician';

CREATE TABLE platform.cr066_technician_permissions (permission text PRIMARY KEY);
INSERT INTO platform.cr066_technician_permissions (permission)
SELECT rp.permission FROM platform.role_permissions rp JOIN platform.roles r ON r.id = rp.role_id WHERE r.key = 'technician';

UPDATE platform.user_roles ur SET role_id = a.id, updated_at = now()
FROM platform.roles a, platform.roles t
WHERE a.key = 'admin' AND t.key = 'technician' AND ur.role_id = t.id;

INSERT INTO platform.role_permissions (role_id, permission)
SELECT r.id, p.permission FROM platform.roles r
CROSS JOIN (VALUES ('repair.ticket.work'), ('repair.contractor.manage')) AS p (permission)
WHERE r.key = 'admin'
ON CONFLICT DO NOTHING;

DELETE FROM platform.roles WHERE key = 'technician'; -- its role_permissions rows cascade

-- an S24 page open since before this migration gets VERSION_CONFLICT instead of saving over it
UPDATE platform.permission_matrix SET version = version + 1, updated_at = now();

-- +goose Down
INSERT INTO platform.roles (id, key, name, description, is_system, is_locked, sort_order)
VALUES ('3c83d3f8-f274-599c-ae39-111c9e23defa', 'technician', 'ช่างเทคนิค', 'รับเรื่อง ดำเนินการ และบันทึกผลซ่อม', false, false, 4)
ON CONFLICT DO NOTHING;
INSERT INTO platform.role_permissions (role_id, permission)
SELECT t.id, p.permission FROM platform.roles t, platform.cr066_technician_permissions p WHERE t.key = 'technician'
ON CONFLICT DO NOTHING;
UPDATE platform.user_roles ur SET role_id = t.id, updated_at = now()
FROM platform.roles t, platform.roles a
WHERE t.key = 'technician' AND a.key = 'admin' AND ur.role_id = a.id
  AND ur.employee_code IN (SELECT employee_code FROM platform.cr066_former_technicians);
DELETE FROM platform.role_permissions rp USING platform.roles r
WHERE rp.role_id = r.id AND r.key = 'admin' AND rp.permission IN ('repair.ticket.work', 'repair.contractor.manage');
DROP TABLE platform.cr066_technician_permissions;
DROP TABLE platform.cr066_former_technicians;

DELETE FROM platform.role_permissions WHERE permission = 'settings.repair_options.manage';
DROP TABLE platform.app_settings;

UPDATE platform.permission_matrix SET version = version + 1, updated_at = now();
