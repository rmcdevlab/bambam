-- +goose Up
-- +goose StatementBegin

-- Replace mock vehicle rows with the 10 real fleet vehicles (matches admin/vehicles/storage.ts v2)
DELETE FROM rent_car.vehicles
WHERE code IN ('กข-1234', 'กข-5678', '3ขค-9012', 'ขค-5678')
  AND NOT EXISTS (
      SELECT 1 FROM rent_car.bookings b WHERE b.vehicle_id = rent_car.vehicles.id
  );

INSERT INTO rent_car.vehicles (
    id, code, province, model, category, vehicle_type, seats, company, status, pickup_location, parking_spot_id, image_url
) VALUES
    ('11111111-1111-4111-8111-111111111201', '3ขข-5504', 'กรุงเทพฯ', 'TOYOTA CAMRY 2.5 Sport 2WD A/T',              'Sedan', 'car',  5, 'All', 'active', 'ที่จอดหน้าอาคาร 1 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',  'bldg1',   '/brand/camry.png'),
    ('11111111-1111-4111-8111-111111111202', '4ขย-5932', 'กรุงเทพฯ', 'TOYOTA Altis 1.6G 2WD A/T',                    'Sedan', 'car',  5, 'All', 'active', 'อาคาร 2 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',          'bldg2',   '/brand/Toyota%20Corolla%20Altis%201.6%20G.webp'),
    ('11111111-1111-4111-8111-111111111203', '4ขต-5483', 'กรุงเทพฯ', 'TOYOTA Yaris Ativ 1.2 Sport 2WD A/T',          'Sedan', 'car',  5, 'All', 'active', 'หน้าอาคารสถานพยาบาล (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959','nurse',   '/brand/Toyota%20Yaris%201.2%20.png'),
    ('11111111-1111-4111-8111-111111111204', '2ขจ-409',  'กรุงเทพฯ', 'TOYOTA VIOS Minor Change 2019 1.5 Entry A/T',  'Sedan', 'car',  5, 'All', 'active', 'ที่จอดรอบอาคาร 2 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',  'bldg2',   '/brand/Toyota%20Vios%201.5%20Entry%20AT.png'),
    ('11111111-1111-4111-8111-111111111205', '2ขณ-4582', 'กรุงเทพฯ', 'TOYOTA VIOS Minor Change 2019 1.5 Entry A/T',  'Sedan', 'car',  5, 'All', 'active', 'ที่จอดโซนช่อง 1 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',   'slot1',   '/brand/Toyota%20Vios%201.5%20Entry%20AT.png'),
    ('11111111-1111-4111-8111-111111111206', '2ขษ-2960', 'กรุงเทพฯ', 'TOYOTA Vios 1.5 Entry A/T',                    'Sedan', 'เก๋ง', 4, 'All', 'active', 'ที่จอดโซนช่อง 2 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',   'slot2',   '/brand/Toyota%20Vios%201.5%20Entry%20AT.png'),
    ('11111111-1111-4111-8111-111111111207', '2ขผ-6343', 'กรุงเทพฯ', 'TOYOTA Vios 1.5 Entry AT',                     'Sedan', 'เก๋ง', 4, 'All', 'active', 'ที่จอดโซนช่อง 3 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',   'slot3',   '/brand/Toyota%20Vios%201.5%20Entry%20AT.png'),
    ('11111111-1111-4111-8111-111111111208', '2ขบ-2983', 'กรุงเทพฯ', 'TOYOTA Vios 1.5 Entry AT',                     'Sedan', 'เก๋ง', 4, 'All', 'active', 'ที่จอดโซนช่อง 4 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',   'slot4',   '/brand/Toyota%20Vios%201.5%20Entry%20AT.png'),
    ('11111111-1111-4111-8111-111111111209', '4ขฮ-580',  'กรุงเทพฯ', 'TOYOTA Yaris',                                 'Sedan', 'เก๋ง', 4, 'All', 'active', 'ที่จอดโซนช่อง 5 (ฝั่งสำนักงานใหญ่) / คุณอนันตพร ส. / 063-485-1959',   'slot5',   '/brand/Toyota%20Yaris%201.2%20.png'),
    ('11111111-1111-4111-8111-111111111210', '4ขจ-3848', 'กรุงเทพฯ', 'TOYOTA CAMRY 2.5 Sport 2WD A/T',              'Sedan', 'เก๋ง', 5, 'All', 'active', 'หน้า-หลัง อ.CCTC (ฝั่ง Riverside) / คุณสุรชัย ว. / 081-234-5678',       'rv-cctc', '/brand/camry.png')
ON CONFLICT (code) DO UPDATE SET
    province        = EXCLUDED.province,
    model           = EXCLUDED.model,
    category        = EXCLUDED.category,
    vehicle_type    = EXCLUDED.vehicle_type,
    seats           = EXCLUDED.seats,
    company         = EXCLUDED.company,
    status          = EXCLUDED.status,
    pickup_location = EXCLUDED.pickup_location,
    parking_spot_id = EXCLUDED.parking_spot_id,
    image_url       = EXCLUDED.image_url,
    updated_at      = now();

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DELETE FROM rent_car.vehicles
WHERE id IN (
    '11111111-1111-4111-8111-111111111201',
    '11111111-1111-4111-8111-111111111202',
    '11111111-1111-4111-8111-111111111203',
    '11111111-1111-4111-8111-111111111204',
    '11111111-1111-4111-8111-111111111205',
    '11111111-1111-4111-8111-111111111206',
    '11111111-1111-4111-8111-111111111207',
    '11111111-1111-4111-8111-111111111208',
    '11111111-1111-4111-8111-111111111209',
    '11111111-1111-4111-8111-111111111210'
);
-- +goose StatementEnd
