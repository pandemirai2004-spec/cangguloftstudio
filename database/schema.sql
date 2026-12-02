-- =====================================================================
-- Canggu Loft Studio — skema database (MySQL / MariaDB)
-- Cara pakai: phpMyAdmin > pilih database > tab "Import" > pilih file ini.
-- Semua harga dalam Rupiah (IDR) per malam. Data contoh (harga, area,
-- deskripsi) WAJIB dicek & diganti dengan data asli lewat phpMyAdmin.
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS beds24_sync_log, room_calendar, audit_log, admin_users, contact_messages, bookings, promotions, room_amenities,
  property_amenities, amenities, gallery_photos, property_images, rooms, properties, areas;

SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- Area / lokasi (Canggu, Berawa, Pererenan, Seminyak, ...)
-- ---------------------------------------------------------------------
CREATE TABLE areas (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  slug          VARCHAR(120) NOT NULL UNIQUE,
  tagline       VARCHAR(200) NULL,
  tagline_en    VARCHAR(200) NULL,
  description   TEXT NULL,
  description_en TEXT NULL,
  image_url     VARCHAR(500) NULL,
  latitude      DECIMAL(10,7) NULL,
  longitude     DECIMAL(10,7) NULL,
  beach_minutes   SMALLINT UNSIGNED NULL COMMENT 'perkiraan menit berkendara ke pantai terdekat',
  airport_minutes SMALLINT UNSIGNED NULL COMMENT 'perkiraan menit berkendara ke Bandara Ngurah Rai',
  highlights    TEXT NULL COMMENT 'satu hal menarik per baris',
  highlights_en TEXT NULL,
  guide         TEXT NULL COMMENT 'teks panjang halaman panduan area; paragraf dipisah baris kosong',
  guide_en      TEXT NULL,
  -- skor 1-5 untuk mesin rekomendasi lokasi
  score_beach     TINYINT UNSIGNED NOT NULL DEFAULT 3,
  score_nightlife TINYINT UNSIGNED NOT NULL DEFAULT 3,
  score_quiet     TINYINT UNSIGNED NOT NULL DEFAULT 3,
  score_family    TINYINT UNSIGNED NOT NULL DEFAULT 3,
  sort_order    INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Properti (Canggu Loft Studio = 1 properti, 2 tipe loft)
-- beds24_property_id diisi dengan ID properti di Beds24 agar harga &
-- ketersediaan real-time bisa diambil.
-- ---------------------------------------------------------------------
CREATE TABLE properties (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  beds24_property_id  INT UNSIGNED NULL,
  name                VARCHAR(150) NOT NULL,
  slug                VARCHAR(170) NOT NULL UNIQUE,
  area_id             INT UNSIGNED NULL,
  type                ENUM('villa','suite','studio','house','apartment') NOT NULL DEFAULT 'villa',
  short_description   VARCHAR(300) NULL,
  short_description_en VARCHAR(300) NULL COMMENT 'teks bahasa Inggris',
  description         TEXT NULL,
  description_en      TEXT NULL COMMENT 'teks bahasa Inggris',
  address             VARCHAR(300) NULL,
  latitude            DECIMAL(10,7) NULL,
  longitude           DECIMAL(10,7) NULL,
  base_price          INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'harga mulai / malam (IDR)',
  max_guests          TINYINT UNSIGNED NOT NULL DEFAULT 2,
  bedrooms            TINYINT UNSIGNED NOT NULL DEFAULT 1,
  bathrooms           TINYINT UNSIGNED NOT NULL DEFAULT 1,
  cover_image         VARCHAR(500) NULL,
  check_in_time       VARCHAR(10) NOT NULL DEFAULT '14:00',
  check_out_time      VARCHAR(10) NOT NULL DEFAULT '12:00',
  is_featured         TINYINT(1) NOT NULL DEFAULT 0,
  is_active           TINYINT(1) NOT NULL DEFAULT 1,
  sort_order          INT NOT NULL DEFAULT 0,
  created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_properties_area FOREIGN KEY (area_id) REFERENCES areas(id) ON DELETE SET NULL,
  INDEX idx_properties_active (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE property_images (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  property_id  INT UNSIGNED NOT NULL,
  room_id      INT UNSIGNED NULL COMMENT 'diisi bila foto khusus satu room',
  url          VARCHAR(500) NOT NULL,
  thumb_url    VARCHAR(500) NULL COMMENT 'versi kecil untuk kartu & galeri',
  caption      VARCHAR(200) NULL,
  width        SMALLINT UNSIGNED NULL,
  height       SMALLINT UNSIGNED NULL,
  sort_order   INT NOT NULL DEFAULT 0,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_images_room (room_id),
  CONSTRAINT fk_images_property FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Foto galeri dari admin (Admin → Galeri)
CREATE TABLE IF NOT EXISTS gallery_photos (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  url         VARCHAR(500) NOT NULL,
  thumb_url   VARCHAR(500) NULL,
  width       SMALLINT UNSIGNED NULL,
  height      SMALLINT UNSIGNED NULL,
  caption     VARCHAR(200) NULL,
  caption_en  VARCHAR(200) NULL,
  property_id INT UNSIGNED NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  show_home   TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'tampil di kolase beranda (maks. 11 pertama)',
  show_page   TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'tampil di halaman /galeri',
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gallery_property FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Kamar / unit di tiap properti
-- ---------------------------------------------------------------------
CREATE TABLE rooms (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  property_id     INT UNSIGNED NOT NULL,
  beds24_room_id  INT UNSIGNED NULL,
  name            VARCHAR(150) NOT NULL,
  name_en         VARCHAR(150) NULL COMMENT 'nama bahasa Inggris',
  description     TEXT NULL,
  description_en  TEXT NULL,
  max_guests      TINYINT UNSIGNED NOT NULL DEFAULT 2,
  bed_type        VARCHAR(80) NULL,
  size_sqm        SMALLINT UNSIGNED NULL,
  base_price      INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'harga dasar / malam (IDR)',
  weekend_price   INT UNSIGNED NULL COMMENT 'opsional: harga Jumat & Sabtu',
  quantity        TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'jumlah unit kamar tipe ini',
  cover_image     VARCHAR(500) NULL,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  sort_order      INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_rooms_property FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
  INDEX idx_rooms_property (property_id, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Kalender dari Beds24 (Admin → Beds24 → Harga & kalender, atau cron)
-- Satu baris per loft per tanggal. Website membaca harga & ketersediaan dari sini.
-- ---------------------------------------------------------------------
CREATE TABLE room_calendar (
  room_id    INT UNSIGNED NOT NULL,
  date       DATE NOT NULL,
  price      INT UNSIGNED NULL COMMENT 'harga per malam (IDR) dari Beds24',
  units      TINYINT UNSIGNED NULL COMMENT 'unit tersedia di Beds24',
  min_stay   TINYINT UNSIGNED NULL COMMENT 'minimal menginap (malam) bila tiba di tanggal ini',
  closed     TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = ditutup (blackout) di Beds24',
  synced_at  DATETIME NOT NULL,
  PRIMARY KEY (room_id, date),
  CONSTRAINT fk_calendar_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Riwayat sinkron Beds24 (kalender & pengiriman booking)
CREATE TABLE beds24_sync_log (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type        ENUM('calendar','bookings','rooms') NOT NULL,
  ok          TINYINT(1) NOT NULL DEFAULT 1,
  summary     TEXT NULL,
  user_name   VARCHAR(100) NULL COMMENT 'nama staf, atau cron',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_b24log_type (type, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Fasilitas (dipakai untuk properti & kamar)
-- icon = nama ikon lucide (https://lucide.dev/icons), mis. wifi, waves
-- ---------------------------------------------------------------------
CREATE TABLE amenities (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name      VARCHAR(100) NOT NULL,
  name_en   VARCHAR(100) NULL,
  icon      VARCHAR(60) NOT NULL DEFAULT 'check',
  category  ENUM('room','property','service') NOT NULL DEFAULT 'room'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE property_amenities (
  property_id INT UNSIGNED NOT NULL,
  amenity_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (property_id, amenity_id),
  CONSTRAINT fk_pa_property FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_amenity  FOREIGN KEY (amenity_id)  REFERENCES amenities(id)  ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE room_amenities (
  room_id    INT UNSIGNED NOT NULL,
  amenity_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (room_id, amenity_id),
  CONSTRAINT fk_ra_room    FOREIGN KEY (room_id)    REFERENCES rooms(id)     ON DELETE CASCADE,
  CONSTRAINT fk_ra_amenity FOREIGN KEY (amenity_id) REFERENCES amenities(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Promosi
-- property_id NULL = berlaku untuk semua properti
-- code NULL = promo otomatis (tanpa kode), mis. diskon long stay
-- ---------------------------------------------------------------------
CREATE TABLE promotions (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title           VARCHAR(150) NOT NULL,
  title_en        VARCHAR(150) NULL,
  description     VARCHAR(500) NULL,
  description_en  VARCHAR(500) NULL,
  code            VARCHAR(40) NULL UNIQUE,
  discount_type   ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
  discount_value  INT UNSIGNED NOT NULL COMMENT 'persen (10 = 10%) atau nominal IDR',
  property_id     INT UNSIGNED NULL,
  min_nights      TINYINT UNSIGNED NOT NULL DEFAULT 1,
  start_date      DATE NULL,
  end_date        DATE NULL,
  banner_image    VARCHAR(500) NULL,
  is_featured     TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'tampil di halaman depan',
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_promo_property FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Booking / pemesanan dari website
-- beds24_sync: pending = belum terkirim, sent = sudah masuk Beds24,
--              failed = gagal (lihat beds24_response), skipped = API belum aktif
-- ---------------------------------------------------------------------
CREATE TABLE bookings (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  booking_code      VARCHAR(20) NOT NULL UNIQUE,
  property_id       INT UNSIGNED NOT NULL,
  room_id           INT UNSIGNED NOT NULL,
  guest_first_name  VARCHAR(80) NOT NULL,
  guest_last_name   VARCHAR(80) NULL,
  guest_email       VARCHAR(150) NOT NULL,
  guest_phone       VARCHAR(40) NOT NULL,
  guest_country     VARCHAR(80) NULL,
  check_in          DATE NOT NULL,
  check_out         DATE NOT NULL,
  nights            SMALLINT UNSIGNED NOT NULL,
  adults            TINYINT UNSIGNED NOT NULL DEFAULT 1,
  children          TINYINT UNSIGNED NOT NULL DEFAULT 0,
  price_per_night   INT UNSIGNED NOT NULL,
  subtotal          INT UNSIGNED NOT NULL,
  discount          INT UNSIGNED NOT NULL DEFAULT 0,
  total             INT UNSIGNED NOT NULL,
  promo_code        VARCHAR(40) NULL,
  special_request   TEXT NULL,
  lang              CHAR(2) NOT NULL DEFAULT 'id' COMMENT 'bahasa tamu saat booking (id/en)',
  status            ENUM('pending','confirmed','paid','cancelled') NOT NULL DEFAULT 'pending',
  beds24_booking_id INT UNSIGNED NULL,
  beds24_sync       ENUM('pending','sent','failed','skipped') NOT NULL DEFAULT 'pending',
  beds24_response   TEXT NULL,
  cancel_requested_at DATETIME NULL COMMENT 'tamu mengajukan pembatalan; staf membatalkan di Beds24',
  cancel_reason     TEXT NULL,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bookings_property FOREIGN KEY (property_id) REFERENCES properties(id),
  CONSTRAINT fk_bookings_room     FOREIGN KEY (room_id)     REFERENCES rooms(id),
  INDEX idx_bookings_dates (room_id, check_in, check_out, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE contact_messages (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(120) NOT NULL,
  email       VARCHAR(150) NOT NULL,
  phone       VARCHAR(40) NULL,
  message     TEXT NOT NULL,
  is_read     TINYINT(1) NOT NULL DEFAULT 0,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Admin website: akun staf & catatan perubahan
-- Akun pertama dibuat lewat halaman /admin (butuh admin_key dari config.php)
-- ---------------------------------------------------------------------
CREATE TABLE admin_users (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name           VARCHAR(100) NOT NULL,
  email          VARCHAR(150) NOT NULL UNIQUE,
  password_hash  VARCHAR(255) NOT NULL,
  role           ENUM('owner','editor') NOT NULL DEFAULT 'editor' COMMENT 'owner = semua akses; editor = konten saja',
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at  DATETIME NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE audit_log (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NULL,
  user_name   VARCHAR(100) NULL,
  action      VARCHAR(60) NOT NULL COMMENT 'mis. photo.upload, property.update',
  entity      VARCHAR(40) NOT NULL,
  entity_id   INT UNSIGNED NULL,
  details     TEXT NULL,
  ip          VARCHAR(45) NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- DATA AWAL — Canggu Loft Studio
-- CATATAN: harga, jumlah unit, dan diskon di bawah adalah CONTOH.
-- Cek & ganti lewat /admin (Properti, Kamar, Promo) sebelum website dibuka.
-- =====================================================================

INSERT INTO areas (id, name, slug, tagline, tagline_en, description, description_en, latitude, longitude,
  beach_minutes, airport_minutes, score_beach, score_nightlife, score_quiet, score_family, sort_order) VALUES
(1, 'Canggu', 'canggu', 'Surf, kafe & sunset', 'Surf, cafés & sunsets',
 'Pusat gaya hidup santai di pesisir barat Bali: pantai surfing, kafe, coworking dan beach club.',
 'The laid-back lifestyle hub of Bali''s west coast: surf beaches, cafés, coworking and beach clubs.',
 -8.6232645, 115.1505559, 12, 60, 5, 4, 3, 3, 1);

INSERT INTO properties (id, name, slug, area_id, type, short_description, short_description_en, description, description_en,
  address, latitude, longitude, base_price, max_guests, bedrooms, bathrooms, check_in_time, check_out_time, is_featured, is_active, sort_order) VALUES
(1, 'Canggu Loft Studio', 'canggu-loft-studio', 1, 'apartment',
 'Apartemen bergaya loft di jantung Canggu, dengan kolam renang dan taman tropis.',
 'Loft-style apartments in the heart of Canggu, with a pool and tropical garden.',
 'Canggu Loft Studio adalah apartemen bergaya loft di Babakan, Canggu. Setiap loft punya kamar tidur di lantai mezanin, dapur pribadi, ruang tamu, kamar mandi dengan shower, Smart TV dan Wi-Fi gratis. Tamu bisa bersantai di kolam renang bersama yang dikelilingi taman tropis, lalu menjelajahi pantai, kafe dan budaya Canggu.',
 'Canggu Loft Studio offers loft-style apartments in Babakan, Canggu. Every loft has a bedroom on the mezzanine, a private kitchen, a living room, a shower room, a Smart TV and free Wi-Fi. Relax by the shared pool surrounded by a tropical garden, then explore Canggu''s beaches, cafés and culture.',
 'Jl. Uma Dwi No. 99, Canggu, Kec. Kuta Utara, Kabupaten Badung, Bali 80361', -8.6232645, 115.1505559,
 650000, 4, 2, 1, '14:00', '12:00', 1, 1, 1);

INSERT INTO amenities (id, name, name_en, icon, category) VALUES
(1,  'Wi-Fi cepat',          'Fast Wi-Fi',          'wifi',        'room'),
(2,  'AC',                   'Air conditioning',    'snowflake',   'room'),
(3,  'Smart TV',             'Smart TV',            'tv',          'room'),
(4,  'Kamar mandi shower',   'Shower room',         'shower-head', 'room'),
(5,  'Dapur pribadi',        'Private kitchen',     'cooking-pot', 'room'),
(6,  'Ruang tamu',           'Living room',         'sofa',        'room'),
(7,  'Lemari pakaian',       'Wardrobe',            'shirt',       'room'),
(8,  'Kulkas',               'Fridge',              'refrigerator','room'),
(9,  'Handuk & perlengkapan mandi', 'Towels & toiletries', 'bath', 'room'),
(10, 'Kipas angin plafon',   'Ceiling fan',         'wind',        'room'),
(11, 'Kolam renang bersama', 'Shared swimming pool','waves',       'property'),
(12, 'Taman tropis',         'Tropical garden',     'trees',       'property'),
(13, 'Parkir',               'Parking',             'car',         'property'),
(15, 'Housekeeping',         'Housekeeping',        'sparkles',    'service'),
(16, 'Sewa motor',           'Scooter rental',      'bike',        'service'),
(17, 'Antar-jemput bandara', 'Airport transfer',    'plane',       'service');

-- 2 tipe loft. quantity = jumlah unit tiap tipe (CONTOH, sesuaikan).
INSERT INTO rooms (id, property_id, name, name_en, description, description_en, max_guests, bed_type, size_sqm, base_price, quantity, sort_order) VALUES
(1, 1, 'One Bedroom Loft', 'One Bedroom Loft',
 'Loft dua lantai yang terang: kamar tidur di atas, ruang tamu, ruang makan dan dapur di bawah. Cocok untuk pasangan dan solo traveller.',
 'A bright split-level loft with the bedroom upstairs and an open living, dining and kitchen area below. Ideal for couples and solo travellers.',
 2, '1 Queen', 40, 650000, 4, 1),
(2, 1, 'Two Bedroom Double Loft', 'Two Bedroom Double Loft',
 'Loft luas dengan dua kamar tidur queen, dapur pribadi dan ruang tamu. Pas untuk keluarga atau teman perjalanan.',
 'A spacious loft with two queen bedrooms, a private kitchen and a living room. Perfect for families or friends travelling together.',
 4, '2 Queen', 60, 1050000, 2, 2);

INSERT INTO room_amenities (room_id, amenity_id)
SELECT r.id, a.id FROM rooms r JOIN amenities a ON a.category = 'room';

INSERT INTO property_amenities (property_id, amenity_id)
SELECT 1, id FROM amenities WHERE category IN ('property','service');

-- Promo: tanpa kode = otomatis. Website memilih diskon terbesar yang berlaku (tidak ditumpuk).
INSERT INTO promotions (title, title_en, description, description_en, code, discount_type, discount_value, property_id, min_nights, is_featured, is_active) VALUES
('Weekly Stay',  'Weekly Stay',  'Hemat 10% untuk menginap 7 malam atau lebih.',  'Save 10% when you stay 7 nights or more.',  NULL,      'percent', 10, NULL, 7,  1, 1),
('Monthly Stay', 'Monthly Stay', 'Hemat 20% untuk menginap 28 malam atau lebih.', 'Save 20% when you stay 28 nights or more.', NULL,      'percent', 20, NULL, 28, 1, 1),
('Early Bird',   'Early Bird',   'Kode EARLY10: diskon 10%, minimal 3 malam.',    'Code EARLY10: 10% off, minimum 3 nights.',  'EARLY10', 'percent', 10, NULL, 3,  1, 1);
