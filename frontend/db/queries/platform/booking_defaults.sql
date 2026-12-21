-- name: GetBookingDefaults :one
SELECT phone_number, cost_center
FROM platform.user_booking_defaults
WHERE email = @email;

-- name: SaveBookingPhone :one
INSERT INTO platform.user_booking_defaults AS saved (email, phone_number)
VALUES (@email, @phone_number)
ON CONFLICT (email) DO UPDATE SET phone_number = EXCLUDED.phone_number, updated_at = now()
RETURNING phone_number;

-- name: FillBookingCostCenterFromSSO :exec
INSERT INTO platform.user_booking_defaults AS saved (email, cost_center)
VALUES (@email, @cost_center)
ON CONFLICT (email) DO UPDATE SET cost_center = EXCLUDED.cost_center, updated_at = now()
WHERE NULLIF(btrim(saved.cost_center), '') IS NULL;
