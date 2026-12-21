-- +goose Up
CREATE SCHEMA IF NOT EXISTS rent_car;

-- Parking spots (HQ side = 1, Riverside side = 2) with 3D map coordinates
CREATE TABLE IF NOT EXISTS rent_car.parking_spots (
    id          text PRIMARY KEY,
    label       text NOT NULL,
    detail      text,
    color       text,
    side        smallint NOT NULL CHECK (side IN (1, 2)),
    x_m         numeric(8, 2) NOT NULL,
    z_m         numeric(8, 2) NOT NULL,
    is_active   boolean NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Fleet vehicles managed by Admin
CREATE TABLE IF NOT EXISTS rent_car.vehicles (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code             text NOT NULL UNIQUE,           -- e.g. กข-1234
    province         text NOT NULL DEFAULT 'กรุงเทพฯ',
    model            text NOT NULL,                  -- e.g. Toyota Corolla Altis 1.6 G
    category         text NOT NULL CHECK (category IN ('Sedan', 'SUV', 'Pickup', 'Van')),
    vehicle_type     text NOT NULL DEFAULT 'เก๋ง',
    seats            smallint NOT NULL CHECK (seats >= 1 AND seats <= 50),
    company          text NOT NULL DEFAULT 'All',
    status           text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    pickup_location  text NOT NULL,
    parking_spot_id  text REFERENCES rent_car.parking_spots(id) ON DELETE SET NULL,
    image_url        text NOT NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rent_car_vehicles_status ON rent_car.vehicles (status);
CREATE INDEX IF NOT EXISTS idx_rent_car_vehicles_category ON rent_car.vehicles (category);
CREATE INDEX IF NOT EXISTS idx_rent_car_vehicles_company ON rent_car.vehicles (company);

-- Car booking requests and lifecycle
CREATE TABLE IF NOT EXISTS rent_car.bookings (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_number        text NOT NULL UNIQUE,      -- e.g. CB-2569-000102
    vehicle_id            uuid REFERENCES rent_car.vehicles(id) ON DELETE SET NULL,
    vehicle_name          text NOT NULL,
    plate                 text NOT NULL,
    vehicle_province      text NOT NULL DEFAULT 'กรุงเทพฯ',

    requester_name        text NOT NULL,
    requester_email       text NOT NULL,
    requester_role        text NOT NULL DEFAULT 'employee',
    phone                 text NOT NULL,
    cost_center           text NOT NULL,

    region                text NOT NULL,
    province              text NOT NULL,
    destination           text NOT NULL,
    details               text,

    start_date            date NOT NULL,
    start_time            time NOT NULL,
    end_date              date NOT NULL,
    end_time              time NOT NULL,
    consecutive_days      smallint NOT NULL DEFAULT 1,

    state                 text NOT NULL DEFAULT 'pendingApproval'
                          CHECK (state IN (
                              'pendingApproval',
                              'waitingPickup',
                              'approved',
                              'inUse',
                              'returned',
                              'notApproved',
                              'cancelled'
                          )),
    auto_approved         boolean NOT NULL DEFAULT false,
    approver_name         text,
    approver_email        text,
    not_approved_reason   text CHECK (not_approved_reason IS NULL OR not_approved_reason IN ('approver', 'expired')),
    approval_expires_at   timestamptz,

    pickup_spot           text NOT NULL,
    pickup_spot_id        text REFERENCES rent_car.parking_spots(id) ON DELETE SET NULL,
    return_spot           text,
    return_spot_id        text REFERENCES rent_car.parking_spots(id) ON DELETE SET NULL,
    parked_correct_side   boolean,
    fine_amount_thb       integer NOT NULL DEFAULT 0,

    pickup_at             timestamptz,
    pickup_recipient      text,
    pickup_odometer       integer,
    return_odometer       integer,
    return_photos         jsonb NOT NULL DEFAULT '{}'::jsonb,

    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT chk_rent_car_bookings_odometer
        CHECK (return_odometer IS NULL OR pickup_odometer IS NULL OR return_odometer > pickup_odometer)
);

CREATE INDEX IF NOT EXISTS idx_rent_car_bookings_state ON rent_car.bookings (state);
CREATE INDEX IF NOT EXISTS idx_rent_car_bookings_vehicle_id ON rent_car.bookings (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_rent_car_bookings_requester_email ON rent_car.bookings (requester_email);
CREATE INDEX IF NOT EXISTS idx_rent_car_bookings_dates ON rent_car.bookings (start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_rent_car_bookings_pending_expires
    ON rent_car.bookings (approval_expires_at)
    WHERE state = 'pendingApproval';

-- Module policy settings (e.g. max consecutive auto-approve days, approval window, wrong-side fine)
CREATE TABLE IF NOT EXISTS rent_car.settings (
    key         text PRIMARY KEY,
    value_int   integer NOT NULL,
    description text,
    updated_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO rent_car.settings (key, value_int, description) VALUES
    ('max_auto_approve_days', 2, 'Maximum consecutive booking days allowed without admin approval'),
    ('approval_window_minutes', 120, 'Approval countdown timeout before pending booking expires'),
    ('wrong_side_fine_thb', 500, 'Fine in THB when a vehicle is returned on a different side than pickup')
ON CONFLICT (key) DO NOTHING;

-- Seed parking spots (matches parking-map-3d.tsx)
INSERT INTO rent_car.parking_spots (id, label, detail, color, side, x_m, z_m) VALUES
    -- HQ side (side = 1)
    ('visitor',      'ที่จอด Visitor',                'หน้าอาคาร 1 · 9 คัน (จุดสีเขียว)',                      '#16a34a', 1,   -3.30,  24.50),
    ('pink-canteen', 'สติ๊กเกอร์สีชมพู (CARPARK)',      'หน้าโรงอาหาร · 10 คัน (จ2 up)',                        '#ec4899', 1,  -46.00,  -2.00),
    ('pink-b2',      'สติ๊กเกอร์สีชมพู (ข้างอาคาร 2)',  'ฝั่งตะวันออกอาคาร 2 · 6 คัน (จ2 up)',                 '#ec4899', 1,  -35.00,  22.00),
    ('bldg1',        'ที่จอดหน้าอาคาร 1',              'แถวหน้าอาคาร 1 · 11 คัน + ข้างตึก 2 คัน',             '#10b981', 1,   -3.30,  31.00),
    ('bldg2',        'ที่จอดรอบอาคาร 2',               'รอบอาคาร 2 & ริมรั้วตะวันตก · 36 คัน',                  '#10b981', 1,  -62.00,  18.00),
    ('nurse',        'หน้าอาคารสถานพยาบาล',            'หน้าอาคารสถานพยาบาล · 7 คัน',                          '#10b981', 1,   26.00,  46.00),
    ('slot1',        'ที่จอดช่อง 1',                   '13 + 10 คัน (ซ้อนคันได้ +10 คัน)',                      '#ef4444', 1,   46.10,  33.20),
    ('slot2',        'ที่จอดช่อง 2',                   '12 + 12 คัน (ซ้อนคันได้ +8 คัน)',                       '#f97316', 1,   46.50,  18.60),
    ('slot3',        'ที่จอดช่อง 3',                   '10 + 11 คัน (ซ้อนคันได้ +7 คัน)',                       '#eab308', 1,   50.10,   4.60),
    ('slot4',        'ที่จอดช่อง 4',                   '10 + 10 คัน (ซ้อนคันได้ +6 คัน)',                       '#22c55e', 1,   52.40, -10.40),
    ('slot5',        'ที่จอดช่อง 5',                   '9 + 10 คัน (ซ้อนคันได้ +6 คัน)',                        '#0ea5e9', 1,   60.00, -23.50),
    ('extra',        'พื้นที่จอดรถเพิ่มเติม',            'พื้นที่ อ.Trial mix เดิม (เหนือช่อง 5)',                 '#dc2626', 1,   64.00, -40.00),
    ('bldg3',        'ที่จอดหน้าอาคาร 3',              'หน้าอาคาร 3 · 6 คัน (มอเตอร์ไซค์ 15 คัน)',               '#ea580c', 1,   64.00,  46.00),
    ('bldg4',        'ที่จอดหน้าอาคาร 4',              'หน้าอาคาร 4 · 9 + 7 + 6 คัน',                          '#a855f7', 1,   86.00,  26.00),
    ('moto',         'ที่จอดมอเตอร์ไซค์',               'หลังอาคาร 1 (40 คัน) · หน้าอาคาร 3 (15 คัน)',          '#475569', 1,    8.00, -14.00),
    -- Riverside side (side = 2)
    ('rv-open',      'ลานกลางแจ้ง (ประตู 4)',          '105 + 24 + 16 คัน (รวม 145 คัน + มอเตอร์ไซค์)',         '#0ea5e9', 2, -148.00, 190.00),
    ('rv-gate4',     'แนวถนนประตู 4',                 'ริมถนนฝั่งประชาราษฎร์ สาย 1 · 42 คัน',                   '#10b981', 2, -128.00, 270.00),
    ('rv-pink4',     'สติ๊กเกอร์สีชมพู (ประตู 4)',      'ข้าง อ.Riverside อเนกประสงค์ · 7 คัน (จ2 up) + 9 คัน', '#ec4899', 2, -130.00, 138.00),
    ('rv-pink3',     'สติ๊กเกอร์สีชมพู (ประตู 3)',      'ลานจอดประตู 3 · 2 คัน (จ2 up)',                        '#ec4899', 2, -206.00, 162.00),
    ('rv-gate3',     'ลานจอดประตู 3 (ข้าง Riverside 1-2)', '7 + 8 + 8 + 5 คัน (รวม 28 คัน + มอเตอร์ไซค์)',     '#22c55e', 2, -196.00, 158.00),
    ('rv-cctc',      'หน้า-หลัง อ.CCTC',               'ถนน ค.ส.ล. เดิม 10 คัน · ด้านหลัง 10 + 12 คัน',         '#f97316', 2, -252.00, 196.00),
    ('rv-wh2',       'ข้างโรงตาข่าย / Warehouse 2',    '3 + 6 คัน',                                            '#eab308', 2, -282.00, 150.00),
    ('rv-wh3',       'ข้าง CPAC Warehouse 3',          'แนวด้านข้าง Warehouse 3 · 14 คัน',                      '#a855f7', 2, -320.00, 224.00)
ON CONFLICT (id) DO NOTHING;

-- Seed fleet vehicles (matches admin/vehicles/storage.ts)
INSERT INTO rent_car.vehicles (
    id, code, province, model, category, vehicle_type, seats, company, status, pickup_location, parking_spot_id, image_url
) VALUES
    ('11111111-1111-4111-8111-111111111101', 'กข-1234', 'กรุงเทพฯ', 'Toyota Corolla Altis 1.6 G',  'Sedan',  'เก๋ง',  5, 'All',  'active',   'อาคาร 2 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',          'bldg2',   '/brand/Toyota%20Corolla%20Altis%201.6%20G.webp'),
    ('11111111-1111-4111-8111-111111111102', 'กข-5678', 'กรุงเทพฯ', 'Toyota Vios 1.5 Entry AT',    'Sedan',  'เก๋ง',  5, 'All',  'active',   'ที่จอดรอบอาคาร 2 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',  'bldg2',   '/brand/Toyota%20Vios%201.5%20Entry%20AT.png'),
    ('11111111-1111-4111-8111-111111111103', '3ขค-9012','กรุงเทพฯ', 'Toyota Yaris 1.2',            'Sedan',  'เก๋ง',  5, 'CPAC', 'active',   'หน้าอาคารสถานพยาบาล (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959','nurse',   '/brand/Toyota%20Yaris%201.2%20.png'),
    ('11111111-1111-4111-8111-111111111104', 'ขค-5678', 'กรุงเทพฯ', 'Toyota Hilux Revo 2.4 Entry', 'Pickup', 'กระบะ', 4, 'CPAC', 'inactive', 'หน้า-หลัง อ.CCTC (ฝั่ง Riverside) / คุณสุรชัย ว. / 081-234-5678',       'rv-cctc', '/brand/Toyota%20Hilux%20Revo%202.4%20Entry.webp')
ON CONFLICT (code) DO NOTHING;

-- Seed sample bookings (matches SAMPLE_WAITING_PICKUP & SAMPLE_WRONG_SIDE_RETURN)
INSERT INTO rent_car.bookings (
    id, booking_number, vehicle_id, vehicle_name, plate, vehicle_province,
    requester_name, requester_email, requester_role, phone, cost_center,
    region, province, destination, details,
    start_date, start_time, end_date, end_time, consecutive_days,
    state, auto_approved, approver_email,
    pickup_spot, pickup_spot_id, return_spot, return_spot_id,
    parked_correct_side, fine_amount_thb
) VALUES
    (
        '22222222-2222-4222-8222-222222222201',
        'CB-2569-000102',
        '11111111-1111-4111-8111-111111111101',
        'Toyota Corolla Altis 1.6 G',
        'กข 1234',
        'กรุงเทพฯ',
        'กมล',
        'kamon@scg.com',
        'employee',
        '081-234-5678',
        'CC-1020',
        'central',
        'กรุงเทพมหานคร',
        'สำนักงานใหญ่',
        '—',
        '2026-12-09', '08:00',
        '2026-12-10', '17:00',
        2,
        'waitingPickup',
        true,
        'wanida.s@scg.com',
        'จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 1', 'bldg1',
        'จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 1', 'bldg1',
        true,
        0
    ),
    (
        '22222222-2222-4222-8222-222222222202',
        'CB-2569-000999',
        '11111111-1111-4111-8111-111111111103',
        'Toyota Yaris 1.2',
        '3ขค 9012',
        'กรุงเทพฯ',
        'สมชาย ทดสอบ',
        'somchai.test@scg.com',
        'employee',
        '089-123-4567',
        'CC-1020',
        'central',
        'กรุงเทพมหานคร',
        'ไซต์งานพระราม 9',
        'ตัวอย่างรายการคืนรถผิดฝั่ง (มีค่าปรับ 500 บาท)',
        '2026-12-19', '08:30',
        '2026-12-20', '17:15',
        2,
        'returned',
        true,
        'wanida.s@scg.com',
        'จอดฝั่งอาคารสำนักงานใหญ่ · ที่จอดหน้าอาคาร 1', 'bldg1',
        'จอดฝั่ง Riverside · หน้า-หลัง อ.CCTC', 'rv-cctc',
        false,
        500
    )
ON CONFLICT (booking_number) DO NOTHING;

-- +goose Down
DROP TABLE IF EXISTS rent_car.settings;
DROP TABLE IF EXISTS rent_car.bookings;
DROP TABLE IF EXISTS rent_car.vehicles;
DROP TABLE IF EXISTS rent_car.parking_spots;
DROP SCHEMA IF EXISTS rent_car;
