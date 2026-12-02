<?php
/**
 * Endpoint admin (butuh header X-Admin-Key = config admin_key).
 * Admin harian tetap lewat phpMyAdmin; endpoint ini hanya membantu integrasi Beds24.
 */

/**
 * GET /admin/beds24/properties
 * Menampilkan ID properti & kamar dari Beds24 + saran SQL untuk mengisi kolom
 * properties.beds24_property_id dan rooms.beds24_room_id di phpMyAdmin.
 */
function route_admin_beds24_properties(array $_p, array $ctx): array
{
    require_admin($ctx['config']);
    if (!$ctx['beds24']->enabled()) throw new HttpError('Beds24 belum aktif di config.php', 400);

    $remote = $ctx['beds24']->properties();
    $local = Db::all('SELECT id, name, beds24_property_id FROM properties');
    $byName = [];
    foreach ($local as $l) $byName[mb_strtolower(trim($l['name']))] = $l;

    $out = []; $sql = [];
    foreach ($remote as $p) {
        $match = $byName[mb_strtolower(trim($p['name'] ?? ''))] ?? null;
        $rooms = array_map(fn($r) => ['beds24_room_id' => (int) $r['id'], 'name' => $r['name'] ?? '', 'qty' => $r['qty'] ?? null], $p['roomTypes'] ?? []);
        $out[] = ['beds24_property_id' => (int) $p['id'], 'name' => $p['name'] ?? '', 'local_match' => $match['id'] ?? null, 'rooms' => $rooms];
        if ($match) $sql[] = "UPDATE properties SET beds24_property_id = {$p['id']} WHERE id = {$match['id']};";
    }
    return ['data' => $out, 'suggested_sql' => $sql,
        'note' => 'Jalankan suggested_sql di phpMyAdmin, lalu isi rooms.beds24_room_id secara manual sesuai daftar rooms.'];
}

/** POST /admin/beds24/retry — kirim ulang booking yang gagal sinkron ke Beds24 */
function route_admin_beds24_retry(array $_p, array $ctx): array
{
    require_admin($ctx['config']);
    $rows = Db::all("SELECT b.*, r.beds24_room_id FROM bookings b JOIN rooms r ON r.id = b.room_id
                     WHERE b.beds24_sync IN ('failed','pending') AND b.status <> 'cancelled' AND r.beds24_room_id IS NOT NULL
                     ORDER BY b.id LIMIT 20");
    $result = [];
    foreach ($rows as $b) {
        sync_booking_to_beds24($b, ['beds24_room_id' => $b['beds24_room_id']], $ctx['beds24']);
        $result[] = Db::one('SELECT booking_code, beds24_sync, beds24_booking_id FROM bookings WHERE id = ?', [$b['id']]);
    }
    return ['data' => $result];
}
