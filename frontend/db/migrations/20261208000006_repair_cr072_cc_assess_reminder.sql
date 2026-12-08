-- +goose Up
-- repair CR-072 (owner 2026-12-08):
--  * CC by category: each queued e-mail may carry copy addresses (settings อีเมลแจ้งเตือน → สำเนาอีเมล (CC) ตามหมวดงาน,
--    stored in platform.app_settings `repair.email_cc`). One message per action carries them (notify.ts).
--  * Reminder: a ticket nobody has started (no repairer chosen) 24 h after it reached the queue mails its Admin ผู้ดูแล
--    once. `assess_reminded_at` marks the reminder; a hand-over (F05) puts the ticket back in the queue and clears it.
--  * Tickets already waiting longer than 24 h when this runs count as reminded, so the release does not send a burst
--    of reminders for old tickets.
--  * Starting a job without a date (CR-072 item 4) needs no schema change: `work_by` set + `expected_done_on` NULL.
ALTER TABLE platform.email_outbox ADD COLUMN cc_emails text[] NOT NULL DEFAULT '{}';

ALTER TABLE repair.tickets ADD COLUMN assess_reminded_at timestamptz;

UPDATE repair.tickets SET assess_reminded_at = now()
WHERE status = 'in_progress' AND work_by IS NULL AND created_at < now() - interval '24 hours';

-- +goose Down
ALTER TABLE repair.tickets DROP COLUMN assess_reminded_at;
ALTER TABLE platform.email_outbox DROP COLUMN cc_emails;
