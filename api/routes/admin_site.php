<?php
/**
 * Admin website (konten cangguloftstudio.com).
 * Peran:
 *  - editor: foto, teks ID/EN, fasilitas, area, lihat booking & pesan
 *  - owner : semua di atas + nama/kapasitas/harga dasar/ID Beds24/aktif-nonaktif, promo, akun staf, catatan perubahan
 * Booking TIDAK bisa diubah di sini: konfirmasi & pembatalan tetap di Beds24 (lihat dokumen batasan admin).
 */

// ---------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------

/** Ambil field yang diizinkan saja dari body, sesuai peran */
function pick_fields(array $body, array $editorFields, array $ownerFields, array $user): array
{
    $allowed = $user['role'] === 'owner' ? array_merge($editorFields, $ownerFields) : $editorFields;
    $out = [];
    foreach ($allowed as $f) if (array_key_exists($f, $body)) $out[$f] = $body[$f];
    $denied = array_diff(array_intersect(array_keys($body), $ownerFields), $allowed);
    if ($denied) throw new HttpError('Kolom ini hanya bisa diubah oleh owner: ' . implode(', ', $denied), 403);
    return $out;
}

function clean_value(string $field, mixed $v): mixed
{
    if (is_string($v)) $v = trim($v);
    if ($v === '') return null;
    $ints = ['area_id', 'bedrooms', 'bathrooms', 'max_guests', 'base_price', 'weekend_price', 'quantity', 'size_sqm',
             'sort_order', 'beds24_property_id', 'beds24_room_id', 'discount_value', 'min_nights', 'property_id',
             'score_beach', 'score_nightlife', 'score_quiet', 'score_family'];
    $bools = ['is_featured', 'is_active'];
    if (in_array($field, $ints, true)) return $v === null ? null : (int) $v;
    if (in_array($field, $bools, true)) return (int) (bool) $v;
    if (in_array($field, ['latitude', 'longitude'], true)) return $v === null ? null : (float) $v;
    return $v;
}

/** UPDATE tabel dengan kolom whitelist; return kolom yang berubah */
function update_row(string $table, int $id, array $fields): array
{
    if (!$fields) return [];
    $row = Db::one("SELECT * FROM $table WHERE id = ?", [$id]);
    if (!$row) throw new HttpError('Data tidak ditemukan', 404);
    $changed = [];
    foreach ($fields as $f => $v) {
        $v = clean_value($f, $v);
        if ((string) ($row[$f] ?? '') !== (string) ($v ?? '')) $changed[$f] = $v;
    }
    if (!$changed) return [];
    $sets = implode(', ', array_map(fn($f) => "`$f` = ?", array_keys($changed)));
    Db::exec("UPDATE $table SET $sets WHERE id = ?", [...array_values($changed), $id]);
    return array_keys($changed);
}

function set_amenities(string $table, string $col, int $ownerId, array $ids): void
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
    Db::exec("DELETE FROM $table WHERE $col = ?", [$ownerId]);
    foreach ($ids as $aid) Db::exec("INSERT IGNORE INTO $table ($col, amenity_id) VALUES (?, ?)", [$ownerId, $aid]);
}

/** Satu file atau banyak file dari input "photos[]" / "photo" */
function uploaded_files(string $key): array
{
    $f = $_FILES[$key] ?? null;
    if (!$f) return [];
    if (!is_array($f['name'])) return [$f];
    $out = [];
    foreach ($f['name'] as $i => $_) {
        $out[] = ['name' => $f['name'][$i], 'type' => $f['type'][$i], 'tmp_name' => $f['tmp_name'][$i], 'error' => $f['error'][$i], 'size' => $f['size'][$i]];
    }
    return $out;
}

function thumb_of(?string $url): ?string
{
    if (!$url) return null;
    $r = Db::one('SELECT thumb_url FROM property_images WHERE url = ?', [$url]);
    return $r['thumb_url'] ?? null;
}

// ---------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------

