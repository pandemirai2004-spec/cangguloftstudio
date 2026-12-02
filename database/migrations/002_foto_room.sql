-- Foto khusus per room (Admin → Room & foto → pilih room → "Foto room ini").
-- Biasanya TIDAK perlu dijalankan: API membuat kolom ini otomatis.
-- Jalankan manual hanya bila muncul pesan "Kolom room_id belum bisa dibuat".
ALTER TABLE property_images
  ADD COLUMN room_id INT UNSIGNED NULL AFTER property_id,
  ADD INDEX idx_images_room (room_id);
