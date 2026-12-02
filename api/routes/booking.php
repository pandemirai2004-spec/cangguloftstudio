<?php
/** Ketersediaan, promo, booking, kontak */

function format_promo(array $p): array
{
    return [
        'id' => (int) $p['id'],
        'title' => Lang::pick($p, 'title'),
        'description' => Lang::pick($p, 'description'),
        'code' => $p['code'],
        'discount_type' => $p['discount_type'],
        'discount_value' => (int) $p['discount_value'],
        'min_nights' => (int) $p['min_nights'],
        'start_date' => $p['start_date'],
        'end_date' => $p['end_date'],
        'banner_image' => $p['banner_image'],
        'is_featured' => (bool) $p['is_featured'],
        'property' => $p['property_id'] ? [
            'id' => (int) $p['property_id'], 'name' => $p['property_name'], 'slug' => $p['property_slug'],
        ] : null,
    ];
}

function load_property_rooms(int $propertyId): array
{
    $property = Db::one('SELECT * FROM properties WHERE id = ? AND is_active = 1', [$propertyId]);
    if (!$property) throw new HttpError('Properti tidak ditemukan', 404);
    $rooms = Db::all('SELECT * FROM rooms WHERE property_id = ? AND is_active = 1 ORDER BY sort_order, base_price', [$propertyId]);
    return [$property, $rooms];
}

/** GET /availability?property_id=1&check_in=2026-11-01&check_out=2026-11-04&adults=2&children=0 */
function route_availability(array $_p, array $ctx): array
{
    [$ci, $co, $nights] = Http::stay(Http::q('check_in'), Http::q('check_out'), (int) $ctx['config']['max_nights']);
    $adults = max(1, Http::int(Http::q('adults'), 2));
    $children = max(0, Http::int(Http::q('children'), 0));
    $propertyId = Http::int(Http::q('property_id'));
    if (!$propertyId) throw new HttpError('property_id wajib diisi', 422);

    [$property, $rooms] = load_property_rooms($propertyId);
    $quotes = $ctx['stay']->quoteProperty($property, $rooms, $ci, $co, $nights, $adults, $children);

    foreach ($quotes as &$q) {
        $q['promo'] = null;
        if ($q['available'] && $q['total']) {
            $d = Stay::bestDiscount($propertyId, $ci->format('Y-m-d'), $nights, $q['total']);
            if ($d['discount'] > 0) {
                $q['promo'] = $d['promo'];
                $q['discount'] = $d['discount'];
                $q['total_after_discount'] = $q['total'] - $d['discount'];
            }
        }
    }
    return ['data' => array_values($quotes), 'nights' => $nights];
}

/** GET /promotions?property_id=&featured=1 */
function route_promotions(): array
{
    $rows = Stay::activePromos(Http::int(Http::q('property_id')));
    if (Http::q('featured')) $rows = array_filter($rows, fn($p) => (int) $p['is_featured'] === 1);
    return ['data' => array_values(array_map('format_promo', $rows))];
}

/** POST /promotions/validate {code, property_id, room_id, check_in, check_out, adults} */
function route_promo_validate(array $_p, array $ctx): array
{
    $b = Http::body();
    [$ci, $co, $nights] = Http::stay($b['check_in'] ?? null, $b['check_out'] ?? null, (int) $ctx['config']['max_nights']);
    $quote = quote_room((int) ($b['property_id'] ?? 0), (int) ($b['room_id'] ?? 0), $ci, $co, $nights,
        max(1, (int) ($b['adults'] ?? 2)), max(0, (int) ($b['children'] ?? 0)), $ctx['stay']);
    $d = Stay::bestDiscount((int) $b['property_id'], $ci->format('Y-m-d'), $nights, $quote['total'], $b['code'] ?? null);
    return [
        'valid' => $d['code_error'] === null,
        'message' => Lang::t($d['code_error'] ?? 'Promo diterapkan'),
        'subtotal' => $quote['total'],
        'discount' => $d['discount'],
        'total' => $quote['total'] - $d['discount'],
        'promo' => $d['promo'],
    ];
}

