-- CR-063: the e-mail outbox (platform.email_outbox). Messages are queued inside the transaction of the change they
-- report and delivered afterwards by the sender in `server/platform/mailer.ts`.

-- name: InsertEmails :exec
-- One row per message in @messages (JSON array of { to_user_id, to_email, recipient_role, subject, html_body, text_body,
-- cc_emails }). CR-072: `cc_emails` (array, may be missing = none) are the copy addresses of that message.
INSERT INTO platform.email_outbox (
    ref_type, ref_id, topic, to_user_id, to_email, recipient_role, subject, html_body, text_body, cc_emails,
    next_attempt_at, created_at, updated_at)
SELECT @ref_type, @ref_id, @topic, m.to_user_id, m.to_email, m.recipient_role, m.subject, m.html_body, m.text_body,
       COALESCE(ARRAY(SELECT jsonb_array_elements_text(m.cc_emails)), '{}'),
       @now, @now, @now
FROM jsonb_to_recordset(@messages::jsonb) AS m (
    to_user_id uuid, to_email text, recipient_role text, subject text, html_body text, text_body text, cc_emails jsonb);

-- name: ClaimDueEmails :many
-- Leases due rows until @lease_until (a crashed sender's rows come back then); SKIP LOCKED lets several app
-- instances send side by side without sending a message twice.
UPDATE platform.email_outbox o
SET attempts = o.attempts + 1, next_attempt_at = @lease_until, updated_at = @now
WHERE o.id IN (
    SELECT q.id FROM platform.email_outbox q
    WHERE q.status = 'pending' AND q.next_attempt_at <= @now AND q.created_at > @not_before
    ORDER BY q.next_attempt_at, q.created_at
    LIMIT @max_rows
    FOR UPDATE SKIP LOCKED)
RETURNING o.id, o.to_email, o.cc_emails, o.subject, o.html_body, o.text_body, o.attempts;

-- name: MarkEmailSent :exec
UPDATE platform.email_outbox SET status = 'sent', sent_at = @now, last_error = NULL, updated_at = @now WHERE id = @id;

-- name: MarkEmailRetry :exec
-- @status = 'pending' (try again at @next_attempt_at) or 'failed' (gave up). @last_error is a short code, never content.
UPDATE platform.email_outbox
SET status = @status, next_attempt_at = @next_attempt_at, last_error = @last_error, updated_at = @now
WHERE id = @id;

-- name: DeleteOldEmails :execrows
-- CR-078 (owner 2026-12-09): finished messages (sent / failed / expired) are kept EMAIL_RETENTION (90 days), then
-- deleted by maintenance, so the outbox stays small. Pending ones are never deleted here (they expire first). At most
-- 5000 rows a run so a first clean-up of a big table stays short; the next run takes the rest.
DELETE FROM platform.email_outbox
WHERE id IN (SELECT id FROM platform.email_outbox WHERE status <> 'pending' AND created_at < @before LIMIT 5000);

-- name: ExpireStaleEmails :execrows
UPDATE platform.email_outbox SET status = 'expired', updated_at = @now
WHERE status = 'pending' AND created_at <= @not_before;