/** POST /admin/setup — membuat akun owner PERTAMA (hanya bila belum ada akun sama sekali) */
function route_admin_setup(array $_p, array $ctx): array
{
    rate_limit('admin_setup', 10, 3600);
    $b = Http::body();
    $count = (int) Db::one('SELECT COUNT(*) n FROM admin_users')['n'];
    if ($count > 0) throw new HttpError('Akun admin sudah ada. Silakan login.', 409);
    $key = (string) ($b['admin_key'] ?? '');
    $expected = (string) ($ctx['config']['admin_key'] ?? '');
    if ($expected === '' || str_starts_with($expected, 'GANTI') || !hash_equals($expected, $key)) {
        throw new HttpError('Kunci setup salah. Lihat admin_key di api/config.php.', 401);
    }
    $name = trim((string) ($b['name'] ?? ''));
    $email = mb_strtolower(trim((string) ($b['email'] ?? '')));
    if (mb_strlen($name) < 2 || !filter_var($email, FILTER_VALIDATE_EMAIL)) throw new HttpError('Nama dan email wajib diisi dengan benar.', 422);
    Auth::validatePassword((string) ($b['password'] ?? ''));
    Db::exec('INSERT INTO admin_users (name, email, password_hash, role) VALUES (?,?,?,\'owner\')',
        [$name, $email, password_hash((string) $b['password'], PASSWORD_DEFAULT)]);
    $user = Auth::login($email, (string) $b['password']);
    Auth::audit($user, 'auth.setup', 'admin_user', $user['id']);
    return ['data' => $user];
}

function route_admin_status(): array
{
    $count = (int) Db::one('SELECT COUNT(*) n FROM admin_users')['n'];
    $user = Auth::user();
    // versi PHP hanya diperlihatkan ke owner (untuk cek keamanan), tidak ke publik
    $server = $user && $user['role'] === 'owner' ? ['php' => PHP_VERSION] : null;
    return ['data' => ['needs_setup' => $count === 0, 'user' => $user, 'server' => $server]];
}

function route_admin_login(): array
{
    rate_limit('admin_login', 10, 900);
    $b = Http::body();
    return ['data' => Auth::login((string) ($b['email'] ?? ''), (string) ($b['password'] ?? ''))];
}

function route_admin_logout(): array
{
    Auth::start();
    Auth::logout();
    return ['ok' => true];
}

/** POST /admin/me/password {current, new} */
function route_admin_change_password(): array
{
    $u = Auth::require();
    $b = Http::body();
    $row = Db::one('SELECT password_hash FROM admin_users WHERE id = ?', [$u['id']]);
    if (!password_verify((string) ($b['current'] ?? ''), $row['password_hash'])) throw new HttpError('Password lama salah.', 422);
    Auth::validatePassword((string) ($b['new'] ?? ''));
    Db::exec('UPDATE admin_users SET password_hash = ? WHERE id = ?', [password_hash((string) $b['new'], PASSWORD_DEFAULT), $u['id']]);
    Auth::audit($u, 'auth.password', 'admin_user', $u['id']);
    return ['ok' => true];
}

// ---------------------------------------------------------------------
// Properti
// ---------------------------------------------------------------------

function route_admin_properties(): array
{
    Auth::require();
    $rows = Db::all(
        "SELECT p.id, p.name, p.slug, p.type, p.is_active, p.is_featured, p.cover_image, p.beds24_property_id, p.sort_order,
                a.name AS area_name,
                (SELECT COUNT(*) FROM property_images i WHERE i.property_id = p.id) AS photo_count,
                (SELECT COUNT(*) FROM rooms r WHERE r.property_id = p.id) AS room_count,
                (p.short_description_en IS NOT NULL AND p.short_description_en <> '') AS has_en
         FROM properties p LEFT JOIN areas a ON a.id = p.area_id ORDER BY p.sort_order, p.name"
    );
    foreach ($rows as &$r) {
        foreach (['id', 'photo_count', 'room_count', 'sort_order', 'beds24_property_id'] as $k) $r[$k] = $r[$k] === null ? null : (int) $r[$k];
        foreach (['is_active', 'is_featured', 'has_en'] as $k) $r[$k] = (bool) $r[$k];
        $r['cover_thumb'] = thumb_of($r['cover_image']) ?? $r['cover_image'];
    }
    return ['data' => $rows];
}

function route_admin_property_show(array $params): array
{
    Auth::require();
    $id = (int) $params['id'];
    $p = Db::one('SELECT * FROM properties WHERE id = ?', [$id]);
    if (!$p) throw new HttpError('Properti tidak ditemukan', 404);
    $roomCol = room_images_ready() ? 'room_id' : 'NULL AS room_id';
    $p['images'] = Db::all("SELECT id, $roomCol, url, thumb_url, caption, width, height, sort_order FROM property_images WHERE property_id = ? ORDER BY sort_order, id", [$id]);
    foreach ($p['images'] as &$im) $im['room_id'] = $im['room_id'] === null ? null : (int) $im['room_id'];
    unset($im);
    $p['amenity_ids'] = array_map('intval', array_column(Db::all('SELECT amenity_id FROM property_amenities WHERE property_id = ?', [$id]), 'amenity_id'));
    $rooms = Db::all('SELECT * FROM rooms WHERE property_id = ? ORDER BY sort_order, id', [$id]);
    foreach ($rooms as &$r) {
        $r['amenity_ids'] = array_map('intval', array_column(Db::all('SELECT amenity_id FROM room_amenities WHERE room_id = ?', [$r['id']]), 'amenity_id'));
        $r['cover_thumb'] = thumb_of($r['cover_image']) ?? $r['cover_image'];
    }
    $p['rooms'] = $rooms;
    return ['data' => $p, 'areas' => Db::all('SELECT id, name FROM areas ORDER BY sort_order'), 'amenities' => Db::all('SELECT * FROM amenities ORDER BY category, id')];
}