function quote_room(int $propertyId, int $roomId, DateTimeImmutable $ci, DateTimeImmutable $co, int $nights, int $adults, int $children, Stay $stay, bool $fresh = false): array
{
    [$property, $rooms] = load_property_rooms($propertyId);
    $room = null;
    foreach ($rooms as $r) if ((int) $r['id'] === $roomId) $room = $r;
    if (!$room) throw new HttpError('Kamar tidak ditemukan di properti ini', 404);
    $q = $stay->quoteProperty($property, [$room], $ci, $co, $nights, $adults, $children, $fresh)[$roomId];
    if (!$q['fits_guests']) throw new HttpError("Kamar ini maksimal {$room['max_guests']} tamu", 422);
    if ($q['reason'] === 'not_online') throw new HttpError('Kamar ini belum bisa dipesan online. Silakan hubungi kami via WhatsApp.', 409);
    if ($q['reason'] === 'live_unavailable') throw new HttpError('Harga live sedang tidak bisa diambil. Coba lagi beberapa menit lagi atau hubungi kami via WhatsApp.', 503);
    if ($q['reason'] === 'min_stay') throw new HttpError("Minimal menginap {$q['min_stay']} malam untuk tanggal ini", 422);
    if (!$q['available']) throw new HttpError('Maaf, kamar tidak tersedia di tanggal tersebut', 409);
    return $q + ['property' => $property, 'room' => $room];
}

/** POST /bookings */
function route_booking_create(array $_p, array $ctx): array
{
    $config = $ctx['config'];
    $b = Http::body();

    if (!empty($b['website'])) throw new HttpError('Permintaan ditolak', 400); // honeypot anti-bot
    // Saklar booking online (config 'booking_enabled'): matikan selama Beds24 belum tersambung
    if (!($config['booking_enabled'] ?? true)) {
        throw new HttpError('Booking online belum dibuka. Silakan hubungi kami lewat WhatsApp untuk reservasi.', 503);
    }
    rate_limit('booking', 8, 3600);

    // --- Validasi input tamu ---
    $errors = [];
    $first = trim((string) ($b['first_name'] ?? ''));
    $last  = trim((string) ($b['last_name'] ?? ''));
    $email = trim((string) ($b['email'] ?? ''));
    $phone = preg_replace('/[^0-9+]/', '', (string) ($b['phone'] ?? ''));
    if (mb_strlen($first) < 2) $errors['first_name'] = 'Nama depan wajib diisi';
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $errors['email'] = 'Email tidak valid';
    if (strlen($phone) < 8) $errors['phone'] = 'Nomor telepon/WhatsApp tidak valid';
    if ($errors) throw new HttpError('Data belum lengkap', 422, $errors);

    [$ci, $co, $nights] = Http::stay($b['check_in'] ?? null, $b['check_out'] ?? null, (int) $config['max_nights']);
    $adults = max(1, (int) ($b['adults'] ?? 1));
    $children = max(0, (int) ($b['children'] ?? 0));
    $propertyId = (int) ($b['property_id'] ?? 0);
    $roomId = (int) ($b['room_id'] ?? 0);

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        // Kunci baris kamar agar dua booking bersamaan tidak bentrok
        Db::one('SELECT id FROM rooms WHERE id = ? FOR UPDATE', [$roomId]);
        // Saat booking: selalu cek harga & ketersediaan terbaru (tanpa cache)
        $q = quote_room($propertyId, $roomId, $ci, $co, $nights, $adults, $children, $ctx['stay'], true);
        // kode promo tidak dipakai di website: hanya promo otomatis (Weekly/Monthly di Admin → Promo)
        $d = Stay::bestDiscount($propertyId, $ci->format('Y-m-d'), $nights, $q['total'], null);

        $code = 'CL' . date('ymd') . strtoupper(substr(bin2hex(random_bytes(3)), 0, 5));
        Db::exec(
            "INSERT INTO bookings (booking_code, property_id, room_id, guest_first_name, guest_last_name, guest_email,
              guest_phone, guest_country, check_in, check_out, nights, adults, children, price_per_night, subtotal,
              discount, total, promo_code, special_request, lang, status, beds24_sync)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'pending', ?)",
            [
                $code, $propertyId, $roomId, $first, $last ?: null, $email, $phone,
                trim((string) ($b['country'] ?? '')) ?: null,
                $ci->format('Y-m-d'), $co->format('Y-m-d'), $nights, $adults, $children,
                $q['price_per_night'], $q['total'], $d['discount'], $q['total'] - $d['discount'],
                $d['promo']['code'] ?? ($d['promo']['title'] ?? null),
                trim((string) ($b['special_request'] ?? '')) ?: null,
                Lang::$code,
                ($ctx['beds24']->enabled() && $q['room']['beds24_room_id']) ? 'pending' : 'skipped',
            ]
        );
        $bookingId = Db::lastId();
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    $booking = Db::one('SELECT * FROM bookings WHERE id = ?', [$bookingId]);
    sync_booking_to_beds24($booking, $q['room'], $ctx['beds24']);
    notify_booking($config, $booking, $q['property'], $q['room']);

    return [
        'data' => [
            'booking_code' => $code,
            'status' => 'pending',
            'property' => $q['property']['name'],
            'room' => Lang::pick($q['room'], 'name'),
            'check_in' => $ci->format('Y-m-d'),
            'check_out' => $co->format('Y-m-d'),
            'nights' => $nights,
            'subtotal' => $q['total'],
            'discount' => $d['discount'],
            'total' => $q['total'] - $d['discount'],
            'promo' => $d['promo'],
            'promo_message' => Lang::t($d['code_error']),
        ],
        'message' => Lang::t('Booking diterima. Tim kami akan mengonfirmasi via email/WhatsApp.'),
    ];
}

