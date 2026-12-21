-- +goose Up
-- CR-030 / CR-031: keep email-matched defaults even before a person's first BAMBAM login.
CREATE TABLE platform.user_booking_defaults (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text NOT NULL UNIQUE
                  CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 320),
    phone_number  text CHECK (phone_number IS NULL OR
                  (char_length(phone_number) <= 100 AND btrim(phone_number) <> '')),
    cost_center   text CHECK (cost_center IS NULL OR
                  (char_length(cost_center) <= 100 AND btrim(cost_center) <> '')),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE platform.user_booking_defaults;