/** POST /admin/properties/{id} — ubah info properti */
function route_admin_property_update(array $params): array
{
    $u = Auth::require();
    $id = (int) $params['id'];
    $b = Http::body();
    $editor = ['short_description', 'short_description_en', 'description', 'description_en', 'address', 'area_id', 'type',
               'bedrooms', 'bathrooms', 'check_in_time', 'check_out_time', 'is_featured', 'sort_order', 'latitude', 'longitude'];
    $owner = ['name', 'max_guests', 'base_price', 'is_active', 'beds24_property_id'];
    $fields = pick_fields($b, $editor, $owner, $u);
    if (isset($fields['type']) && !in_array($fields['type'], ['villa', 'suite', 'studio', 'house', 'apartment'], true)) throw new HttpError('Tipe properti tidak valid', 422);
    if (array_key_exists('name', $fields) && mb_strlen(trim((string) $fields['name'])) < 2) throw new HttpError('Nama properti wajib diisi', 422);
    $changed = update_row('properties', $id, $fields);
    if (isset($b['amenity_ids']) && is_array($b['amenity_ids'])) {
        set_amenities('property_amenities', 'property_id', $id, $b['amenity_ids']);
        $changed[] = 'amenities';
    }
    if ($changed) Auth::audit($u, 'property.update', 'property', $id, ['fields' => $changed]);
    return ['ok' => true, 'changed' => $changed];
}

/** Slug unik dari nama, mis. "Villa Sunset Canggu" → "villa-sunset-canggu" (ditambah -2, -3 bila sudah dipakai) */
function unique_slug(string $name): string
{
    $base = strtolower(trim((string) preg_replace('/[^a-z0-9]+/i', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $name) ?: $name), '-'));
    $base = mb_substr($base ?: 'properti', 0, 150);
    $slug = $base;
    for ($i = 2; Db::one('SELECT id FROM properties WHERE slug = ?', [$slug]); $i++) $slug = "$base-$i";
    return $slug;
}

/** POST /admin/properties — tambah properti baru (owner). Dibuat NONAKTIF dulu supaya tidak tampil sebelum lengkap. */
function route_admin_property_create(): array
{
    $u = Auth::require('owner');
    $b = Http::body();
    $name = trim((string) ($b['name'] ?? ''));
    if (mb_strlen($name) < 2) throw new HttpError('Nama properti wajib diisi', 422);
    $type = (string) ($b['type'] ?? 'villa');
    if (!in_array($type, ['villa', 'suite', 'studio', 'house', 'apartment'], true)) throw new HttpError('Tipe properti tidak valid', 422);
    $areaId = clean_value('area_id', $b['area_id'] ?? null);
    if ($areaId && !Db::one('SELECT id FROM areas WHERE id = ?', [$areaId])) throw new HttpError('Area tidak ditemukan', 422);
    $guests = min(255, max(1, (int) ($b['max_guests'] ?? 2)));
    $price = min(4000000000, max(0, (int) ($b['base_price'] ?? 0)));
    $bedrooms = min(255, max(0, (int) ($b['bedrooms'] ?? 1)));
    $bathrooms = min(255, max(0, (int) ($b['bathrooms'] ?? 1)));
    $beds24 = clean_value('beds24_property_id', $b['beds24_property_id'] ?? null);
    $sort = (int) Db::one('SELECT COALESCE(MAX(sort_order), 0) m FROM properties')['m'] + 1;

    Db::exec('INSERT INTO properties (name, slug, type, area_id, max_guests, base_price, bedrooms, bathrooms, beds24_property_id, is_active, sort_order)
              VALUES (?,?,?,?,?,?,?,?,?,0,?)',
        [mb_substr($name, 0, 150), unique_slug($name), $type, $areaId, $guests, $price, $bedrooms, $bathrooms, $beds24, $sort]);
    $id = Db::lastId();
    Auth::audit($u, 'property.create', 'property', $id, ['name' => $name]);
    return ['ok' => true, 'id' => $id];
}