function sync_booking_to_beds24(array $booking, array $room, Beds24 $beds24): void
{
    if (!$beds24->enabled() || empty($room['beds24_room_id'])) return;
    try {
        $id = $beds24->createBooking([
            'roomId' => $room['beds24_room_id'],
            'arrival' => $booking['check_in'],
            'departure' => $booking['check_out'],
            'adults' => $booking['adults'],
            'children' => $booking['children'],
            'firstName' => $booking['guest_first_name'],
            'lastName' => $booking['guest_last_name'] ?? '',
            'email' => $booking['guest_email'],
            'phone' => $booking['guest_phone'],
            'country' => $booking['guest_country'] ?? '',
            'total' => $booking['total'],
            'notes' => trim(($booking['special_request'] ?? '') . ($booking['promo_code'] ? "\nPromo: {$booking['promo_code']}" : '')),
            'bookingCode' => $booking['booking_code'],
        ]);
        Db::exec("UPDATE bookings SET beds24_booking_id = ?, beds24_sync = 'sent', beds24_response = NULL WHERE id = ?", [$id, $booking['id']]);
    } catch (Throwable $e) {
        error_log('[beds24] booking gagal: ' . $e->getMessage());
        Db::exec("UPDATE bookings SET beds24_sync = 'failed', beds24_response = ? WHERE id = ?", [substr($e->getMessage(), 0, 2000), $booking['id']]);
    }
}

function notify_booking(array $config, array $bk, array $property, array $room): void
{
    $r = [Mailer::class, 'rupiah'];
    $summary = "Kode booking : {$bk['booking_code']}\n"
        . "Properti     : {$property['name']}\nKamar        : {$room['name']}\n"
        . "Tanggal      : {$bk['check_in']} s/d {$bk['check_out']} ({$bk['nights']} malam)\n"
        . "Tamu         : {$bk['adults']} dewasa, {$bk['children']} anak\n"
        . 'Subtotal     : ' . $r((int) $bk['subtotal']) . "\n"
        . 'Diskon       : ' . $r((int) $bk['discount']) . "\n"
        . 'Total        : ' . $r((int) $bk['total']) . "\n";

    if (($bk['lang'] ?? 'id') === 'en') {
        $roomEn = $room['name_en'] ?: $room['name'];
        $summaryEn = "Booking code : {$bk['booking_code']}\n"
            . "Property     : {$property['name']}\nRoom         : {$roomEn}\n"
            . "Dates        : {$bk['check_in']} to {$bk['check_out']} ({$bk['nights']} nights)\n"
            . "Guests       : {$bk['adults']} adults, {$bk['children']} children\n"
            . 'Subtotal     : ' . $r((int) $bk['subtotal']) . "\n"
            . 'Discount     : ' . $r((int) $bk['discount']) . "\n"
            . 'Total        : ' . $r((int) $bk['total']) . "\n";
        Mailer::send($config, $bk['guest_email'], "Booking request {$bk['booking_code']} - Canggu Loft Studio",
            "Hi {$bk['guest_first_name']},\n\nThank you for booking with Canggu Loft Studio. We have received your request "
            . "and will confirm it shortly.\n\n$summaryEn\nBest regards,\nCanggu Loft Studio\nhttps://cangguloftstudio.com");
    } else {
        Mailer::send($config, $bk['guest_email'], "Permintaan booking {$bk['booking_code']} — Canggu Loft Studio",
            "Halo {$bk['guest_first_name']},\n\nTerima kasih sudah memesan di Canggu Loft Studio. Permintaan Anda sudah kami terima "
            . "dan akan segera dikonfirmasi.\n\n$summary\nSalam,\nCanggu Loft Studio\nhttps://cangguloftstudio.com");
    }

    Mailer::send($config, $config['mail']['admin_email'] ?? '', "[Booking baru] {$bk['booking_code']} — {$property['name']}",
        $summary . "\nNama  : {$bk['guest_first_name']} {$bk['guest_last_name']}\nEmail : {$bk['guest_email']}\n"
        . "HP/WA : {$bk['guest_phone']}\nBahasa: {$bk['lang']}\nCatatan: {$bk['special_request']}\nSync Beds24: {$bk['beds24_sync']}\n");
}

