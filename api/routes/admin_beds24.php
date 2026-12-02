<?php
/**
 * Admin website → Sinkron Beds24 (khusus owner).
 *
 * Beds24 adalah PEMILIK daftar properti, tipe kamar, jumlah unit, dan kapasitas tamu.
 * Fitur ini menyalin data itu ke database website:
 *   - properti website diberi ID Beds24 (dicocokkan lewat nama yang sama persis)
 *   - kamar website yang belum punya ID Beds24 → DIPASANGKAN bila namanya sama, atau bila di properti itu
 *     tinggal satu kamar website & satu kamar Beds24 yang belum berpasangan (teks & foto kamar tetap)
 *   - tipe kamar Beds24 yang belum ada pasangannya → dibuat di website
 *   - jumlah unit & kapasitas tamu disamakan dengan Beds24
 *   - kamar website tanpa pasangan di Beds24 → dinonaktifkan (TIDAK dihapus)
 *   - "harga mulai dari" kamar & properti = harga per malam terendah di kalender Beds24
 *     (90 hari ke depan). Bila harga tidak terbaca, harga lama dibiarkan.
 * Yang tidak disentuh: foto, deskripsi ID/EN, fasilitas yang sudah ada, nama kamar yang sudah diubah staf.
 * Tidak ada yang ditulis ke Beds24 (hanya membaca: GET /properties, GET /inventory/rooms/calendar).
 *
 * GET  /admin/beds24/sync  → pratinjau perubahan (tidak mengubah apa pun)
 * POST /admin/beds24/sync  → terapkan perubahan
 */

