-- +goose Up
-- repair CR-074 (owner 2026-12-08): SLA per category × priority (settings ตั้งค่า SLA, stored in platform.app_settings
-- `repair.sla`) and the daily 09:00 SLA reminder e-mail.
--  * Each ticket keeps the SLA it got when it entered the queue (the report, or a hand-over F05), so a later settings
--    change never moves an existing ticket's due date. No settings cell for the ticket's category × priority → NULL
--    (the ticket is not tracked).
--  * sla_due_on = the Bangkok date of sla_started_at + (sla_resolve_days − 1): the start day counts as day 1, every
--    calendar day counts (owner: ทุกวัน). sla_response_due_at = sla_started_at + sla_response_hours.
--  * The clock stops at ซ่อมเสร็จ (resolved_at); a send back makes the job open (and possibly overdue) again.
--  * Tickets that exist when this runs get no SLA (nothing is configured yet), so the release sends no reminders.
ALTER TABLE repair.tickets
    ADD COLUMN sla_started_at      timestamptz,
    ADD COLUMN sla_response_hours  integer CHECK (sla_response_hours > 0),
    ADD COLUMN sla_resolve_days    integer CHECK (sla_resolve_days > 0),
    ADD COLUMN sla_response_due_at timestamptz,
    ADD COLUMN sla_due_on          date;

CREATE INDEX tickets_sla_due_idx ON repair.tickets (sla_due_on) WHERE status = 'in_progress' AND sla_due_on IS NOT NULL;

-- +goose Down
DROP INDEX IF EXISTS repair.tickets_sla_due_idx;
ALTER TABLE repair.tickets
    DROP COLUMN sla_due_on,
    DROP COLUMN sla_response_due_at,
    DROP COLUMN sla_resolve_days,
    DROP COLUMN sla_response_hours,
    DROP COLUMN sla_started_at;
DELETE FROM platform.app_settings WHERE key IN ('repair.sla', 'repair.sla_digest');
