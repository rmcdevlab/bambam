-- +goose Up
-- repair CR-068 (owner 2026-12-07):
--  * Who counts as an "Admin" for โยกงาน, Admin ผู้ดูแลหมวด and the Admin part of ticket e-mail is now everyone whose
--    role has `repair.ticket.transfer` (super_admin holds every key in code, BR-F25-1) — not only role `admin`. The
--    owner changes it on S24 (roles & permissions). A user without a user_roles row is `employee` (D-003).
--  * Demo users (role switcher) are left out of these lists and the technician picker unless the running app has the
--    role switcher on: platform.app_settings `platform.demo_users_visible`, written at every start (initialize.ts).
--    No row = hidden, so production never lists them.
INSERT INTO platform.app_settings (key, value) VALUES ('platform.demo_users_visible', 'false') ON CONFLICT DO NOTHING;

CREATE FUNCTION platform.demo_users_visible() RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT coalesce((SELECT s.value = 'true'::jsonb FROM platform.app_settings s WHERE s.key = 'platform.demo_users_visible'), false)
$$;

CREATE OR REPLACE VIEW repair.admins AS
SELECT u.id
FROM platform.users u
LEFT JOIN platform.user_roles ur ON ur.employee_code = u.employee_code
JOIN platform.roles r ON r.id = ur.role_id OR (ur.role_id IS NULL AND r.key = 'employee')
WHERE (r.key = 'super_admin'
       OR EXISTS (SELECT 1 FROM platform.role_permissions rp WHERE rp.role_id = r.id AND rp.permission = 'repair.ticket.transfer'))
  AND (NOT u.is_demo OR platform.demo_users_visible());

-- +goose Down
CREATE OR REPLACE VIEW repair.admins AS
SELECT DISTINCT u.id
FROM platform.users u
JOIN platform.user_roles ur ON ur.employee_code = u.employee_code
JOIN platform.roles r ON r.id = ur.role_id
WHERE r.key = 'admin';
DROP FUNCTION platform.demo_users_visible();
DELETE FROM platform.app_settings WHERE key = 'platform.demo_users_visible';