/** Cari booking milik tamu (kode + email harus cocok) dan perbarui statusnya dari Beds24 */
function find_guest_booking(string $code, string $email, Beds24 $beds24): array
{
    $b = Db::one(
        "SELECT b.id, b.booking_code, b.check_in, b.check_out, b.nights, b.adults, b.children, b.subtotal, b.discount,
                b.total, b.status, b.beds24_booking_id, b.cancel_requested_at, b.created_at, b.guest_first_name, b.lang,
                p.name AS property, p.slug AS property_slug, r.name AS room, r.name_en AS room_en
         FROM bookings b JOIN properties p ON p.id = b.property_id JOIN rooms r ON r.id = b.room_id
         WHERE b.booking_code = ? AND b.guest_email = ?",
        [strtoupper(trim($code)), trim($email)]
    );
    if (!$b) throw new HttpError('Booking tidak ditemukan. Periksa kode booking dan email.', 404);

    // Status resmi ada di Beds24 (staf mengonfirmasi/membatalkan di sana). Salin ke MySQL sebagai catatan.
    if ($b['beds24_booking_id'] && $beds24->enabled()) {
        try {
            $remote = $beds24->bookingStatus((int) $b['beds24_booking_id']);
            $new = Beds24Sync::localStatus($remote ? [strtolower($remote)] : []);
            if ($new && !in_array($b['status'], ['paid', 'completed'], true) && $new !== $b['status']) {
                $b['status'] = $new;
                Db::exec('UPDATE bookings SET status = ? WHERE id = ?', [$b['status'], $b['id']]);
            }
        } catch (Throwable $e) {
            error_log('[beds24] status booking gagal: ' . $e->getMessage());
        }
    }
    return $b;
}

/** Kebijakan pembatalan dari config (diatur pemilik di api/config.php) */
function cancel_policy(array $config, string $checkIn): array
{
    $c = $config['cancellation'] ?? [];
    $days = isset($c['free_until_days']) && $c['free_until_days'] !== null ? (int) $c['free_until_days'] : null;
    $freeUntil = $days !== null ? (new DateTimeImmutable($checkIn))->modify("-$days day")->format('Y-m-d') : null;
    return [
        'text' => Lang::en() && !empty($c['policy_text_en']) ? $c['policy_text_en']
            : Lang::t($c['policy_text'] ?? 'Biaya pembatalan (jika ada) mengikuti kebijakan properti dan akan diinformasikan oleh tim kami.'),
        'free_until_days' => $days,
        'free_until' => $freeUntil,
        'is_free_now' => $freeUntil !== null ? date('Y-m-d') <= $freeUntil : null,
    ];
}

