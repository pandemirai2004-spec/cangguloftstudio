<?php
/**
 * Salin file ini menjadi config.php lalu isi sesuai hosting.
 * JANGAN upload config.php ke GitHub / repo publik.
 */
return [
    // --- Database (cPanel DomaiNesia > MySQL Databases) ---
    'db' => [
        'host'     => 'localhost',
        'name'     => 'namauser_cls',     // nama database
        'user'     => 'namauser_cls',     // user database
        'password' => 'GANTI_PASSWORD',
        'charset'  => 'utf8mb4',
    ],

    // Domain yang boleh memanggil API (CORS). Tambah localhost saat develop.
    'allowed_origins' => [
        'https://book.cangguloftstudio.com',
        'https://cangguloftstudio.com',
        'https://www.cangguloftstudio.com',
        'http://localhost:5173',
    ],

    // Kunci untuk endpoint admin (mis. /api/beds24/properties). Isi string acak panjang.
    'admin_key' => 'GANTI_DENGAN_STRING_ACAK_PANJANG',

    // Booking online: biarkan false sampai Beds24 tersambung & sudah dites.
    // Selama false, tombol booking menampilkan pesan untuk menghubungi WhatsApp.
    'booking_enabled' => false,

    // --- Foto dari halaman admin ---
    // Default: folder public_html/uploads (sejajar dengan folder api/). Biasanya tidak perlu diubah.
    'uploads' => [
        'dir' => __DIR__ . '/../uploads',
        'url' => '/uploads',
    ],

    // --- Beds24 API v2 ---
    // Buat "invite code" di Beds24: Settings > Marketplace > API > Generate invite code
    // dengan scope: read:properties, read:inventory, read:bookings, write:bookings.
    // Lalu tukar jadi refresh token sekali saja (lihat README bagian Beds24).
    // Kurs cadangan untuk tampilan harga USD/AUD/EUR (Rupiah per 1 unit).
    // Dipakai hanya bila kurs otomatis tidak bisa diambil. Pembayaran tetap Rupiah.
    'currency_rates' => ['USD' => 16500, 'AUD' => 10800, 'EUR' => 19000],

    'beds24' => [
        'enabled'       => false,               // true setelah refresh token diisi
        'base_url'      => 'https://beds24.com/api/v2',
        'refresh_token' => '',
        // status booking yang dikirim dari website: 'request' (perlu konfirmasi)
        // atau 'confirmed' (langsung terkonfirmasi)
        'booking_status' => 'request',
        'timeout'       => 15,
        // Lama cache harga (detik). Kuota API Beds24 dipakai bersama dashboard admin.
        'cache_ttl'     => 300,
        // Harga & kalender hasil sinkron (Admin → Beds24 / cron) dipakai website selama belum lebih lama dari ini.
        // Lewat dari ini, website mengambil harga live dari Beds24. Cron disarankan tiap jam.
        'calendar_max_age_hours' => 12,
        // Jumlah hari ke depan yang diambil saat sinkron kalender otomatis (cron)
        'calendar_days' => 365,
        // Sinkron otomatis tanpa cron: harga, kalender & booking tertunda disinkron saat website dibuka,
        // paling sering sekali tiap N menit (0 = matikan, pakai cron saja)
        'auto_sync_minutes' => 60,
    ],

    // Notifikasi email booking (buat email di cPanel > Email Accounts)
    'mail' => [
        'from'        => 'no-reply@cangguloftstudio.com',
        'admin_email' => 'cangguloftstudio@gmail.com',
    ],

    // Kebijakan pembatalan yang ditampilkan ke tamu saat mengajukan pembatalan.
    // free_until_days: gratis bila dibatalkan minimal N hari sebelum check-in (null = tidak ditampilkan)
    'cancellation' => [
        'free_until_days' => null,
        'policy_text'     => 'Biaya pembatalan (jika ada) mengikuti kebijakan properti dan akan diinformasikan oleh tim kami.',
        'policy_text_en'  => 'Cancellation fees (if any) follow the property policy and will be confirmed by our team.',
    ],

    'currency' => 'IDR',
    'max_nights' => 60,
];
