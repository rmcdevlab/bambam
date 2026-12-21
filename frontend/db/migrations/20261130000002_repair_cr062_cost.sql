-- +goose Up
-- CR-062 (owner 2026-11-30): when the technician records the result (S10) they also record the cost —
-- `cost_type` ga (GA) · capex (CAPEX) · none (ไม่มีค่าใช้จ่าย); GA and CAPEX need the amount in baht
-- (`cost_budget`), CAPEX also the purchase order number (`cost_po_no`). Staff only (technician / Admin).
-- A rework's new result replaces them. Tickets resolved before CR-062 keep NULL.
ALTER TABLE repair.tickets
    ADD COLUMN cost_type text CHECK (cost_type IN ('ga', 'capex', 'none')),
    ADD COLUMN cost_budget numeric(14, 2) CHECK (cost_budget > 0),
    ADD COLUMN cost_po_no text CHECK (char_length(cost_po_no) BETWEEN 1 AND 30),
    ADD CONSTRAINT tickets_cost_fields_check CHECK (
        (cost_type IS NULL AND cost_budget IS NULL AND cost_po_no IS NULL)
        OR (cost_type = 'none' AND cost_budget IS NULL AND cost_po_no IS NULL)
        OR (cost_type = 'ga' AND cost_budget IS NOT NULL AND cost_po_no IS NULL)
        OR (cost_type = 'capex' AND cost_budget IS NOT NULL AND cost_po_no IS NOT NULL));

-- +goose Down
ALTER TABLE repair.tickets
    DROP CONSTRAINT tickets_cost_fields_check,
    DROP COLUMN cost_po_no,
    DROP COLUMN cost_budget,
    DROP COLUMN cost_type;
