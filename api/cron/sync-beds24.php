<?php
/**
 * Sinkron Beds24 otomatis (Cron Job cPanel, bukan dari browser).
 *
 *  1. Beds24 → website : harga & kalender (unit tersedia, minimal menginap, tanggal tutup) → tabel room_calendar
 *  2. website → Beds24 : booking website yang belum terkirim / gagal terkirim
 *
 * Sama persis dengan tombol di Admin → Beds24. Tidak ada harga/kalender yang diubah di Beds24.
 *
 * Cron Job (cPanel) — disarankan tiap jam, mis. menit ke-7:
 *   7 * * * *  php /home/canggulo/public_html/api/cron/sync-beds24.php
 *
 * Harga & kalender hanya sekali sehari pada jam tertentu (waktu Bali/WITA), mis. jam 6 pagi:
 *   0 * * * *  php /home/canggulo/public_html/api/cron/sync-beds24.php --jam=6
 * Cron tetap dijalankan tiap jam (jam server hosting bisa berbeda zona waktunya),
 * skrip yang memastikan harga & kalender hanya diambil saat jam 06.xx WITA.
 * Booking yang belum terkirim tetap dicoba kirim ulang tiap jam.
 * Beberapa kali sehari: --jam=6,12,18
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(403); exit('Forbidden'); }

date_default_timezone_set('Asia/Makassar');
require __DIR__ . '/../lib/Http.php';
require __DIR__ . '/../lib/Db.php';
require __DIR__ . '/../lib/Lang.php';
require __DIR__ . '/../lib/Mailer.php';
require __DIR__ . '/../lib/Beds24.php';
require __DIR__ . '/../lib/Stay.php';
require __DIR__ . '/../lib/Beds24Sync.php';
require __DIR__ . '/../lib/Settings.php';
require __DIR__ . '/../routes/booking.php'; // sync_booking_to_beds24()

$config = Settings::apply(require __DIR__ . '/../config.php');
Db::connect($config['db']);
$beds24 = new Beds24($config['beds24'] ?? []);

$logFile = __DIR__ . '/../storage/cron_beds24.log';
$log = function (string $msg) use ($logFile): void {
    $line = '[' . date('Y-m-d H:i:s') . '] ' . $msg . PHP_EOL;
    echo $line;
    @file_put_contents($logFile, $line, FILE_APPEND);
};

if (!$beds24->enabled()) { $log('Beds24 belum aktif di config.php, dilewati.'); exit(0); }

// --jam=6 → harga & kalender hanya diambil pada jam 06.xx WITA
// --jam=6,12,18 → beberapa kali sehari
$jam = null;
foreach ($argv ?? [] as $a) if (preg_match('/^--jam=([\d,]+)$/', $a, $m)) $jam = array_map('intval', explode(',', $m[1]));
$ambilKalender = $jam === null || in_array((int) date('G'), $jam, true);

if ($ambilKalender) try {
    $c = Beds24Sync::syncCalendar($beds24, (int) ($config['beds24']['calendar_days'] ?? 365));
    $log(sprintf('Kalender: %d loft, %d hari (%s s/d %s), %d harga mulai berubah%s.',
        $c['rooms'], $c['days'], $c['from'], $c['to'], $c['prices'], $c['failed'] ? ', GAGAL: ' . implode(', ', $c['failed']) : ''));
} catch (Throwable $e) {
    $log('Kalender GAGAL: ' . $e->getMessage());
    Beds24Sync::log('calendar', false, ['error' => mb_substr($e->getMessage(), 0, 300)]);
}

try {
    $b = Beds24Sync::pushBookings($beds24, null, 50);
    $log(sprintf('Booking: %d dicek, %d terkirim, %d gagal.', $b['checked'], $b['sent'], $b['failed'] + $b['skipped']));
} catch (Throwable $e) {
    $log('Booking GAGAL: ' . $e->getMessage());
}

// status booking Beds24 → website (dikonfirmasi/dibatalkan di Beds24)
try {
    $n = Beds24Sync::pullStatuses($beds24, true);
    $log("Status booking dari Beds24: $n berubah.");
} catch (Throwable $e) {
    $log('Status booking GAGAL: ' . $e->getMessage());
}

// log dijaga tetap kecil (500 baris terakhir)
$lines = @file($logFile) ?: [];
if (count($lines) > 500) @file_put_contents($logFile, implode('', array_slice($lines, -500)));