function public_booking(array $b, array $config): array
{
    $today = date('Y-m-d');
    $canRequest = in_array($b['status'], ['pending', 'confirmed', 'paid'], true) && $b['check_in'] > $today && !$b['cancel_requested_at'];
    $out = [
        'booking_code' => $b['booking_code'], 'property' => $b['property'], 'property_slug' => $b['property_slug'],
        'room' => Lang::pick($b, 'room'), 'check_in' => $b['check_in'], 'check_out' => $b['check_out'], 'status' => $b['status'],
        'created_at' => $b['created_at'], 'cancel_requested_at' => $b['cancel_requested_at'],
        'can_request_cancel' => $canRequest,
        'cancel_policy' => cancel_policy($config, $b['check_in']),
    ];
    foreach (['nights', 'adults', 'children', 'subtotal', 'discount', 'total'] as $k) $out[$k] = (int) $b[$k];
    return $out;
}

/** GET /bookings/{code}?email=...  (cek status booking oleh tamu) */
function route_booking_show(array $params, array $ctx): array
{
    $email = Http::q('email');
    if (!$email) throw new HttpError('Email wajib diisi', 422);
    rate_limit('lookup', 30, 3600);
    $b = find_guest_booking($params['code'], $email, $ctx['beds24']);
    return ['data' => public_booking($b, $ctx['config'])];
}

/**
 * POST /bookings/{code}/cancel-request {email, reason}
 * PENGAMAN: website TIDAK membatalkan apa pun di Beds24. Pengajuan hanya dicatat dan dikirim ke staf;
 * staf yang membatalkan di Beds24, lalu statusnya ikut berubah di halaman Cek Booking.
 */
function route_booking_cancel_request(array $params, array $ctx): array
{
    $body = Http::body();
    if (!empty($body['website'])) throw new HttpError('Permintaan ditolak', 400);
    rate_limit('cancel', 5, 3600);
    $email = trim((string) ($body['email'] ?? ''));
    $reason = trim((string) ($body['reason'] ?? ''));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new HttpError('Email wajib diisi', 422);
    if (mb_strlen($reason) > 1000) $reason = mb_substr($reason, 0, 1000);

    $b = find_guest_booking($params['code'], $email, $ctx['beds24']);
    $pub = public_booking($b, $ctx['config']);
    if ($b['cancel_requested_at']) throw new HttpError('Pengajuan pembatalan untuk booking ini sudah kami terima.', 409);
    if (!$pub['can_request_cancel']) throw new HttpError('Booking ini tidak bisa diajukan pembatalan (sudah dibatalkan atau tanggal check-in sudah lewat). Hubungi kami via WhatsApp.', 409);

    Db::exec('UPDATE bookings SET cancel_requested_at = NOW(), cancel_reason = ? WHERE id = ?', [$reason ?: null, $b['id']]);
    $b['cancel_requested_at'] = date('Y-m-d H:i:s');

    $cfg = $ctx['config'];
    $policy = $pub['cancel_policy'];
    $freeLine = $policy['is_free_now'] === null ? '' : ($policy['is_free_now'] ? "Masih dalam periode pembatalan gratis (s/d {$policy['free_until']}).\n" : "Sudah lewat periode pembatalan gratis ({$policy['free_until']}).\n");
    Mailer::send($cfg, $cfg['mail']['admin_email'] ?? '', "[Pengajuan pembatalan] {$b['booking_code']} - {$b['property']}",
        "Tamu mengajukan pembatalan. Batalkan di Beds24 bila disetujui.\n\nKode booking : {$b['booking_code']}\nBeds24 ID    : " . ($b['beds24_booking_id'] ?: '-') .
        "\nProperti     : {$b['property']} / {$b['room']}\nTanggal      : {$b['check_in']} s/d {$b['check_out']}\nEmail tamu   : $email\n$freeLine\nAlasan: " . ($reason ?: '-') . "\n");
    if (($b['lang'] ?? 'id') === 'en') {
        Mailer::send($cfg, $email, "Cancellation request {$b['booking_code']} received - Canggu Loft Studio",
            "Hi {$b['guest_first_name']},\n\nWe have received your cancellation request for booking {$b['booking_code']} ({$b['property']}, {$b['check_in']} to {$b['check_out']}).\n" .
            "Our team will process it and get back to you. You can check the latest status at https://cangguloftstudio.com/cek-booking\n\n{$policy['text']}\n\nBest regards,\nCanggu Loft Studio");
    } else {
        Mailer::send($cfg, $email, "Pengajuan pembatalan {$b['booking_code']} diterima - Canggu Loft Studio",
            "Halo {$b['guest_first_name']},\n\nPengajuan pembatalan untuk booking {$b['booking_code']} ({$b['property']}, {$b['check_in']} s/d {$b['check_out']}) sudah kami terima.\n" .
            "Tim kami akan memprosesnya dan mengabari Anda. Status terbaru bisa dicek di https://cangguloftstudio.com/cek-booking\n\n{$policy['text']}\n\nSalam,\nCanggu Loft Studio");
    }

    return ['data' => public_booking($b, $cfg), 'message' => Lang::t('Pengajuan pembatalan terkirim. Tim kami akan memprosesnya dan mengabari Anda.')];
}