// ---------------------------------------------------------------------
// Foto properti
// ---------------------------------------------------------------------

/** POST /admin/properties/{id}/photos (multipart, field photos[]) */
function route_admin_photos_upload(array $params, array $ctx): array
{
    $u = Auth::require();
    $id = (int) $params['id'];
    $p = Db::one('SELECT id, cover_image FROM properties WHERE id = ?', [$id]);
    if (!$p) throw new HttpError('Properti tidak ditemukan', 404);
    $files = uploaded_files('photos');
    if (!$files) throw new HttpError('Tidak ada foto yang dikirim.', 422);
    if (count($files) > 20) throw new HttpError('Maksimal 20 foto sekali upload.', 422);

    // room_id (opsional): foto khusus room, tampil di bagian "Pilih loft Anda"
    $roomId = Http::int($_POST['room_id'] ?? null) ?: null;
    if ($roomId) {
        if (!room_images_ready()) throw new HttpError('Kolom room_id belum bisa dibuat. Jalankan database/migrations/002_foto_room.sql.', 500);
        if (!Db::one('SELECT id FROM rooms WHERE id = ? AND property_id = ?', [$roomId, $id])) throw new HttpError('Room tidak ditemukan', 404);
    }
    $next = (int) Db::one('SELECT COALESCE(MAX(sort_order), 0) m FROM property_images WHERE property_id = ?', [$id])['m'];
    $saved = []; $errors = [];
    foreach ($files as $f) {
        try {
            $img = Images::store($f, "properties/$id", $ctx['config']);
            if ($roomId) {
                Db::exec('INSERT INTO property_images (property_id, room_id, url, thumb_url, width, height, sort_order) VALUES (?,?,?,?,?,?,?)',
                    [$id, $roomId, $img['url'], $img['thumb_url'], $img['width'], $img['height'], ++$next]);
            } else {
                Db::exec('INSERT INTO property_images (property_id, url, thumb_url, width, height, sort_order) VALUES (?,?,?,?,?,?)',
                    [$id, $img['url'], $img['thumb_url'], $img['width'], $img['height'], ++$next]);
            }
            $saved[] = Db::lastId();
        } catch (HttpError $e) {
            $errors[] = ['file' => mb_substr((string) $f['name'], 0, 80), 'error' => $e->getMessage()];
        }
    }
    // room tanpa foto sampul: pakai foto pertama yang diupload untuk room itu
    if ($saved && $roomId) {
        $first = Db::one('SELECT url FROM property_images WHERE id = ?', [$saved[0]]);
        Db::exec('UPDATE rooms SET cover_image = ? WHERE id = ? AND (cover_image IS NULL OR cover_image = \'\')', [$first['url'], $roomId]);
    }
    // properti tanpa foto sampul: pakai foto pertama
    if ($saved && !$roomId && !$p['cover_image']) {
        $first = Db::one('SELECT url FROM property_images WHERE id = ?', [$saved[0]]);
        Db::exec('UPDATE properties SET cover_image = ? WHERE id = ?', [$first['url'], $id]);
    }
    if ($saved) Auth::audit($u, 'photo.upload', 'property', $id, ['count' => count($saved)]);
    return ['ok' => true, 'saved' => count($saved), 'errors' => $errors];
}

/** POST /admin/properties/{id}/photos/order {ids:[...]} */
function route_admin_photos_order(array $params): array
{
    $u = Auth::require();
    $id = (int) $params['id'];
    $ids = array_map('intval', (array) (Http::body()['ids'] ?? []));
    foreach ($ids as $i => $pid) Db::exec('UPDATE property_images SET sort_order = ? WHERE id = ? AND property_id = ?', [$i + 1, $pid, $id]);
    Auth::audit($u, 'photo.order', 'property', $id);
    return ['ok' => true];
}

function load_photo(int $photoId): array
{
    $ph = Db::one('SELECT * FROM property_images WHERE id = ?', [$photoId]);
    if (!$ph) throw new HttpError('Foto tidak ditemukan', 404);
    return $ph;
}

/** POST /admin/photos/{id}/cover — jadikan foto sampul properti */
function route_admin_photo_cover(array $params): array
{
    $u = Auth::require();
    $ph = load_photo((int) $params['id']);
    Db::exec('UPDATE properties SET cover_image = ? WHERE id = ?', [$ph['url'], $ph['property_id']]);
    Auth::audit($u, 'photo.cover', 'property', (int) $ph['property_id'], ['photo' => (int) $ph['id']]);
    return ['ok' => true];
}

