-- Untuk database yang sudah di-import sebelum fitur Admin → Beds24 (10 Nov 2026).
-- Jalankan sekali di phpMyAdmin → tab SQL.

CREATE TABLE IF NOT EXISTS room_calendar (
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
CREATE TABLE IF NOT EXISTS beds24_sync_log (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type        ENUM('calendar','bookings','rooms') NOT NULL,
  ok          TINYINT(1) NOT NULL DEFAULT 1,
  summary     TEXT NULL,
  user_name   VARCHAR(100) NULL COMMENT 'nama staf, atau cron',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_b24log_type (type, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

