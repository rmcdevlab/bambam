-- +goose Up
-- repair CR-099 (owner 2026-12-24, D-253): one video clip (≤ 20 s, ≤ 50 MB, kept forever) per report / step that
-- takes photos. Stored like photos (CR-098): local = a disk key under PHOTO_STORAGE_DIR; cpacbox = the CPAC BOX file id.
CREATE TABLE repair.videos (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    uploader_id  uuid NOT NULL REFERENCES platform.users (id),
    content_type text NOT NULL,
    size_bytes   bigint NOT NULL,
    -- read from the file (ISO-BMFF mvhd) on upload; phones label 20.4 s as 0:20, so up to 20.5 s
    duration_ms  integer NOT NULL CHECK (duration_ms > 0 AND duration_ms <= 20500),
    storage      text NOT NULL,
    storage_key  text,
    box_file_id  text,
    attached_at  timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT videos_storage_check CHECK (
        (storage = 'local' AND storage_key IS NOT NULL) OR (storage = 'cpacbox' AND box_file_id IS NOT NULL))
);
CREATE INDEX videos_unattached_idx ON repair.videos (created_at) WHERE attached_at IS NULL;

CREATE TABLE repair.ticket_videos (
    video_id   uuid PRIMARY KEY REFERENCES repair.videos (id) ON DELETE CASCADE,
    ticket_id  uuid NOT NULL REFERENCES repair.tickets (id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('report', 'result', 'send_back', 'follow', 'team', 'progress')),
    event_id   uuid REFERENCES repair.ticket_events (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ticket_videos_ticket_idx ON repair.ticket_videos (ticket_id);
-- one clip per submission: the report itself, or one event (progress, result, send back, follow, team)
CREATE UNIQUE INDEX ticket_videos_report_idx ON repair.ticket_videos (ticket_id) WHERE kind = 'report';
CREATE UNIQUE INDEX ticket_videos_event_idx ON repair.ticket_videos (event_id) WHERE event_id IS NOT NULL;

-- +goose Down
-- Refuses while any clip exists: dropping the table would lose where the files are (clips are kept forever).
-- +goose StatementBegin
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM repair.videos) THEN
        RAISE EXCEPTION 'repair.videos has rows; clips are kept forever (CR-099)';
    END IF;
END $$;
-- +goose StatementEnd
DROP TABLE repair.ticket_videos;
DROP TABLE repair.videos;
