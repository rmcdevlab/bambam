-- name: ListActiveCategories :many
-- The "อื่น ๆ" category is listed last (CR-014).
SELECT id, name, icon, default_priority, is_other FROM repair.categories
WHERE is_active
ORDER BY is_other, sort_order, name;

-- name: ListCategoryBuildingTypes :many
-- CR-025: the active building types each category is used in (none for "อื่น ๆ" = every type).
SELECT cbt.category_id, cbt.building_type_id FROM repair.category_building_types cbt
JOIN platform.building_types bt ON bt.id = cbt.building_type_id AND bt.is_active
ORDER BY cbt.category_id, bt.sort_order, bt.name;

-- name: ListActiveSymptoms :many
SELECT s.id, s.category_id, s.name, s.priority FROM repair.symptoms s
JOIN repair.categories c ON c.id = s.category_id
WHERE s.is_active AND c.is_active
ORDER BY s.sort_order, s.name;

-- name: ListActiveBuildings :many
SELECT b.id, b.name, bt.id AS building_type_id, bt.name AS building_type_name, b.model_key
FROM platform.buildings b
JOIN platform.building_types bt ON bt.id = b.building_type_id
WHERE b.is_active
ORDER BY b.sort_order, b.name;

-- name: ListActiveFloors :many
SELECT f.id, f.building_id, f.name, f.level FROM platform.floors f
JOIN platform.buildings b ON b.id = f.building_id
WHERE f.is_active AND b.is_active
ORDER BY f.level;

-- name: ListActiveRooms :many
-- Rooms of active floors (CR-014); the common area comes last by its sort order. CR-084: `is_other` = the reporter
-- types the place (พื้นที่ภายนอกอาคาร → อื่น ๆ).
SELECT r.id, r.floor_id, r.name, r.area_type, r.is_other FROM platform.rooms r
WHERE r.is_active
ORDER BY r.sort_order, r.name;

-- name: LockActiveCategory :one
-- Locks the category so it cannot be deactivated while a ticket is created in it; returns its default
-- priority (CR-008) and whether it is the "อื่น ๆ" category (CR-014).
SELECT default_priority, is_other FROM repair.categories
WHERE id = @id AND is_active
FOR NO KEY UPDATE;

-- name: ActiveSymptomPriorities :many
-- The priorities of the picked symptoms that are active and belong to the category (CR-008).
SELECT priority FROM repair.symptoms
WHERE id = ANY(@ids::uuid[]) AND category_id = @category_id AND is_active;

-- name: ActiveFloorInBuilding :one
SELECT EXISTS (
    SELECT 1 FROM platform.floors f
    JOIN platform.buildings b ON b.id = f.building_id
    WHERE f.id = @floor_id AND f.building_id = @building_id AND f.is_active AND b.is_active
);

-- name: ActiveRoomOnFloor :one
-- CR-014: the picked room must be active and on the picked floor.
SELECT EXISTS (
    SELECT 1 FROM platform.rooms r
    WHERE r.id = @room_id AND r.floor_id = @floor_id AND r.is_active
);

-- name: RoomIsOther :one
-- CR-084: a spot whose place the reporter types (บอกจุดเพิ่มเติม required).
SELECT is_other FROM platform.rooms WHERE id = @id;

-- name: CategoryUsedInBuilding :one
-- CR-025 (BR-F02-8): the category is used in the building's type. The caller skips "อื่น ๆ".
SELECT EXISTS (
    SELECT 1 FROM platform.buildings b
    JOIN repair.category_building_types cbt ON cbt.building_type_id = b.building_type_id
    WHERE b.id = @building_id AND cbt.category_id = @category_id
);

-- name: GetSettings :one
SELECT ticket_prefix, ticket_year_format, ticket_digits FROM repair.settings WHERE id;

-- name: NextTicketCounter :one
-- The upsert locks the year's row until the transaction ends, so concurrent creates get distinct numbers.
INSERT INTO repair.ticket_counters (year, last_no) VALUES (@year, 1)
ON CONFLICT (year) DO UPDATE SET last_no = repair.ticket_counters.last_no + 1, updated_at = now()
RETURNING last_no;


