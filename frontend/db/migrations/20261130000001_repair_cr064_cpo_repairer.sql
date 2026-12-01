-- +goose Up
-- CR-064 (owner 2026-11-30): a third kind of repairer, `cpo` = จัดหาผ่าน CPO (no repairer named yet, no contractor,
-- no assignee). A CPO job cannot record its result until the technician names the real repairer. The repairer can be
-- changed any time while the job is open (#38); every change is a timeline event `repairer_changed`
-- (data.fromRepairer / data.toRepairer = { workBy, contractor?: {id, name}, assignee?: {id, name} }, note = reason).
ALTER TABLE repair.tickets DROP CONSTRAINT tickets_work_by_check;
ALTER TABLE repair.tickets ADD CONSTRAINT tickets_work_by_check CHECK (work_by IN ('in_house', 'contractor', 'cpo'));

ALTER TABLE repair.ticket_events DROP CONSTRAINT ticket_events_type_check;
ALTER TABLE repair.ticket_events ADD CONSTRAINT ticket_events_type_check CHECK (type IN (
    'created', 'subscribed', 'assessed', 'assessment_changed', 'resolved', 'sent_back', 'confirmed',
    'auto_closed', 'team_handled', 'handed_over', 'admin_closed', 'priority_changed', 'progress_updated',
    'repairer_changed'));

-- +goose Down
DELETE FROM repair.ticket_events WHERE type = 'repairer_changed';
ALTER TABLE repair.ticket_events DROP CONSTRAINT ticket_events_type_check;
ALTER TABLE repair.ticket_events ADD CONSTRAINT ticket_events_type_check CHECK (type IN (
    'created', 'subscribed', 'assessed', 'assessment_changed', 'resolved', 'sent_back', 'confirmed',
    'auto_closed', 'team_handled', 'handed_over', 'admin_closed', 'priority_changed', 'progress_updated'));

-- CPO jobs become in-house jobs without a named technician (S07 / S10 show `ยังไม่ระบุช่าง`).
UPDATE repair.tickets SET work_by = 'in_house' WHERE work_by = 'cpo';
ALTER TABLE repair.tickets DROP CONSTRAINT tickets_work_by_check;
ALTER TABLE repair.tickets ADD CONSTRAINT tickets_work_by_check CHECK (work_by IN ('in_house', 'contractor'));
