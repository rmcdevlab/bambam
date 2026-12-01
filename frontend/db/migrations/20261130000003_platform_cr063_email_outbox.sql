-- +goose Up
-- CR-063 (owner 2026-11-30): automatic e-mail. Every action that adds to a ticket's timeline queues one message per
-- recipient here, in the same transaction as the change (transactional outbox), so a rolled-back action never mails
-- and a committed one always does. A sender (in-process, after each commit + on an interval) delivers `pending` rows
-- through SMTP and marks them `sent`; failures retry with back-off and stop as `failed`; rows nobody could send within
-- the expiry window (e.g. SMTP not configured yet) become `expired` instead of flooding inboxes later.
CREATE TABLE platform.email_outbox (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- what the mail is about, e.g. ('repair.ticket', <ticket id>, 'assessed'); for tests and support, never shown
    ref_type        text NOT NULL,
    ref_id          uuid NOT NULL,
    topic           text NOT NULL,
    to_user_id      uuid REFERENCES platform.users (id) ON DELETE SET NULL,
    to_email        text NOT NULL CHECK (char_length(to_email) BETWEEN 3 AND 320),
    -- why this person gets it (reporter, subscriber, technician, admin, …)
    recipient_role  text NOT NULL,
    subject         text NOT NULL,
    html_body       text NOT NULL,
    text_body       text NOT NULL,
    status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'expired')),
    attempts        integer NOT NULL DEFAULT 0,
    -- a claimed row is leased until here, so a crashed sender's rows are retried
    next_attempt_at timestamptz NOT NULL,
    last_error      text,
    sent_at         timestamptz,
    created_at      timestamptz NOT NULL,
    updated_at      timestamptz NOT NULL
);
CREATE INDEX email_outbox_due_idx ON platform.email_outbox (next_attempt_at) WHERE status = 'pending';
CREATE INDEX email_outbox_ref_idx ON platform.email_outbox (ref_type, ref_id, created_at);

-- +goose Down
DROP TABLE platform.email_outbox;
