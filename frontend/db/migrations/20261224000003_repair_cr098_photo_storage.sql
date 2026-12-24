-- +goose Up
-- repair CR-098 (owner 2026-12-24): photos can live on CPAC BOX (object storage). Each row says where its files are:
-- local = disk keys under PHOTO_STORAGE_DIR; cpacbox = CPAC BOX file ids (the id, never the URL). A photo moved from
-- disk keeps its disk keys, so it can be pointed back to the disk copy (scripts/cpacbox-photos.mts revert).
ALTER TABLE repair.photos
    ADD COLUMN storage text NOT NULL DEFAULT 'local',
    ADD COLUMN box_file_id text,
    -- equals box_file_id when no thumbnail could be made (e.g. HEIC), like thumb_key / storage_key
    ADD COLUMN box_thumb_id text,
    ALTER COLUMN storage_key DROP NOT NULL,
    ALTER COLUMN thumb_key DROP NOT NULL;
ALTER TABLE repair.photos ADD CONSTRAINT photos_storage_check CHECK (
    (storage = 'local' AND storage_key IS NOT NULL AND thumb_key IS NOT NULL)
    OR (storage = 'cpacbox' AND box_file_id IS NOT NULL AND box_thumb_id IS NOT NULL));

-- +goose Down
-- Refuses (NOT NULL fails) while photos exist only on CPAC BOX: dropping their ids would lose them.
ALTER TABLE repair.photos DROP CONSTRAINT photos_storage_check;
UPDATE repair.photos SET storage = 'local' WHERE storage = 'cpacbox' AND storage_key IS NOT NULL AND thumb_key IS NOT NULL;
ALTER TABLE repair.photos
    ALTER COLUMN storage_key SET NOT NULL,
    ALTER COLUMN thumb_key SET NOT NULL,
    DROP COLUMN box_thumb_id,
    DROP COLUMN box_file_id,
    DROP COLUMN storage;
