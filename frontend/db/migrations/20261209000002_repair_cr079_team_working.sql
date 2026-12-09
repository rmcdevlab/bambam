-- +goose Up
-- repair CR-079 (owner 2026-12-09): a team job (F04) may be opened first and closed later by the lead who opened it
-- (or an Admin) with what the team did + after photos. While open it is `team_working`: not in the technician queue,
-- no "not started" reminder, no SLA mail (those all filter `status = 'in_progress'`). No data changes.
ALTER TABLE repair.tickets DROP CONSTRAINT tickets_status_check;
ALTER TABLE repair.tickets ADD CONSTRAINT tickets_status_check CHECK (status IN ('in_progress', 'team_working', 'resolved', 'closed'));

-- +goose Down
UPDATE repair.tickets SET status = 'closed', closed_reason = 'team_handled', closed_at = updated_at WHERE status = 'team_working';
ALTER TABLE repair.tickets DROP CONSTRAINT tickets_status_check;
ALTER TABLE repair.tickets ADD CONSTRAINT tickets_status_check CHECK (status IN ('in_progress', 'resolved', 'closed'));