/** POST /admin/photos/{id} {caption} */
function route_admin_photo_update(array $params): array
{
    $u = Auth::require();
    $ph = load_photo((int) $params['id']);
    $caption = mb_substr(trim((string) (Http::body()['caption'] ?? '')), 0, 200) ?: null;
    Db::exec('UPDATE property_images SET caption = ? WHERE id = ?', [$caption, $ph['id']]);
    Auth::audit($u, 'photo.caption', 'property', (int) $ph['property_id'], ['photo' => (int) $ph['id']]);
    return ['ok' => true];
}

/** POST /admin/photos/{id}/delete */
function route_admin_photo_delete(array $params, array $ctx): array
{
    $u = Auth::require();
    $ph = load_photo((int) $params['id']);
    Db::exec('DELETE FROM property_images WHERE id = ?', [$ph['id']]);
    // ganti sampul bila yang dihapus adalah sampul
    $prop = Db::one('SELECT cover_image FROM properties WHERE id = ?', [$ph['property_id']]);
    if ($prop && $prop['cover_image'] === $ph['url']) {
        $next = Db::one('SELECT url FROM property_images WHERE property_id = ? ORDER BY sort_order, id LIMIT 1', [$ph['property_id']]);
        Db::exec('UPDATE properties SET cover_image = ? WHERE id = ?', [$next['url'] ?? null, $ph['property_id']]);
    }
    // file dihapus hanya bila tidak dipakai lagi (mis. sebagai foto kamar)
    $used = Db::one('SELECT COUNT(*) n FROM rooms WHERE cover_image = ?', [$ph['url']]);
    if (!(int) $used['n']) { Images::delete($ph['url'], $ctx['config']); Images::delete($ph['thumb_url'], $ctx['config']); }
    Auth::audit($u, 'photo.delete', 'property', (int) $ph['property_id'], ['photo' => (int) $ph['id']]);
    return ['ok' => true];
}

// ---------------------------------------------------------------------
// Kamar
// ---------------------------------------------------------------------

/** POST /admin/rooms/{id} */
function route_admin_room_update(array $params): array
{
    $u = Auth::require();
    $id = (int) $params['id'];
    $b = Http::body();
    $editor = ['name_en', 'description', 'description_en', 'bed_type', 'size_sqm', 'sort_order', 'cover_image'];
    $owner = ['name', 'max_guests', 'quantity', 'base_price', 'weekend_price', 'is_active', 'beds24_room_id'];
    $fields = pick_fields($b, $editor, $owner, $u);
    // foto kamar hanya boleh dipilih dari foto milik properti ini
    if (array_key_exists('cover_image', $fields) && $fields['cover_image']) {
        $room = Db::one('SELECT property_id FROM rooms WHERE id = ?', [$id]);
        $ok = Db::one('SELECT id FROM property_images WHERE property_id = ? AND url = ?', [$room['property_id'] ?? 0, $fields['cover_image']]);
        if (!$ok) throw new HttpError('Foto kamar harus dipilih dari foto properti ini.', 422);
    }
    $changed = update_row('rooms', $id, $fields);
    if (isset($b['amenity_ids']) && is_array($b['amenity_ids'])) {
        set_amenities('room_amenities', 'room_id', $id, $b['amenity_ids']);
        $changed[] = 'amenities';
    }
    if ($changed) Auth::audit($u, 'room.update', 'room', $id, ['fields' => $changed]);
    return ['ok' => true, 'changed' => $changed];
}

/** POST /admin/amenities {id?, name, name_en, icon, category} */
function route_admin_amenity_save(): array
{
    $u = Auth::require();
    $b = Http::body();
    $name = trim((string) ($b['name'] ?? ''));
    if (mb_strlen($name) < 2) throw new HttpError('Nama fasilitas wajib diisi', 422);
    $cat = in_array($b['category'] ?? '', ['room', 'property', 'service'], true) ? $b['category'] : 'room';
    $icon = preg_replace('/[^a-z0-9-]/', '', strtolower((string) ($b['icon'] ?? 'check'))) ?: 'check';
    $nameEn = trim((string) ($b['name_en'] ?? '')) ?: null;
    if (!empty($b['id'])) {
        update_row('amenities', (int) $b['id'], ['name' => $name, 'name_en' => $nameEn, 'icon' => $icon, 'category' => $cat]);
        $id = (int) $b['id'];
    } else {
        Db::exec('INSERT INTO amenities (name, name_en, icon, category) VALUES (?,?,?,?)', [$name, $nameEn, $icon, $cat]);
        $id = Db::lastId();
    }
    Auth::audit($u, 'amenity.save', 'amenity', $id);
    return ['ok' => true, 'id' => $id];
}

