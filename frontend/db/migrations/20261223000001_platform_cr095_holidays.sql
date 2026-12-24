-- +goose Up
-- repair CR-095 (owner 2026-12-23): the app's holiday calendar. A working day = Monday–Friday that is not a row here;
-- every SLA rule (repair) counts working days only. Admin edits it on settings ปฏิทินวันหยุด (any row, whatever its
-- source). `source`: 'bot' = from the Bank of Thailand financial-institution holiday list (seed below; a later API
-- import will use it too) · 'manual' = added on the settings page.
-- Seed: the ธปท. holidays for December 2569 and all of 2570, as published by 2026-12-23 (southern-province branch
-- holidays left out). Not the company's own holiday notice — Admin checks and corrects it.
CREATE TABLE platform.holidays (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    day           date NOT NULL UNIQUE,
    name          text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
    source        text NOT NULL DEFAULT 'manual' CHECK (source IN ('bot', 'manual')),
    created_by_id uuid REFERENCES platform.users (id) ON DELETE SET NULL,
    updated_by_id uuid REFERENCES platform.users (id) ON DELETE SET NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

INSERT INTO platform.holidays (day, name, source) VALUES
    ('2026-12-07', 'ชดเชยวันคล้ายวันพระบรมราชสมภพ ร.9 วันชาติ และวันพ่อแห่งชาติ', 'bot'),
    ('2026-12-10', 'วันรัฐธรรมนูญ', 'bot'),
    ('2026-12-16', 'วันหยุดพิเศษเพิ่มเติม (ธปท. ประกาศ)', 'bot'),
    ('2026-12-31', 'วันสิ้นปี', 'bot'),
    ('2027-01-01', 'วันขึ้นปีใหม่', 'bot'),
    ('2027-02-22', 'ชดเชยวันมาฆบูชา', 'bot'),
    ('2027-04-06', 'วันจักรี', 'bot'),
    ('2027-04-13', 'วันสงกรานต์', 'bot'),
    ('2027-04-14', 'วันสงกรานต์', 'bot'),
    ('2027-04-15', 'วันสงกรานต์', 'bot'),
    ('2027-05-03', 'ชดเชยวันแรงงานแห่งชาติ', 'bot'),
    ('2027-05-04', 'วันฉัตรมงคล', 'bot'),
    ('2027-05-20', 'วันวิสาขบูชา', 'bot'),
    ('2027-06-03', 'วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าฯ พระบรมราชินี', 'bot'),
    ('2027-07-19', 'ชดเชยวันอาสาฬหบูชา', 'bot'),
    ('2027-07-28', 'วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว', 'bot'),
    ('2027-08-12', 'วันแม่แห่งชาติ', 'bot'),
    ('2027-10-13', 'วันนวมินทรมหาราช', 'bot'),
    ('2027-10-25', 'ชดเชยวันปิยมหาราช', 'bot'),
    ('2027-12-06', 'ชดเชยวันคล้ายวันพระบรมราชสมภพ ร.9 วันชาติ และวันพ่อแห่งชาติ', 'bot'),
    ('2027-12-10', 'วันรัฐธรรมนูญ', 'bot'),
    ('2027-12-31', 'วันสิ้นปี', 'bot');

-- +goose Down
DROP TABLE platform.holidays;