/** POST /contact */
function route_contact(array $_p, array $ctx): array
{
    $b = Http::body();
    if (!empty($b['website'])) throw new HttpError('Permintaan ditolak', 400);
    rate_limit('contact', 5, 3600);
    $name = trim((string) ($b['name'] ?? ''));
    $email = trim((string) ($b['email'] ?? ''));
    $msg = trim((string) ($b['message'] ?? ''));
    if (!$name || !filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($msg) < 5) {
        throw new HttpError('Nama, email, dan pesan wajib diisi', 422);
    }
    Db::exec('INSERT INTO contact_messages (name, email, phone, message) VALUES (?,?,?,?)',
        [$name, $email, trim((string) ($b['phone'] ?? '')) ?: null, $msg]);
    Mailer::send($ctx['config'], $ctx['config']['mail']['admin_email'] ?? '', "[Kontak website] $name", "$name <$email>\n\n$msg");
    return ['message' => Lang::t('Pesan terkirim. Kami akan membalas secepatnya.')];
}

/**
 * GET /calendar?property_id=1&from=2026-12-01&to=2027-01-31
 * Kalender ketersediaan per loft (hasil sinkron Beds24) untuk pilihan tanggal di website.
 * Kosong bila Beds24 belum disinkron / data sudah terlalu lama.
 */
function route_calendar(array $_p, array $ctx): array
{
    $propertyId = Http::int(Http::q('property_id'));
    if (!$propertyId) throw new HttpError('property_id wajib diisi', 422);
    $from = (string) Http::q('from', date('Y-m-d'));
    $to = (string) Http::q('to', date('Y-m-d', strtotime('+60 days')));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) throw new HttpError('Format tanggal harus YYYY-MM-DD', 422);
    if ($from < date('Y-m-d')) $from = date('Y-m-d');
    if (strtotime($to) - strtotime($from) > 120 * 86400) $to = date('Y-m-d', strtotime("$from +120 days"));

    $fresh = $ctx['beds24']->enabled() && Beds24Sync::calendarFresh($ctx['config']['beds24'] ?? []);
    if (!$fresh) return ['data' => [], 'fresh' => false];

    $rooms = Db::all('SELECT id FROM rooms WHERE property_id = ? AND is_active = 1 AND beds24_room_id IS NOT NULL', [$propertyId]);
    $out = [];
    foreach ($rooms as $r) {
        $rid = (int) $r['id'];
        $unsent = [];
        foreach (Db::all("SELECT check_in, check_out FROM bookings WHERE room_id = ? AND status <> 'cancelled' AND beds24_sync <> 'sent'
                          AND check_in <= ? AND check_out > ?", [$rid, $to, $from]) as $b) {
            for ($d = $b['check_in']; $d < $b['check_out']; $d = date('Y-m-d', strtotime("$d +1 day"))) $unsent[$d] = ($unsent[$d] ?? 0) + 1;
        }
        $days = [];
        foreach (Db::all('SELECT date, price, units, min_stay, closed FROM room_calendar WHERE room_id = ? AND date BETWEEN ? AND ? ORDER BY date', [$rid, $from, $to]) as $c) {
            $units = ($c['units'] === null ? 1 : (int) $c['units']) - ($unsent[$c['date']] ?? 0);
            $days[] = [
                'date' => $c['date'],
                'price' => $c['price'] === null ? null : (int) $c['price'],
                'available' => !(int) $c['closed'] && $units > 0 && (int) $c['price'] > 0,
                'min_stay' => (int) ($c['min_stay'] ?? 0),
            ];
        }
        $out[] = ['room_id' => $rid, 'days' => $days];
    }
    return ['data' => $out, 'fresh' => true];
}