// ---------------------------------------------------------------------
// Promo (owner)
// ---------------------------------------------------------------------

function route_admin_promotions(): array
{
    Auth::require();
    return ['data' => Db::all('SELECT p.*, pr.name AS property_name FROM promotions p LEFT JOIN properties pr ON pr.id = p.property_id ORDER BY p.is_active DESC, p.id DESC'),
            'properties' => Db::all('SELECT id, name FROM properties ORDER BY name')];
}

/** POST /admin/promotions {id?, ...} */
function route_admin_promotion_save(): array
{
    $u = Auth::require('owner');
    $b = Http::body();
    $f = [];
    foreach (['title', 'title_en', 'description', 'description_en', 'code', 'discount_type', 'discount_value', 'property_id',
              'min_nights', 'start_date', 'end_date', 'is_featured', 'is_active'] as $k) if (array_key_exists($k, $b)) $f[$k] = clean_value($k, $b[$k]);
    if (mb_strlen((string) ($f['title'] ?? 'x')) < 2) throw new HttpError('Judul promo wajib diisi', 422);
    if (isset($f['discount_type']) && !in_array($f['discount_type'], ['percent', 'fixed'], true)) throw new HttpError('Jenis diskon tidak valid', 422);
    if (isset($f['discount_value'])) {
        $type = $f['discount_type'] ?? (!empty($b['id']) ? (Db::one('SELECT discount_type FROM promotions WHERE id = ?', [(int) $b['id']])['discount_type'] ?? 'percent') : 'percent');
        if ($f['discount_value'] <= 0 || ($type === 'percent' && $f['discount_value'] > 50)) throw new HttpError('Diskon persen harus 1–50%.', 422);
    }
    if (isset($f['code'])) $f['code'] = $f['code'] ? strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $f['code'])) : null;
    foreach (['start_date', 'end_date'] as $d) if (!empty($f[$d])) Http::date($f[$d], $d);
    if (!empty($b['id'])) {
        $id = (int) $b['id'];
        try {
            $changed = update_row('promotions', $id, $f);
        } catch (PDOException $e) {
            if (str_contains($e->getMessage(), 'Duplicate')) throw new HttpError('Kode promo sudah dipakai promo lain.', 409);
            throw $e;
        }
    } else {
        foreach (['discount_type' => 'percent', 'min_nights' => 1, 'is_active' => 1, 'is_featured' => 0] as $k => $v) $f[$k] ??= $v;
        if (empty($f['discount_value'])) throw new HttpError('Nilai diskon wajib diisi', 422);
        $cols = array_keys($f);
        try {
            Db::exec('INSERT INTO promotions (`' . implode('`,`', $cols) . '`) VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($f));
        } catch (PDOException $e) {
            if (str_contains($e->getMessage(), 'Duplicate')) throw new HttpError('Kode promo sudah dipakai promo lain.', 409);
            throw $e;
        }
        $id = Db::lastId();
        $changed = $cols;
    }
    Auth::audit($u, 'promotion.save', 'promotion', $id, ['fields' => $changed]);
    return ['ok' => true, 'id' => $id];
}

// ---------------------------------------------------------------------
// Booking & pesan (hanya lihat)
// ---------------------------------------------------------------------