/** Ambil data Beds24 + susun rencana perubahan */
function beds24_sync_plan(Beds24 $beds24): array
{
    if (!$beds24->enabled()) {
        throw new HttpError('Beds24 belum tersambung. Isi token di Admin → Beds24 → Ringkasan → Koneksi.', 400);
    }
    try {
        $remote = $beds24->properties();
    } catch (Throwable $e) {
        error_log('[beds24-sync] ' . $e->getMessage());
        throw new HttpError('Tidak bisa membaca data dari Beds24. Coba lagi beberapa saat lagi.', 502);
    }

    $local = Db::all('SELECT id, name, beds24_property_id, base_price, is_active FROM properties ORDER BY sort_order, id');
    $byB24 = []; $byName = []; $nameOf = [];
    foreach ($local as $p) {
        $nameOf[(int) $p['id']] = $p['name'];
        if ($p['beds24_property_id']) $byB24[(int) $p['beds24_property_id']] = $p;
        $byName[mb_strtolower(trim($p['name']))] = $p;
    }
    $rooms = Db::all('SELECT id, property_id, beds24_room_id, name, max_guests, quantity, base_price, is_active FROM rooms ORDER BY property_id, sort_order, id');
    $roomByB24 = [];
    foreach ($rooms as $r) if ($r['beds24_room_id']) $roomByB24[(int) $r['beds24_room_id']] = $r;

    $plan = ['properties' => [], 'rooms' => [], 'deactivate' => [], 'local_only' => [], 'changes' => 0,
             'prices' => ['from' => date('Y-m-d'), 'to' => date('Y-m-d', strtotime('+60 days')), 'mode' => 'today', 'found' => 0, 'failed' => []]];
    $linked = []; // local property id => beds24 property id
    $seenRooms = [];
    $pairedLocal = []; // local room id yang dipasangkan pada pratinjau ini

    foreach ($remote as $bp) {
        $bid = (int) ($bp['id'] ?? 0);
        $name = (string) ($bp['name'] ?? '');
        $lp = $byB24[$bid] ?? $byName[mb_strtolower(trim($name))] ?? null;
        if ($lp && $lp['beds24_property_id'] && (int) $lp['beds24_property_id'] !== $bid) $lp = null; // nama sama tapi sudah dipetakan ke ID lain
        $action = !$lp ? 'missing' : ((int) $lp['beds24_property_id'] === $bid ? 'ok' : 'link');
        $pItem = ['beds24_property_id' => $bid, 'name' => $name, 'local_id' => $lp ? (int) $lp['id'] : null, 'local_name' => $lp['name'] ?? null, 'action' => $action, 'changes' => []];
        if (!$lp) { $plan['properties'][] = $pItem; continue; }
        $linked[(int) $lp['id']] = $bid;

        // harga per malam terendah dari kalender Beds24 (tidak menghentikan sinkron bila gagal)
        $prices = [];
        try {
            $prices = array_map(fn($x) => $x['price'], $beds24->calendarTodayPrices($bid, $plan['prices']['from'], $plan['prices']['to']));
        } catch (Throwable $e) {
            error_log('[beds24-sync] kalender ' . $bid . ': ' . $e->getMessage());
            $plan['prices']['failed'][] = $name;
        }
        $roomPrices = [];

        // pasangkan kamar website yang belum punya ID Beds24 (nama sama, atau sisa satu lawan satu)
        $freeLocal = array_values(array_filter($rooms, fn($r) => (int) $r['property_id'] === (int) $lp['id'] && !$r['beds24_room_id']));
        $freeRemote = array_values(array_filter($bp['roomTypes'] ?? [], fn($rt) => !isset($roomByB24[(int) ($rt['id'] ?? 0)])));
        $pair = []; // beds24 room id => local room row
        foreach ($freeRemote as $rt) {
            foreach ($freeLocal as $k => $r) {
                if (mb_strtolower(trim($r['name'])) === mb_strtolower(trim((string) ($rt['name'] ?? '')))) { $pair[(int) $rt['id']] = $r; unset($freeLocal[$k]); break; }
            }
        }
        $leftRemote = array_values(array_filter($freeRemote, fn($rt) => !isset($pair[(int) $rt['id']])));
        $freeLocal = array_values($freeLocal);
        if (count($leftRemote) === 1 && count($freeLocal) === 1) $pair[(int) $leftRemote[0]['id']] = $freeLocal[0];

        foreach ($bp['roomTypes'] ?? [] as $i => $rt) {
            $rid = (int) ($rt['id'] ?? 0);
            if (!$rid) continue;
            $seenRooms[$rid] = true;
            $qty = max(0, min(255, (int) ($rt['qty'] ?? 1)));
            $max = max(1, min(255, (int) ($rt['maxPeople'] ?? 0) ?: (int) ($rt['maxAdult'] ?? 2)));
            $lr = $roomByB24[$rid] ?? null;
            $paired = !$lr && isset($pair[$rid]);
            if ($paired) { $lr = $pair[$rid]; $pairedLocal[(int) $lr['id']] = true; }
            $price = $prices[$rid] ?? null;
            if ($price) { $roomPrices[] = $price; $plan['prices']['found']++; }
            $item = ['beds24_room_id' => $rid, 'beds24_property_id' => $bid, 'property' => $lp['name'], 'local_property_id' => (int) $lp['id'],
                     'name' => (string) ($rt['name'] ?? "Kamar $rid"), 'quantity' => $qty, 'max_guests' => $max,
                     'price' => $price, 'min_price' => (int) round((float) ($rt['minPrice'] ?? 0)), 'sort' => $i + 1, 'changes' => []];
            if (!$lr) {
                $item['action'] = 'create';
                $plan['changes']++;
            } else {
                $item['local_room_id'] = (int) $lr['id'];
                $item['local_name'] = $lr['name'];
                if ((int) $lr['quantity'] !== $qty) $item['changes']['quantity'] = [(int) $lr['quantity'], $qty];
                if ((int) $lr['max_guests'] !== $max) $item['changes']['max_guests'] = [(int) $lr['max_guests'], $max];
                if (!(int) $lr['is_active']) $item['changes']['is_active'] = [0, 1];
                if ((int) $lr['property_id'] !== (int) $lp['id']) $item['changes']['property_id'] = [(int) $lr['property_id'], (int) $lp['id']];
                if ($price && (int) $lr['base_price'] !== $price) $item['changes']['base_price'] = [(int) $lr['base_price'], $price];
                if ($paired) $item['changes']['beds24_room_id'] = [null, $rid];
                $item['action'] = $paired ? 'pair' : ($item['changes'] ? 'update' : 'ok');
                if ($item['changes']) $plan['changes']++;
            }
            $plan['rooms'][] = $item;
        }

        // harga mulai properti = harga kamar termurah di Beds24
        if ($roomPrices && (int) $lp['base_price'] !== min($roomPrices)) {
            $pItem['changes']['base_price'] = [(int) $lp['base_price'], min($roomPrices)];
            if ($action === 'ok') $pItem['action'] = 'update';
        }
        if ($pItem['action'] !== 'ok') $plan['changes']++;
        $plan['properties'][] = $pItem;
    }

    // kamar website aktif di properti yang tersambung, tapi tidak ada di Beds24 → dinonaktifkan
    foreach ($rooms as $r) {
        if (!(int) $r['is_active'] || !isset($linked[(int) $r['property_id']])) continue;
        if ($r['beds24_room_id'] && isset($seenRooms[(int) $r['beds24_room_id']])) continue;
        if (isset($pairedLocal[(int) $r['id']])) continue;
        $plan['deactivate'][] = ['local_room_id' => (int) $r['id'], 'name' => $r['name'], 'local_property_id' => (int) $r['property_id'],
                                 'property' => $nameOf[(int) $r['property_id']] ?? '',
                                 'beds24_room_id' => $r['beds24_room_id'] ? (int) $r['beds24_room_id'] : null];
        $plan['changes']++;
    }

    // properti website yang tidak punya pasangan di Beds24 (info saja, tidak diubah)
    foreach ($local as $p) {
        if (!isset($linked[(int) $p['id']])) {
            $plan['local_only'][] = ['local_id' => (int) $p['id'], 'name' => $p['name'], 'is_active' => (bool) $p['is_active']];
        }
    }
    return $plan;
}

/** GET /admin/beds24/sync */
function route_admin_beds24_sync_preview(array $_p, array $ctx): array
{
    Auth::require('owner');
    return ['data' => beds24_sync_plan($ctx['beds24'])];
}

