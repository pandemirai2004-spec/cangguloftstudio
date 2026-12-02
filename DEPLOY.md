# Deploy cangguloftstudio.com ke DomaiNesia (cPanel)

> ⚠️ Website lama masih aktif di domain ini. **Backup dulu** sebelum menimpa:
> cPanel → File Manager → folder website → pilih semua → *Compress* → download file zip-nya.
> Database lama (kalau ada) → phpMyAdmin → *Export*.

## Langkah

1. **Build frontend** (di komputer):
   ```bash
   cd frontend
   npm install
   npm run build        # hasil di frontend/dist
   ```
2. **Database**: cPanel → *MySQL Databases* → buat database & user baru (mis. `canggulo_cls`), beri ALL PRIVILEGES.
   Buka phpMyAdmin → pilih database itu → *Import* → `database/schema.sql`.
3. **Upload** ke folder website cangguloftstudio.com (biasanya `public_html`):
   - isi folder `frontend/dist/` (index.html, assets, images, favicon)
   - folder `api/` → jadi `public_html/api/` (tanpa `dev-server.php`)
   - aktifkan *Show hidden files* supaya `.htaccess` ikut
4. **Config API**: di `public_html/api/`, salin `config.example.php` → `config.php`, isi data database, `admin_key` (string acak panjang), dan email.
5. **.htaccess**: sudah ikut di `frontend/dist/.htaccess` (alamat seperti `/lofts` tidak 404). Pastikan ter-upload.
6. **PHP 8.1+** (cPanel → *Select PHP Version*), ekstensi `pdo_mysql`, `curl`, `gd`, `exif` aktif. SSL aktif.
7. Tes `https://cangguloftstudio.com/api/health` → harus `"status":"ok"`.
8. Buka `https://cangguloftstudio.com/admin` → buat akun owner → cek harga, unit, promo, foto.
9. **Beds24**: ikuti bagian *Sinkron Beds24* di `README.md` (tes koneksi → tipe kamar & ID → ambil kalender → pasang cron `api/cron/sync-beds24.php` tiap jam).
10. Booking online: `booking_enabled` di `config.php` biarkan `false` sampai Beds24 tersambung & dites. Selama `false`, tamu diarahkan ke WhatsApp.

## Update berikutnya

1. `npm run build` lagi
2. Upload ulang isi `frontend/dist` (+ folder `api` kalau ada perubahan, jangan timpa `config.php`)
