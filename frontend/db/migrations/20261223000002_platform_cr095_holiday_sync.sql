-- +goose Up
-- repair CR-095 (owner 2026-12-23): weekly import of the Bank of Thailand financial-institution holidays
-- (gateway.api.bot.or.th, `server/platform/holiday-sync.ts`).
--   * Names: ธปท. names run to ~150 characters → allow 200.
--   * `edited_by_admin`: an Admin changed this row on settings ปฏิทินวันหยุด → the import never renames or removes it.
--   * `holiday_dismissals`: days an Admin removed (or moved a holiday away from) → the import never adds them back.
ALTER TABLE platform.holidays DROP CONSTRAINT holidays_name_check;
ALTER TABLE platform.holidays ADD CONSTRAINT holidays_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 200);
ALTER TABLE platform.holidays ADD COLUMN edited_by_admin boolean NOT NULL DEFAULT false;
UPDATE platform.holidays SET edited_by_admin = true WHERE updated_by_id IS NOT NULL;

CREATE TABLE platform.holiday_dismissals (
    day           date PRIMARY KEY,
    created_by_id uuid REFERENCES platform.users (id) ON DELETE SET NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE platform.holiday_dismissals;
ALTER TABLE platform.holidays DROP COLUMN edited_by_admin;
UPDATE platform.holidays SET name = left(btrim(name), 100) WHERE char_length(btrim(name)) > 100;
ALTER TABLE platform.holidays DROP CONSTRAINT holidays_name_check;
ALTER TABLE platform.holidays ADD CONSTRAINT holidays_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 100);