/** POST /admin/beds24/sync */
function route_admin_beds24_sync_apply(array $_p, array $ctx): array
{
    $u = Auth::require('owner');
    $plan = beds24_sync_plan($ctx['beds24']);
    $done = ['linked' => 0, 'paired' => 0, 'created' => 0, 'updated' => 0, 'deactivated' => 0, 'prices' => 0];

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        foreach ($plan['properties'] as $p) {
            if ($p['action'] === 'link') {
                Db::exec('UPDATE properties SET beds24_property_id = ? WHERE id = ?', [$p['beds24_property_id'], $p['local_id']]);
                $done['linked']++;
            }
            if (isset($p['changes']['base_price'])) {
                Db::exec('UPDATE properties SET base_price = ? WHERE id = ?', [$p['changes']['base_price'][1], $p['local_id']]);
                $done['prices']++;
            }
        }

        foreach ($plan['rooms'] as $r) {
            if ($r['action'] === 'create') {
                $prop = Db::one('SELECT base_price FROM properties WHERE id = ?', [$r['local_property_id']]);
                $price = $r['price'] ?: ($r['min_price'] > 0 ? $r['min_price'] : (int) ($prop['base_price'] ?? 0));
                Db::exec('INSERT INTO rooms (property_id, beds24_room_id, name, max_guests, quantity, base_price, is_active, sort_order) VALUES (?,?,?,?,?,?,1,?)',
                    [$r['local_property_id'], $r['beds24_room_id'], mb_substr($r['name'], 0, 150), $r['max_guests'], $r['quantity'], $price, $r['sort']]);
                $newId = Db::lastId();
                // fasilitas awal: salin dari kamar lain di properti yang sama (staf bisa mengubahnya di admin)
                $src = Db::one('SELECT ra.room_id FROM room_amenities ra JOIN rooms x ON x.id = ra.room_id WHERE x.property_id = ? AND x.id <> ? LIMIT 1', [$r['local_property_id'], $newId]);
                if ($src) Db::exec('INSERT IGNORE INTO room_amenities (room_id, amenity_id) SELECT ?, amenity_id FROM room_amenities WHERE room_id = ?', [$newId, $src['room_id']]);
                $done['created']++;
            } elseif ($r['action'] === 'update' || $r['action'] === 'pair') {
                if ($r['action'] === 'pair') $done['paired']++; else $done['updated']++;
                $sets = []; $vals = [];
                foreach ($r['changes'] as $col => [, $new]) { $sets[] = "`$col` = ?"; $vals[] = $new; }
                Db::exec('UPDATE rooms SET ' . implode(', ', $sets) . ' WHERE id = ?', [...$vals, $r['local_room_id']]);
            }
        }

        foreach ($plan['deactivate'] as $d) {
            Db::exec('UPDATE rooms SET is_active = 0 WHERE id = ?', [$d['local_room_id']]);
            $done['deactivated']++;
        }

        // kapasitas properti = kapasitas kamar aktif terbesar (dipakai filter jumlah tamu)
        foreach (array_unique(array_column($plan['rooms'], 'local_property_id')) as $pid) {
            Db::exec('UPDATE properties p SET max_guests = (SELECT COALESCE(MAX(max_guests), p.max_guests) FROM rooms WHERE property_id = p.id AND is_active = 1) WHERE p.id = ?', [$pid]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    Auth::audit($u, 'beds24.sync', 'property', null, $done);
    return ['ok' => true, 'done' => $done];
}

// =====================================================================
// Admin → Beds24: ringkasan, harga & kalender (Beds24 → website), booking (website → Beds24)
// =====================================================================

/** Info koneksi Beds24 tanpa membocorkan token */
function beds24_conn_info(array $config): array
{
    $b = $config['beds24'] ?? [];
    $set = Settings::load();
    $token = (string) ($b['refresh_token'] ?? '');
    return [
        'enabled'         => !empty($b['enabled']),
        'has_token'       => $token !== '',
        // hanya 4 karakter terakhir yang ditampilkan
        'token_hint'      => $token !== '' ? '••••' . substr($token, -4) : null,
        'token_source'    => $token === '' ? null : (!empty($set['beds24_refresh_token']) ? 'admin' : 'config'),
        'connected_at'    => $set['beds24_connected_at'] ?? null,
        'booking_enabled' => (bool) ($config['booking_enabled'] ?? false),
        'booking_status'  => $b['booking_status'] ?? 'request',
        'calendar_max_age_hours' => (float) ($b['calendar_max_age_hours'] ?? 12),
    ];
}

/** GET /admin/beds24/overview */
function route_admin_beds24_overview(array $_p, array $ctx): array
{
    Auth::require('owner');
    $rooms = Db::all(
        "SELECT r.id, r.name, r.beds24_room_id, r.base_price, r.quantity, r.is_active, p.name AS property, p.beds24_property_id,
                (SELECT MIN(date) FROM room_calendar c WHERE c.room_id = r.id AND c.date >= CURDATE()) AS cal_from,
                (SELECT MAX(date) FROM room_calendar c WHERE c.room_id = r.id) AS cal_to,
                (SELECT MAX(synced_at) FROM room_calendar c WHERE c.room_id = r.id) AS synced_at,
                (SELECT price FROM room_calendar c WHERE c.room_id = r.id AND c.date = CURDATE()) AS price_today,
                (SELECT units FROM room_calendar c WHERE c.room_id = r.id AND c.date = CURDATE()) AS units_today,
                (SELECT COUNT(*) FROM room_calendar c WHERE c.room_id = r.id AND c.date BETWEEN CURDATE() AND CURDATE() + INTERVAL 29 DAY
                    AND c.closed = 0 AND COALESCE(c.units, 1) > 0 AND c.price > 0) AS open_30
         FROM rooms r JOIN properties p ON p.id = r.property_id
         WHERE r.is_active = 1 ORDER BY p.sort_order, r.sort_order, r.id");
    foreach ($rooms as &$r) {
        foreach (['id', 'beds24_room_id', 'base_price', 'quantity', 'beds24_property_id', 'price_today', 'units_today', 'open_30'] as $k) {
            $r[$k] = $r[$k] === null ? null : (int) $r[$k];
        }
    }
    $counts = ['pending' => 0, 'failed' => 0, 'sent' => 0, 'skipped' => 0];
    foreach (Db::all("SELECT beds24_sync s, COUNT(*) n FROM bookings WHERE status <> 'cancelled' GROUP BY beds24_sync") as $c) $counts[$c['s']] = (int) $c['n'];
    $todo = Db::one("SELECT COUNT(*) n FROM bookings WHERE beds24_sync IN ('pending','failed','skipped') AND beds24_booking_id IS NULL
                     AND status <> 'cancelled' AND check_out >= CURDATE()");
    $log = Db::all('SELECT id, type, ok, summary, user_name, created_at FROM beds24_sync_log ORDER BY id DESC LIMIT 15');
    foreach ($log as &$l) { $l['ok'] = (bool) $l['ok']; $l['summary'] = json_decode((string) $l['summary'], true); }

    return ['data' => [
        'connection'     => beds24_conn_info($ctx['config']),
        'last_calendar'  => Beds24Sync::lastCalendarSync(),
        'calendar_fresh' => Beds24Sync::calendarFresh($ctx['config']['beds24'] ?? []),
        'rooms'          => $rooms,
        'bookings'       => $counts + ['todo' => (int) ($todo['n'] ?? 0)],
        'log'            => $log,
    ]];
}

/** POST /admin/beds24/test — cek token & baca daftar properti Beds24 */
function route_admin_beds24_test(array $_p, array $ctx): array
{
    Auth::require('owner');
    if (!$ctx['beds24']->enabled()) throw new HttpError('Beds24 belum tersambung. Isi token di Admin → Beds24 → Ringkasan → Koneksi.', 400);
    try {
        $props = $ctx['beds24']->properties();
    } catch (Throwable $e) {
        error_log('[beds24-test] ' . $e->getMessage());
        throw new HttpError('Beds24 menjawab dengan error: ' . mb_substr($e->getMessage(), 0, 220), 502);
    }
    return ['ok' => true, 'properties' => array_map(fn($p) => [
        'id' => (int) ($p['id'] ?? 0), 'name' => $p['name'] ?? '',
        'rooms' => array_map(fn($r) => ['id' => (int) ($r['id'] ?? 0), 'name' => $r['name'] ?? '', 'qty' => (int) ($r['qty'] ?? 0)], $p['roomTypes'] ?? []),
    ], $props)];
}

/** POST /admin/beds24/calendar/sync {days} — ambil harga & kalender dari Beds24 */
function route_admin_beds24_calendar_sync(array $_p, array $ctx): array
{
    $u = Auth::require('owner');
    $days = (int) (Http::body()['days'] ?? 365);
    $sum = Beds24Sync::syncCalendar($ctx['beds24'], $days, $u);
    Auth::audit($u, 'beds24.calendar', 'room', null, ['rooms' => $sum['rooms'], 'days' => $sum['days'], 'to' => $sum['to']]);
    return ['ok' => true, 'done' => $sum];
}

/** GET /admin/beds24/calendar?month=2026-12 — kalender per loft untuk satu bulan */
function route_admin_beds24_calendar(array $_p, array $ctx): array
{
    Auth::require('editor');
    $month = (string) Http::q('month', date('Y-m'));
    if (!preg_match('/^\d{4}-\d{2}$/', $month)) throw new HttpError('Format bulan harus YYYY-MM', 422);
    $from = $month . '-01';
    $to = date('Y-m-t', strtotime($from));
    $rooms = Db::all('SELECT r.id, r.name, r.beds24_room_id, r.quantity FROM rooms r JOIN properties p ON p.id = r.property_id
                      WHERE r.is_active = 1 ORDER BY p.sort_order, r.sort_order, r.id');
    $cal = Db::all('SELECT room_id, date, price, units, min_stay, closed FROM room_calendar WHERE date BETWEEN ? AND ?', [$from, $to]);
    $bk = Db::all("SELECT id, room_id, booking_code, guest_first_name, check_in, check_out, beds24_sync FROM bookings
                   WHERE status <> 'cancelled' AND check_in <= ? AND check_out > ?", [$to, $from]);
    $by = [];
    foreach ($cal as $c) {
        $by[(int) $c['room_id']][$c['date']] = [
            'price' => $c['price'] === null ? null : (int) $c['price'],
            'units' => $c['units'] === null ? null : (int) $c['units'],
            'min_stay' => $c['min_stay'] === null ? null : (int) $c['min_stay'],
            'closed' => (bool) $c['closed'],
        ];
    }
    $web = [];
    foreach ($bk as $b) {
        for ($d = max($b['check_in'], $from); $d < $b['check_out'] && $d <= $to; $d = date('Y-m-d', strtotime("$d +1 day"))) {
            $web[(int) $b['room_id']][$d][] = ['code' => $b['booking_code'], 'guest' => $b['guest_first_name'], 'sync' => $b['beds24_sync']];
        }
    }
    return ['data' => [
        'month' => $month, 'from' => $from, 'to' => $to,
        'rooms' => array_map(fn($r) => [
            'id' => (int) $r['id'], 'name' => $r['name'], 'beds24_room_id' => $r['beds24_room_id'] ? (int) $r['beds24_room_id'] : null,
            'quantity' => (int) $r['quantity'], 'days' => $by[(int) $r['id']] ?? (object) [], 'web' => $web[(int) $r['id']] ?? (object) [],
        ], $rooms),
    ]];
}

/** GET /admin/beds24/bookings?filter=todo|sent|failed|all */
function route_admin_beds24_bookings(array $_p, array $ctx): array
{
    Auth::require('editor');
    $filter = (string) Http::q('filter', 'todo');
    $where = match ($filter) {
        'sent'   => "b.beds24_sync = 'sent'",
        'failed' => "b.beds24_sync = 'failed'",
        'all'    => '1=1',
        default  => "b.beds24_sync IN ('pending','failed','skipped') AND b.beds24_booking_id IS NULL AND b.status <> 'cancelled' AND b.check_out >= CURDATE()",
    };
    $rows = Db::all("SELECT b.id, b.booking_code, b.guest_first_name, b.guest_last_name, b.guest_email, b.check_in, b.check_out, b.nights,
                            b.adults, b.children, b.total, b.status, b.beds24_sync, b.beds24_booking_id, b.beds24_response, b.created_at,
                            r.name AS room, r.beds24_room_id
                     FROM bookings b JOIN rooms r ON r.id = b.room_id WHERE $where ORDER BY b.id DESC LIMIT 200");
    foreach ($rows as &$r) {
        foreach (['id', 'nights', 'adults', 'children', 'total', 'beds24_booking_id', 'beds24_room_id'] as $k) $r[$k] = $r[$k] === null ? null : (int) $r[$k];
        $r['can_send'] = $r['beds24_booking_id'] === null && $r['beds24_sync'] !== 'sent' && $r['status'] !== 'cancelled';
    }
    return ['data' => $rows];
}

/** POST /admin/beds24/bookings/send {id?} — kirim satu booking, atau semua yang belum terkirim */
function route_admin_beds24_bookings_send(array $_p, array $ctx): array
{
    $u = Auth::require('owner');
    $id = (int) (Http::body()['id'] ?? 0);
    $sum = Beds24Sync::pushBookings($ctx['beds24'], $id ?: null, 50, $u);
    Auth::audit($u, 'beds24.bookings', 'booking', $id ?: null, ['sent' => $sum['sent'], 'failed' => $sum['failed']]);
    return ['ok' => true, 'done' => $sum];
}

// =====================================================================
// Admin → Beds24 → Koneksi: isi token dari website (tanpa mengedit config.php)
// =====================================================================

/** GET /admin/beds24/credentials */
function route_admin_beds24_credentials(array $_p, array $ctx): array
{
    Auth::require('owner');
    return ['data' => beds24_conn_info($ctx['config'])];
}

/**
 * POST /admin/beds24/credentials {invite_code} atau {refresh_token}
 * Invite code ditukar jadi refresh token, lalu token dicek ke Beds24 sebelum disimpan.
 * Token disimpan di api/storage/settings.php dan Beds24 langsung diaktifkan.
 */
function route_admin_beds24_credentials_save(array $_p, array $ctx): array
{
    $u = Auth::require('owner');
    rate_limit('beds24-cred', 10, 900);
    $b = Http::body();
    $invite = trim((string) ($b['invite_code'] ?? ''));
    $refresh = trim((string) ($b['refresh_token'] ?? ''));
    if ($invite === '' && $refresh === '') throw new HttpError('Isi invite code atau refresh token.', 422);
    if (strlen($invite . $refresh) > 2000) throw new HttpError('Kode terlalu panjang. Periksa lagi yang ditempel.', 422);

    $cfg = ($ctx['config']['beds24'] ?? []) + ['base_url' => 'https://beds24.com/api/v2', 'timeout' => 15];
    $cfg['enabled'] = true;

    if ($invite !== '') {
        try {
            $refresh = (new Beds24($cfg + ['refresh_token' => 'x']))->exchangeInviteCode($invite);
        } catch (Throwable $e) {
            $msg = $e->getMessage();
            error_log('[beds24-setup] ' . $msg);
            // bedakan: server hosting tidak bisa menghubungi Beds24 vs kode memang ditolak Beds24
            if (str_contains($msg, 'tidak bisa dihubungi')) {
                throw new HttpError('Server website tidak bisa menghubungi Beds24 (' . substr($msg, strpos($msg, ':') + 2, 160) . '). Kode invite belum terpakai, jadi bisa dicoba lagi. Kalau terus gagal, minta hosting membuka koneksi keluar ke beds24.com (port 443).', 502);
            }
            $detail = $e instanceof Beds24AuthError ? 'kode tidak valid, sudah dipakai, atau kedaluwarsa' : substr($msg, 0, 200);
            throw new HttpError('Invite code ditolak Beds24 (' . $detail . '). Invite code hanya bisa dipakai sekali, termasuk kalau sudah pernah dipakai di komputer (Laragon). Buat kode baru di Beds24 (Settings → Marketplace → API → Generate invite code), lalu langsung tempel di sini.', 422);
        }
    }

    // cek token ke Beds24 dulu, baru disimpan
    Beds24::clearCache();
    try {
        (new Beds24(['refresh_token' => $refresh] + $cfg))->verify();
    } catch (Throwable $e) {
        Beds24::clearCache();
        error_log('[beds24-verify] ' . $e->getMessage());
        $net = str_contains($e->getMessage(), 'tidak bisa dihubungi');
        throw new HttpError($net
            ? 'Server tidak bisa menghubungi Beds24: ' . mb_substr($e->getMessage(), 0, 160) . '. Periksa koneksi internet / ekstensi curl & SSL PHP.'
            : 'Refresh token tidak valid atau sudah dicabut di Beds24. Buat invite code baru lalu coba lagi.', $net ? 502 : 422);
    }

    Settings::save(['beds24_refresh_token' => $refresh, 'beds24_enabled' => true, 'beds24_connected_at' => date('Y-m-d H:i:s')]);
    Auth::audit($u, 'beds24.connect', 'settings', null, ['via' => $invite !== '' ? 'invite_code' : 'refresh_token', 'token' => '••••' . substr($refresh, -4)]);

    return ['ok' => true, 'data' => beds24_conn_info(Settings::apply($ctx['config']))];
}

/** POST /admin/beds24/credentials/delete — hapus token yang diisi dari admin & matikan Beds24 */
function route_admin_beds24_credentials_delete(array $_p, array $ctx): array
{
    $u = Auth::require('owner');
    Settings::save(['beds24_refresh_token' => null, 'beds24_connected_at' => null, 'beds24_enabled' => false]);
    Beds24::clearCache();
    Auth::audit($u, 'beds24.disconnect', 'settings');
    // config dibaca ulang tanpa token admin (token di config.php, kalau ada, tetap tersimpan di file itu)
    $fresh = Settings::apply(require __DIR__ . '/../config.php');
    return ['ok' => true, 'data' => beds24_conn_info($fresh)];
}

/** POST /admin/beds24/switches {beds24_enabled?, booking_enabled?} */
function route_admin_beds24_switches(array $_p, array $ctx): array
{
    $u = Auth::require('owner');
    $b = Http::body();
    $changes = [];
    if (array_key_exists('beds24_enabled', $b)) {
        $on = (bool) $b['beds24_enabled'];
        if ($on && empty($ctx['config']['beds24']['refresh_token'])) throw new HttpError('Isi token Beds24 dulu sebelum mengaktifkan.', 422);
        $changes['beds24_enabled'] = $on;
    }
    if (array_key_exists('booking_enabled', $b)) $changes['booking_enabled'] = (bool) $b['booking_enabled'];
    if (!$changes) throw new HttpError('Tidak ada yang diubah.', 422);
    Settings::save($changes);
    Beds24::clearCache();
    Auth::audit($u, 'beds24.switches', 'settings', null, $changes);
    return ['ok' => true, 'data' => beds24_conn_info(Settings::apply($ctx['config']))];
}

// =====================================================================
// Penyesuaian otomatis setelah token disimpan (khusus website 1 properti)
//   1. pasangkan properti website ↔ properti Beds24
//   2. pasangkan tiap room ↔ room Beds24 (ID lama → nama → jumlah kamar tidur → kapasitas → urutan)
//   3. samakan jumlah unit & kapasitas dari Beds24
//   4. ambil harga & kalender
// TIDAK membuat room baru dan TIDAK menonaktifkan room. Kalau ragu, admin memilih sendiri.
// =====================================================================

/** "One Bedroom Loft" / "1BR Loft" / "1 Bed" → 1; tidak ketemu → null */
function b24_bedrooms(string $name): ?int
{
    $n = strtolower($name);
    $n = strtr($n, ['one' => '1', 'single' => '1', 'two' => '2', 'double bedroom' => '2 bedroom', 'three' => '3', 'four' => '4']);
    if (preg_match('/(\d)\s*-?\s*(br\b|bed|bdr|kamar|k\.?t)/', $n, $m)) return (int) $m[1];
    if (str_contains($n, 'studio')) return 0;
    return null;
}

function b24_norm(string $s): string
{
    return preg_replace('/[^a-z0-9]/', '', strtolower(strtr(strtolower($s), ['one' => '1', 'two' => '2', 'bedroom' => 'br', 'bedrooms' => 'br'])));
}

/**
 * Cari pasangan otomatis. Return ['property' => remote|null, 'pairs' => [localRoomId => remoteRoom], 'unpaired' => [localRoomId]]
 * $manual = ['property_id' => int, 'rooms' => [localRoomId => beds24RoomId]] (dari pilihan admin)
 */
function b24_auto_match(array $local, array $rooms, array $remote, array $manual = []): array
{
    // --- properti
    $prop = null;
    $byId = [];
    foreach ($remote as $bp) $byId[(int) ($bp['id'] ?? 0)] = $bp;
    if (!empty($manual['property_id'])) $prop = $byId[(int) $manual['property_id']] ?? null;
    if (!$prop && $local['beds24_property_id']) $prop = $byId[(int) $local['beds24_property_id']] ?? null;
    if (!$prop) foreach ($remote as $bp) if (b24_norm($bp['name'] ?? '') === b24_norm($local['name'])) { $prop = $bp; break; }
    if (!$prop) {
        $like = array_values(array_filter($remote, fn($bp) => str_contains(b24_norm($bp['name'] ?? ''), 'loft') || str_contains(b24_norm($bp['name'] ?? ''), b24_norm($local['name']))));
        if (count($like) === 1) $prop = $like[0];
    }
    if (!$prop && count($remote) === 1) $prop = $remote[0];
    if (!$prop) return ['property' => null, 'pairs' => [], 'unpaired' => array_map(fn($r) => (int) $r['id'], $rooms)];

    // --- room
    $free = [];
    foreach ($prop['roomTypes'] ?? [] as $rt) if (!empty($rt['id'])) $free[(int) $rt['id']] = $rt;
    $pairs = [];
    $todo = [];
    foreach ($rooms as $r) {
        $rid = (int) $r['id'];
        $want = (int) ($manual['rooms'][$rid] ?? $manual['rooms'][(string) $rid] ?? 0) ?: (int) $r['beds24_room_id'];
        if ($want && isset($free[$want])) { $pairs[$rid] = $free[$want]; unset($free[$want]); }
        else $todo[$rid] = $r;
    }
    $rules = [
        fn($r, $rt) => b24_norm($r['name']) === b24_norm($rt['name'] ?? ''),
        fn($r, $rt) => b24_bedrooms($r['name']) !== null && b24_bedrooms($r['name']) === b24_bedrooms($rt['name'] ?? ''),
        fn($r, $rt) => (int) $r['max_guests'] === (int) ($rt['maxPeople'] ?? 0),
    ];
    foreach ($rules as $rule) {
        foreach ($todo as $rid => $r) {
            $hits = array_filter($free, fn($rt) => $rule($r, $rt));
            // hanya dipasangkan bila tepat satu calon, dan calon itu juga hanya cocok untuk room ini
            if (count($hits) !== 1) continue;
            $rt = reset($hits);
            $rivals = array_filter($todo, fn($o) => $rule($o, $rt));
            if (count($rivals) !== 1) continue;
            $pairs[$rid] = $rt; unset($free[(int) $rt['id']], $todo[$rid]);
        }
    }
    if (count($todo) === 1 && count($free) === 1) { $pairs[array_key_first($todo)] = reset($free); $todo = []; }
    return ['property' => $prop, 'pairs' => $pairs, 'unpaired' => array_keys($todo)];
}

/** POST /admin/beds24/auto-setup {property_id?, rooms?: {localRoomId: beds24RoomId}} */
function route_admin_beds24_auto_setup(array $_p, array $ctx): array
{
    $u = Auth::require('owner');
    $beds24 = $ctx['beds24'];
    if (!$beds24->enabled()) throw new HttpError('Beds24 belum tersambung. Isi token dulu.', 400);
    $manual = Http::body();
    try {
        $remote = $beds24->properties();
    } catch (Throwable $e) {
        error_log('[beds24-auto] ' . $e->getMessage());
        throw new HttpError('Beds24 menjawab dengan error: ' . mb_substr($e->getMessage(), 0, 220), 502);
    }
    if (!$remote) {
        throw new HttpError('Token benar, tapi Beds24 tidak memberikan satu properti pun. Buat invite code baru dengan izin properties → READ dan akses ke properti Canggu Loft Studio, lalu klik Ganti token.', 422);
    }

    $local = Db::one('SELECT id, name, beds24_property_id FROM properties WHERE is_active = 1 ORDER BY sort_order, id LIMIT 1');
    if (!$local) throw new HttpError('Belum ada properti di database.', 400);
    $rooms = Db::all('SELECT id, name, max_guests, quantity, beds24_room_id FROM rooms WHERE property_id = ? AND is_active = 1 ORDER BY sort_order, id', [$local['id']]);
    $m = b24_auto_match($local, $rooms, $remote, $manual);

    $choices = [
        'properties' => array_map(fn($bp) => ['id' => (int) $bp['id'], 'name' => $bp['name'] ?? '',
            'rooms' => array_map(fn($rt) => ['id' => (int) $rt['id'], 'name' => $rt['name'] ?? '', 'qty' => (int) ($rt['qty'] ?? 0), 'max' => (int) ($rt['maxPeople'] ?? 0)], $bp['roomTypes'] ?? [])], $remote),
        'local_rooms' => array_map(fn($r) => ['id' => (int) $r['id'], 'name' => $r['name']], $rooms),
        'property_id' => $m['property'] ? (int) $m['property']['id'] : null,
        'pairs' => array_map(fn($rt) => (int) $rt['id'], $m['pairs']),
    ];
    if (!$m['property'] || $m['unpaired']) {
        return ['ok' => false, 'needs_choice' => true, 'choices' => $choices,
                'message' => !$m['property'] ? 'Ada beberapa properti di Beds24. Pilih mana yang Canggu Loft Studio.' : 'Beberapa room belum bisa dipasangkan otomatis. Pilih pasangannya.'];
    }

    // simpan pasangan (tanpa membuat / menonaktifkan room)
    $bid = (int) $m['property']['id'];
    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        // ID yang sama tidak boleh dipakai dua room
        if ($m['pairs']) {
            Db::exec('UPDATE rooms SET beds24_room_id = NULL WHERE property_id = ? AND beds24_room_id IN (' . implode(',', array_map(fn($rt) => (int) $rt['id'], $m['pairs'])) . ')', [$local['id']]);
        }
        Db::exec('UPDATE properties SET beds24_property_id = ? WHERE id = ?', [$bid, $local['id']]);
        $linked = [];
        foreach ($m['pairs'] as $rid => $rt) {
            $qty = max(0, min(255, (int) ($rt['qty'] ?? 1)));
            $max = max(1, min(255, (int) ($rt['maxPeople'] ?? 0) ?: (int) ($rt['maxAdult'] ?? 0) ?: 2));
            Db::exec('UPDATE rooms SET beds24_room_id = ?, quantity = ?, max_guests = ? WHERE id = ?', [(int) $rt['id'], $qty, $max, $rid]);
            $linked[] = ['room_id' => $rid, 'beds24_room_id' => (int) $rt['id'], 'beds24_name' => $rt['name'] ?? '', 'quantity' => $qty, 'max_guests' => $max];
        }
        Db::exec('UPDATE properties p SET max_guests = (SELECT COALESCE(MAX(max_guests), p.max_guests) FROM rooms WHERE property_id = p.id AND is_active = 1) WHERE p.id = ?', [$local['id']]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    Beds24Sync::log('rooms', true, ['property' => $m['property']['name'] ?? '', 'rooms' => count($linked)], $u);
    Auth::audit($u, 'beds24.auto_setup', 'property', (int) $local['id'], ['beds24_property_id' => $bid, 'rooms' => $linked]);

    // langsung ambil harga & kalender
    $cal = null; $calError = null;
    try {
        $cal = Beds24Sync::syncCalendar($beds24, (int) ($ctx['config']['beds24']['calendar_days'] ?? 365), $u);
    } catch (Throwable $e) {
        $calError = $e instanceof HttpError ? $e->getMessage() : 'Gagal mengambil kalender: ' . mb_substr($e->getMessage(), 0, 200);
        Beds24Sync::log('calendar', false, ['error' => mb_substr($calError, 0, 300)], $u);
    }
    // booking website yang belum masuk Beds24 langsung dikirim
    $sent = null;
    try { $sent = Beds24Sync::pushBookings($beds24, null, 50, $u); unset($sent['items']); }
    catch (Throwable $e) { error_log('[beds24-auto] booking: ' . $e->getMessage()); }
    return ['ok' => true, 'property' => ['id' => $bid, 'name' => $m['property']['name'] ?? ''], 'rooms' => $linked, 'calendar' => $cal, 'calendar_error' => $calError, 'bookings' => $sent];
}

// =====================================================================
// Kolom harga Beds24 yang dipakai website
// Beds24 punya beberapa baris harga per kamar (Prices → Daily Prices), mis. "OTA Price" (price1)
// dan "Website Price". Website memakai satu kolom yang dipilih di sini.
// =====================================================================

/** GET /admin/beds24/price-fields — semua kolom harga yang terisi hari ini per room */
function route_admin_beds24_price_fields(array $_p, array $ctx): array
{
    Auth::require('owner');
    $b24 = $ctx['beds24'];
    if (!$b24->enabled()) throw new HttpError('Beds24 belum aktif. Isi token dulu.', 422);
    $date = date('Y-m-d');
    $rooms = [];
    $fields = [];
    foreach (Db::all('SELECT id, beds24_property_id FROM properties WHERE beds24_property_id IS NOT NULL AND is_active = 1') as $p) {
        $cols = $b24->priceColumns((int) $p['beds24_property_id'], $date);
        foreach (Db::all('SELECT id, name, beds24_room_id FROM rooms WHERE property_id = ? AND is_active = 1 AND beds24_room_id IS NOT NULL ORDER BY sort_order, id', [$p['id']]) as $r) {
            $c = $cols[(int) $r['beds24_room_id']] ?? [];
            $rooms[] = ['id' => (int) $r['id'], 'name' => $r['name'], 'columns' => $c];
            foreach (array_keys($c) as $f) $fields[$f] = true;
        }
    }
    $fields = array_keys($fields);
    usort($fields, fn($a, $b) => (int) substr($a, 5) <=> (int) substr($b, 5));
    return ['data' => ['date' => $date, 'field' => $b24->priceField(), 'fields' => $fields, 'rooms' => $rooms]];
}

/** POST /admin/beds24/price-field {field: "price2"} — simpan pilihan lalu ambil ulang harga & kalender */
function route_admin_beds24_price_field_save(array $_p, array $ctx): array
{
    $u = Auth::require('owner');
    $field = (string) (Http::body()['field'] ?? '');
    if (!preg_match('/^price([1-9]|1[0-6])$/', $field)) throw new HttpError('Kolom harga tidak dikenal.', 422);
    Settings::save(['beds24_price_field' => $field === 'price1' ? null : $field]);
    Beds24::clearCache();
    $cfg = Settings::apply($ctx['config']);
    $b24 = new Beds24($cfg['beds24'] ?? []);
    $sum = Beds24Sync::syncCalendar($b24, (int) ($cfg['beds24']['calendar_days'] ?? 365), $u);
    Auth::audit($u, 'beds24.price_field', 'settings', null, ['field' => $field]);
    return ['ok' => true, 'field' => $field, 'done' => $sum];
}