function route_admin_bookings(array $_p, array $ctx): array
{
    Auth::require();
    Beds24Sync::ensureBookingSchema();
    // status terbaru dari Beds24 (paling sering sekali per 30 detik), sama seperti Canggu Social House
    try { Beds24Sync::pullStatuses($ctx['beds24']); } catch (Throwable $e) { error_log('[beds24] tarik status: ' . $e->getMessage()); }
    $where = ['1=1']; $params = [];
    if (Http::q('cancel')) $where[] = 'b.cancel_requested_at IS NOT NULL';
    if ($s = Http::q('status')) { $where[] = 'b.status = ?'; $params[] = $s; }
    $rows = Db::all(
        "SELECT b.id, b.booking_code, b.guest_first_name, b.guest_last_name, b.guest_email, b.guest_phone, b.check_in, b.check_out,
                b.nights, b.adults, b.children, b.total, b.discount, b.status, b.beds24_sync, b.beds24_booking_id, b.beds24_response, b.lang,
                b.cancel_requested_at, b.cancel_reason, b.special_request, b.admin_note, b.created_at, p.name AS property, r.name AS room
         FROM bookings b JOIN properties p ON p.id = b.property_id JOIN rooms r ON r.id = b.room_id
         WHERE " . implode(' AND ', $where) . ' ORDER BY b.id DESC LIMIT 200', $params);
    $counts = [];
    foreach (Db::all('SELECT status, COUNT(*) n FROM bookings GROUP BY status') as $c) $counts[$c['status']] = (int) $c['n'];
    $counts['cancel'] = (int) Db::one('SELECT COUNT(*) n FROM bookings WHERE cancel_requested_at IS NOT NULL')['n'];
    return ['data' => $rows, 'counts' => $counts, 'beds24' => $ctx['beds24']->enabled()];
}

/**
 * POST /admin/bookings/{id} {status, admin_note}
 * Status baru langsung dikirim ke Beds24 (Baru → request, Dikonfirmasi/Selesai → confirmed, Dibatalkan → cancelled).
 */
function route_admin_booking_update(array $params, array $ctx): array
{
    $u = Auth::require();
    Beds24Sync::ensureBookingSchema();
    $id = (int) $params['id'];
    $old = Db::one('SELECT * FROM bookings WHERE id = ?', [$id]);
    if (!$old) throw new HttpError('Booking tidak ditemukan', 404);
    $b = Http::body();
    $status = (string) ($b['status'] ?? $old['status']);
    if (!in_array($status, Beds24Sync::STATUSES, true) && $status !== $old['status']) throw new HttpError('Status tidak dikenal', 422);
    $note = array_key_exists('admin_note', $b) ? (trim((string) $b['admin_note']) ?: null) : $old['admin_note'];
    Db::exec('UPDATE bookings SET status = ?, admin_note = ? WHERE id = ?', [$status, $note, $id]);

    $beds24 = null;
    if ($status !== $old['status']) {
        Auth::audit($u, 'booking.status', 'booking', $id, ['from' => $old['status'], 'to' => $status, 'code' => $old['booking_code']]);
        if ($old['beds24_booking_id'] && $ctx['beds24']->enabled()) {
            $beds24 = Beds24Sync::pushStatus($ctx['beds24'], $ctx['config']['beds24'] ?? [], $id);
        }
    }
    $row = Db::one('SELECT beds24_sync, beds24_response FROM bookings WHERE id = ?', [$id]);
    return ['ok' => true, 'beds24' => $beds24, 'beds24_sync' => $row['beds24_sync'], 'beds24_response' => $row['beds24_response']];
}

/** POST /admin/bookings/{id}/push — kirim ulang ke Beds24 (booking baru, atau status yang gagal terkirim) */
function route_admin_booking_push(array $params, array $ctx): array
{
    $u = Auth::require();
    $id = (int) $params['id'];
    $b = Db::one('SELECT id, beds24_booking_id FROM bookings WHERE id = ?', [$id]);
    if (!$b) throw new HttpError('Booking tidak ditemukan', 404);
    if (!$ctx['beds24']->enabled()) throw new HttpError('Beds24 belum tersambung.', 400);
    if ($b['beds24_booking_id']) {
        $ok = Beds24Sync::pushStatus($ctx['beds24'], $ctx['config']['beds24'] ?? [], $id);
    } else {
        $sum = Beds24Sync::pushBookings($ctx['beds24'], $id, 1, $u);
        $ok = ($sum['sent'] ?? 0) > 0;
    }
    $row = Db::one('SELECT beds24_sync, beds24_booking_id, beds24_response FROM bookings WHERE id = ?', [$id]);
    if (!$ok) throw new HttpError('Gagal mengirim ke Beds24: ' . ($row['beds24_response'] ?: 'tanpa keterangan'), 502);
    return ['ok' => true] + $row;
}

/** POST /admin/bookings/{id}/delete — hapus booking (owner). Di Beds24 booking dibatalkan, tidak dihapus. */
function route_admin_booking_delete(array $params, array $ctx): array
{
    $u = Auth::require('owner');
    $id = (int) $params['id'];
    $b = Db::one('SELECT * FROM bookings WHERE id = ?', [$id]);
    if (!$b) throw new HttpError('Booking tidak ditemukan', 404);
    if ($b['beds24_booking_id'] && $b['status'] !== 'cancelled' && $ctx['beds24']->enabled()) {
        try {
            $ctx['beds24']->updateBookingStatus((int) $b['beds24_booking_id'], 'cancelled');
        } catch (Throwable $e) {
            throw new HttpError('Booking belum dihapus: gagal membatalkan di Beds24 (' . mb_substr($e->getMessage(), 0, 160) . '). Coba lagi atau batalkan langsung di Beds24.', 502);
        }
    }
    Db::exec('DELETE FROM bookings WHERE id = ?', [$id]);
    Auth::audit($u, 'booking.delete', 'booking', $id, ['code' => $b['booking_code']]);
    return ['ok' => true];
}

/** GET /admin/beds24/webhook — alamat webhook untuk ditempel di Beds24 */
function route_admin_beds24_webhook(array $_p, array $ctx): array
{
    Auth::require('owner');
    $host = $_SERVER['HTTP_HOST'] ?? 'cangguloftstudio.com';
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    $url = ($https ? 'https' : 'http') . '://' . $host . '/api/beds24/webhook?key=' . Beds24Sync::webhookKey();
    return ['data' => ['url' => $url]];
}

/**
 * GET|POST /beds24/webhook?key=... — dipanggil Beds24 setiap ada booking baru/berubah/batal.
 * Status booking website langsung disamakan dengan Beds24.
 */
function route_beds24_webhook(array $_p, array $ctx): array
{
    if (!hash_equals(Beds24Sync::webhookKey(), (string) ($_GET['key'] ?? ''))) throw new HttpError('forbidden', 403);
    $n = Beds24Sync::pullStatuses($ctx['beds24'], true);
    return ['ok' => true, 'updated' => $n];
}

function route_admin_messages(): array
{
    Auth::require();
    return ['data' => Db::all('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 200')];
}

function route_admin_message_read(array $params): array
{
    $u = Auth::require();
    Db::exec('UPDATE contact_messages SET is_read = 1 WHERE id = ?', [(int) $params['id']]);
    return ['ok' => true];
}

// ---------------------------------------------------------------------
// Akun staf & catatan perubahan (owner)
// ---------------------------------------------------------------------

function route_admin_users(): array
{
    Auth::require('owner');
    return ['data' => Db::all('SELECT id, name, email, role, is_active, last_login_at, created_at FROM admin_users ORDER BY id')];
}

/** POST /admin/users {id?, name, email, role, is_active, password?} */
function route_admin_user_save(): array
{
    $u = Auth::require('owner');
    $b = Http::body();
    $role = in_array($b['role'] ?? '', ['owner', 'editor'], true) ? $b['role'] : 'editor';
    $active = (int) (bool) ($b['is_active'] ?? 1);
    if (!empty($b['id'])) {
        $id = (int) $b['id'];
        // jangan sampai tidak ada owner aktif
        $owners = (int) Db::one("SELECT COUNT(*) n FROM admin_users WHERE role = 'owner' AND is_active = 1 AND id <> ?", [$id])['n'];
        if (($role !== 'owner' || !$active) && $owners === 0) throw new HttpError('Harus ada minimal satu owner aktif.', 422);
        Db::exec('UPDATE admin_users SET name = ?, role = ?, is_active = ? WHERE id = ?', [trim((string) ($b['name'] ?? '')) ?: 'Staf', $role, $active, $id]);
        if (!empty($b['password'])) {
            Auth::validatePassword((string) $b['password']);
            Db::exec('UPDATE admin_users SET password_hash = ? WHERE id = ?', [password_hash((string) $b['password'], PASSWORD_DEFAULT), $id]);
        }
    } else {
        $email = mb_strtolower(trim((string) ($b['email'] ?? '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new HttpError('Email tidak valid', 422);
        Auth::validatePassword((string) ($b['password'] ?? ''));
        try {
            Db::exec('INSERT INTO admin_users (name, email, password_hash, role, is_active) VALUES (?,?,?,?,?)',
                [trim((string) ($b['name'] ?? '')) ?: 'Staf', $email, password_hash((string) $b['password'], PASSWORD_DEFAULT), $role, $active]);
        } catch (PDOException $e) {
            if (str_contains($e->getMessage(), 'Duplicate')) throw new HttpError('Email sudah terdaftar.', 409);
            throw $e;
        }
        $id = Db::lastId();
    }
    Auth::audit($u, 'user.save', 'admin_user', $id, ['role' => $role, 'active' => $active]);
    return ['ok' => true, 'id' => $id];
}

function route_admin_audit(): array
{
    Auth::require('owner');
    return ['data' => Db::all('SELECT id, user_name, action, entity, entity_id, details, ip, created_at FROM audit_log ORDER BY id DESC LIMIT 300')];
}
