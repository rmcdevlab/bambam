-- repair CR-066: system switches (platform.app_settings). One row per key; `value` is JSON.

-- name: GetAppSetting :one
SELECT s.key, s.value, s.updated_at,
       s.updated_by_id AS updated_by_user_id, u.employee_code AS updated_by_employee_code,
       u.first_name_th AS updated_by_first_name_th, u.last_name_th AS updated_by_last_name_th,
       u.first_name_en AS updated_by_first_name_en, u.last_name_en AS updated_by_last_name_en,
       u.department AS updated_by_department
FROM platform.app_settings s
LEFT JOIN platform.users u ON u.id = s.updated_by_id
WHERE s.key = @key;

-- name: LockAppSetting :one
SELECT key, value, updated_at FROM platform.app_settings WHERE key = @key FOR UPDATE;

-- name: SaveAppSetting :exec
INSERT INTO platform.app_settings (key, value, updated_by_id, updated_at)
VALUES (@key, @value::jsonb, @actor_id, now())
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by_id = EXCLUDED.updated_by_id, updated_at = EXCLUDED.updated_at;
