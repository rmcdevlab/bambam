-- +goose Up
-- Owner 2026-12-11: the SSO now sends the user's picture (OIDC `picture`, profile scope). Refreshed on every login
-- like the other claims; null when the provider sends none. An https URL or a small data:image URI.
ALTER TABLE platform.users ADD COLUMN picture_url text;

-- +goose Down
ALTER TABLE platform.users DROP COLUMN picture_url;
