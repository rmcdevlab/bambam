-- repair CR-095: the holiday calendar (platform.holidays). A working day = Monday–Friday not listed here.

-- name: ListHolidayDays :many
-- Every holiday day (the calendar is small); the SLA rules load it once per run / request.
SELECT to_char(day, 'YYYY-MM-DD') AS day FROM platform.holidays ORDER BY day;

-- name: ListHolidaysBetween :many
SELECT to_char(day, 'YYYY-MM-DD') AS day, name FROM platform.holidays
WHERE day BETWEEN @from_day::date AND @to_day::date
ORDER BY day;

-- name: AdminListHolidays :many
-- Settings ปฏิทินวันหยุด: one calendar year, with who last changed each row.
SELECT h.id, to_char(h.day, 'YYYY-MM-DD') AS day, h.name, h.source, h.created_at, h.updated_at,
       h.updated_by_id AS updated_by_user_id, u.employee_code AS updated_by_employee_code,
       u.first_name_th AS updated_by_first_name_th, u.last_name_th AS updated_by_last_name_th,
       u.first_name_en AS updated_by_first_name_en, u.last_name_en AS updated_by_last_name_en,
       u.department AS updated_by_department
FROM platform.holidays h
LEFT JOIN platform.users u ON u.id = h.updated_by_id
WHERE h.day >= make_date(@year::int, 1, 1) AND h.day < make_date(@year::int + 1, 1, 1)
ORDER BY h.day;

-- name: HolidayYears :many
SELECT DISTINCT extract(year FROM day)::int AS year FROM platform.holidays ORDER BY year;

-- name: LockHoliday :one
SELECT id, to_char(day, 'YYYY-MM-DD') AS day, name, source, updated_at FROM platform.holidays WHERE id = @id FOR UPDATE;

-- name: HolidayOnDay :one
SELECT id FROM platform.holidays WHERE day = @day::date;

-- name: InsertHoliday :one
INSERT INTO platform.holidays (day, name, source, created_by_id, updated_by_id)
VALUES (@day::date, @name, 'manual', @actor_id, @actor_id)
RETURNING id;

-- name: UpdateHoliday :exec
UPDATE platform.holidays SET day = @day::date, name = @name, edited_by_admin = true, updated_by_id = @actor_id, updated_at = now() WHERE id = @id;

-- name: DeleteHoliday :exec
DELETE FROM platform.holidays WHERE id = @id;

-- name: DismissHoliday :exec
-- An Admin removed this day (or moved its holiday elsewhere): the ธปท. import never adds it back.
INSERT INTO platform.holiday_dismissals (day, created_by_id) VALUES (@day::date, @actor_id) ON CONFLICT (day) DO NOTHING;

-- ---- ธปท. import (holiday-sync.ts) ----

-- name: SyncHolidaysOfYear :many
SELECT id, to_char(day, 'YYYY-MM-DD') AS day, name, source, edited_by_admin FROM platform.holidays
WHERE day >= make_date(@year::int, 1, 1) AND day < make_date(@year::int + 1, 1, 1)
ORDER BY day
FOR UPDATE;

-- name: HolidayDismissalsOfYear :many
SELECT to_char(day, 'YYYY-MM-DD') AS day FROM platform.holiday_dismissals
WHERE day >= make_date(@year::int, 1, 1) AND day < make_date(@year::int + 1, 1, 1);

-- name: InsertBotHoliday :many
INSERT INTO platform.holidays (day, name, source) VALUES (@day::date, @name, 'bot')
ON CONFLICT (day) DO NOTHING
RETURNING id;

-- name: RenameBotHoliday :exec
UPDATE platform.holidays SET name = @name, updated_at = now() WHERE id = @id AND source = 'bot' AND NOT edited_by_admin;

-- name: DeleteBotHoliday :exec
DELETE FROM platform.holidays WHERE id = @id AND source = 'bot' AND NOT edited_by_admin;
