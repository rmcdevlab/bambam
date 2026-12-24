-- +goose Up
-- repair CR-097 (owner 2026-12-24): system switch `repair.qr_scan_enabled` (settings ตั้งค่างานซ่อม). Off → the phone
-- tab bar's สแกน QR is shown greyed and cannot be pressed, S16 camera scan shows a notice and #65 answers 409
-- QR_SCAN_DISABLED. The owner wants it off for now; a missing row still means on.
INSERT INTO platform.app_settings (key, value) VALUES ('repair.qr_scan_enabled', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- +goose Down
DELETE FROM platform.app_settings WHERE key = 'repair.qr_scan_enabled';
