-- name: InsertVideo :exec
-- CR-099: storage = local (disk key) or cpacbox (CPAC BOX file id), like photos (CR-098).
INSERT INTO repair.videos (id, uploader_id, content_type, size_bytes, duration_ms, storage, storage_key, box_file_id)
VALUES (@id, @uploader_id, @content_type, @size_bytes, @duration_ms, @storage, sqlc.narg('storage_key'), sqlc.narg('box_file_id'));

-- name: GetVideo :one
SELECT v.id, v.uploader_id, v.content_type, v.size_bytes, v.duration_ms, v.storage, v.storage_key, v.box_file_id,
       tv.ticket_id, tv.kind, t.status AS ticket_status
FROM repair.videos v
LEFT JOIN repair.ticket_videos tv ON tv.video_id = v.id
LEFT JOIN repair.tickets t ON t.id = tv.ticket_id
WHERE v.id = @id;

-- name: LockAttachableVideo :many
-- A clip the uploader may attach: theirs, not attached yet, not expired.
SELECT id FROM repair.videos
WHERE id = @id AND uploader_id = @uploader_id AND attached_at IS NULL AND created_at > @not_before
FOR UPDATE;

-- name: MarkVideoAttached :exec
UPDATE repair.videos SET attached_at = now(), updated_at = now() WHERE id = @id;

-- name: InsertTicketVideo :exec
INSERT INTO repair.ticket_videos (video_id, ticket_id, kind, event_id)
VALUES (@video_id, @ticket_id, @kind, sqlc.narg('event_id')::uuid);

-- name: ListTicketVideos :many
SELECT tv.video_id, tv.kind, tv.event_id, v.duration_ms, v.size_bytes, v.content_type
FROM repair.ticket_videos tv
JOIN repair.videos v ON v.id = tv.video_id
WHERE tv.ticket_id = @ticket_id;

-- name: DeleteUnattachedVideos :many
DELETE FROM repair.videos
WHERE attached_at IS NULL AND created_at < @older_than
RETURNING storage_key, box_file_id;
