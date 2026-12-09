-- +goose Up
-- repair CR-076 (owner 2026-12-09): SLA = the expected date (`expected_done_on`) the technician sets on each job, not a
-- per-category setting. The CR-074 settings page goes, so its per-ticket snapshot and its stored settings go too.
-- `repair.sla_digest` (the day the 09:00 reminder last went) stays: the reminder now uses the expected date.
DROP INDEX IF EXISTS repair.tickets_sla_due_idx;
ALTER TABLE repair.tickets
    DROP COLUMN IF EXISTS sla_due_on,
    DROP COLUMN IF EXISTS sla_response_due_at,
    DROP COLUMN IF EXISTS sla_resolve_days,
    DROP COLUMN IF EXISTS sla_response_hours,
    DROP COLUMN IF EXISTS sla_started_at;
DELETE FROM platform.app_settings WHERE key = 'repair.sla';
CREATE INDEX IF NOT EXISTS tickets_expected_open_idx ON repair.tickets (expected_done_on) WHERE status = 'in_progress' AND expected_done_on IS NOT NULL;

-- +goose Down
DROP INDEX IF EXISTS repair.tickets_expected_open_idx;
ALTER TABLE repair.tickets
    ADD COLUMN sla_started_at      timestamptz,
    ADD COLUMN sla_response_hours  integer CHECK (sla_response_hours > 0),
    ADD COLUMN sla_resolve_days    integer CHECK (sla_resolve_days > 0),
    ADD COLUMN sla_response_due_at timestamptz,
    ADD COLUMN sla_due_on          date;
CREATE INDEX tickets_sla_due_idx ON repair.tickets (sla_due_on) WHERE status = 'in_progress' AND sla_due_on IS NOT NULL;
