<?php
/** Area, daftar properti, detail properti */

function format_property(array $p): array
{
    // pilih teks sesuai bahasa, lalu buang kolom *_en dari respons
    foreach (['short_description', 'description', 'area_tagline', 'area_description'] as $f) {
        if (array_key_exists($f, $p) || array_key_exists($f . '_en', $p)) $p[$f] = Lang::pick($p, $f);
        unset($p[$f . '_en']);
    }
    $int = ['id', 'beds24_property_id', 'area_id', 'base_price', 'max_guests', 'bedrooms', 'bathrooms', 'sort_order'];
    foreach ($int as $k) if (array_key_exists($k, $p) && $p[$k] !== null) $p[$k] = (int) $p[$k];
    foreach (['is_featured', 'is_active'] as $k) if (isset($p[$k])) $p[$k] = (bool) $p[$k];
    foreach (['latitude', 'longitude'] as $k) if (isset($p[$k])) $p[$k] = (float) $p[$k];
    if (isset($p['from_price'])) $p['from_price'] = (int) $p['from_price'];
    unset($p['created_at'], $p['updated_at']);
    return $p;
}

function amenities_for(string $table, string $col, array $ids): array
{
    if (!$ids) return [];
    $in = implode(',', array_fill(0, count($ids), '?'));
    $rows = Db::all(
        "SELECT x.$col AS owner_id, a.id, a.name, a.name_en, a.icon, a.category
         FROM $table x JOIN amenities a ON a.id = x.amenity_id
         WHERE x.$col IN ($in) ORDER BY a.id",
        array_values($ids)
    );
    $out = [];
    foreach ($rows as $r) {
        $out[(int) $r['owner_id']][] = ['id' => (int) $r['id'], 'name' => Lang::pick($r, 'name'), 'icon' => $r['icon'], 'category' => $r['category']];
    }
    return $out;
}

function route_areas(): array
{
    $rows = Db::all(
        "SELECT a.*, COUNT(p.id) AS property_count, MIN(p.base_price) AS from_price
         FROM areas a LEFT JOIN properties p ON p.area_id = a.id AND p.is_active = 1
         GROUP BY a.id ORDER BY a.sort_order, a.name"
    );
    return ['data' => array_map(fn($a) => [
        'id' => (int) $a['id'], 'name' => $a['name'], 'slug' => $a['slug'], 'tagline' => Lang::pick($a, 'tagline'),
        'description' => Lang::pick($a, 'description'), 'image_url' => $a['image_url'],
        'latitude' => $a['latitude'] !== null ? (float) $a['latitude'] : null,
        'longitude' => $a['longitude'] !== null ? (float) $a['longitude'] : null,
        'beach_minutes' => isset($a['beach_minutes']) ? (int) $a['beach_minutes'] : null,
        'airport_minutes' => isset($a['airport_minutes']) ? (int) $a['airport_minutes'] : null,
        // satu hal menarik per baris -> array
        'highlights' => array_values(array_filter(array_map('trim', preg_split('/\R/', (string) (Lang::pick($a, 'highlights') ?? ''))))),
        'guide' => Lang::pick($a, 'guide'),
        // skor 1-5 untuk mencocokkan gaya liburan tamu
        'scores' => ['beach' => (int) $a['score_beach'], 'nightlife' => (int) $a['score_nightlife'], 'quiet' => (int) $a['score_quiet'], 'family' => (int) $a['score_family']],
        'property_count' => (int) $a['property_count'],
        'from_price' => $a['from_price'] !== null ? (int) $a['from_price'] : null,
    ], $rows)];
}

/**
 * GET /properties?area=canggu&type=villa&guests=4&min_price=&max_price=&featured=1&sort=price_asc|price_desc|guests|featured
 */
function route_properties(): array
{
    $where = ['p.is_active = 1'];
    $params = [];

    if ($area = Http::q('area'))          { $where[] = 'a.slug = ?';        $params[] = $area; }
    if ($type = Http::q('type'))          { $where[] = 'p.type = ?';        $params[] = $type; }
    if ($g = Http::int(Http::q('guests'))) { $where[] = 'p.max_guests >= ?'; $params[] = $g; }
    if ($mn = Http::int(Http::q('min_price'))) { $where[] = 'p.base_price >= ?'; $params[] = $mn; }
    if ($mx = Http::int(Http::q('max_price'))) { $where[] = 'p.base_price <= ?'; $params[] = $mx; }
    if (Http::q('featured'))              { $where[] = 'p.is_featured = 1'; }
    if ($s = Http::q('search')) {
        $where[] = '(p.name LIKE ? OR a.name LIKE ?)';
        $params[] = "%$s%"; $params[] = "%$s%";
    }

    $order = match (Http::q('sort')) {
        'price_asc'  => 'p.base_price ASC',
        'price_desc' => 'p.base_price DESC',
        'guests'     => 'p.max_guests DESC',
        default      => 'p.is_featured DESC, p.sort_order ASC',
    };

    $rows = Db::all(
        "SELECT p.*, a.name AS area_name, a.slug AS area_slug,
                (SELECT i.thumb_url FROM property_images i WHERE i.url = p.cover_image LIMIT 1) AS cover_thumb,
                (SELECT MIN(r.base_price) FROM rooms r WHERE r.property_id = p.id AND r.is_active = 1) AS from_price
         FROM properties p LEFT JOIN areas a ON a.id = p.area_id
         WHERE " . implode(' AND ', $where) . " ORDER BY $order",
        $params
    );

    $ids = array_map(fn($r) => (int) $r['id'], $rows);
    $amen = amenities_for('property_amenities', 'property_id', $ids);
    $promoProps = [];
    foreach (Stay::activePromos() as $pr) $promoProps[$pr['property_id'] ?? 'all'][] = Lang::pick($pr, 'title');

    return ['data' => array_map(function ($r) use ($amen, $promoProps) {
        $p = format_property($r);
        $p['amenities'] = $amen[$p['id']] ?? [];
        $p['promo_labels'] = array_merge($promoProps[$p['id']] ?? [], $promoProps['all'] ?? []);
        unset($p['description']);
        return $p;
    }, $rows)];
}

function route_property_detail(array $params): array
{
    $p = Db::one(
        "SELECT p.*, a.name AS area_name, a.slug AS area_slug, a.tagline AS area_tagline, a.tagline_en AS area_tagline_en,
                a.description AS area_description, a.description_en AS area_description_en
         FROM properties p LEFT JOIN areas a ON a.id = p.area_id
         WHERE p.slug = ? AND p.is_active = 1",
        [$params['slug']]
    );
    if (!$p) throw new HttpError('Properti tidak ditemukan', 404);
    $p = format_property($p);
    unset($p['beds24_property_id']);

    $p['images'] = Db::all('SELECT url, thumb_url, caption, width, height FROM property_images WHERE property_id = ? ORDER BY sort_order, id', [$p['id']]);
    $p['amenities'] = amenities_for('property_amenities', 'property_id', [$p['id']])[$p['id']] ?? [];

    $rooms = Db::all('SELECT * FROM rooms WHERE property_id = ? AND is_active = 1 ORDER BY sort_order, base_price', [$p['id']]);
    $roomAmen = amenities_for('room_amenities', 'room_id', array_map(fn($r) => (int) $r['id'], $rooms));
    // foto khusus tiap room (Admin → Room & foto → pilih room → Foto room ini)
    $roomImgs = [];
    if (room_images_ready()) {
        foreach (Db::all('SELECT room_id, url, thumb_url FROM property_images WHERE property_id = ? AND room_id IS NOT NULL ORDER BY sort_order, id', [$p['id']]) as $im) {
            $roomImgs[(int) $im['room_id']][] = ['url' => $im['url'], 'thumb_url' => $im['thumb_url']];
        }
    }
    $p['rooms'] = array_map(fn($r) => [
        'id' => (int) $r['id'],
        'name' => Lang::pick($r, 'name'),
        'description' => Lang::pick($r, 'description'),
        'max_guests' => (int) $r['max_guests'],
        'bed_type' => $r['bed_type'],
        'size_sqm' => $r['size_sqm'] !== null ? (int) $r['size_sqm'] : null,
        'base_price' => (int) $r['base_price'],
        'weekend_price' => $r['weekend_price'] !== null ? (int) $r['weekend_price'] : null,
        'cover_image' => $r['cover_image'],
        'images' => $roomImgs[(int) $r['id']] ?? [],
        'amenities' => $roomAmen[(int) $r['id']] ?? [],
    ], $rooms);

    $p['promotions'] = array_map('format_promo', Stay::activePromos($p['id']));

    // Properti lain di area yang sama (untuk "Anda mungkin juga suka")
    $p['nearby'] = array_map('format_property', Db::all(
        "SELECT p.id, p.name, p.slug, p.type, p.base_price, p.max_guests, p.bedrooms, p.bathrooms, p.is_featured, p.cover_image,
                (SELECT i.thumb_url FROM property_images i WHERE i.url = p.cover_image LIMIT 1) AS cover_thumb, a.name AS area_name
         FROM properties p LEFT JOIN areas a ON a.id = p.area_id
         WHERE p.is_active = 1 AND p.id <> ? ORDER BY (p.area_id = ?) DESC, p.is_featured DESC LIMIT 3",
        [$p['id'], $p['area_id']]
    ));
    return ['data' => $p];
}

/**
 * GET /gallery?place=home|page&area=canggu&limit=60
 * Foto galeri: foto pilihan dari Admin → Galeri lebih dulu (urut sesuai admin),
 * lalu foto properti aktif untuk mengisi sisa slot.
 *  - place=home : hanya foto yang dicentang "Beranda" (kolase beranda)
 *  - place=page : hanya foto yang dicentang "Halaman Galeri" (/galeri)
 */
function route_gallery(): array
{
    $area = Http::q('area');
    $place = Http::q('place');
    $limit = min(300, max(1, Http::int(Http::q('limit'), 120)));
    $out = [];
    $curated = false; // admin sudah mulai mengisi Galeri?

    // 1) foto pilihan admin (tabel dari migrasi 005; dilewati bila belum ada)
    try {
        $w = ['g.is_active = 1']; $pr = [];
        // kolom show_home/show_page dari migrasi 006; bila belum ada, filter tempat dilewati
        $curated = (bool) Db::one('SELECT id FROM gallery_photos LIMIT 1');
        $hasPlace = (bool) Db::one("SHOW COLUMNS FROM gallery_photos LIKE 'show_home'");
        if ($hasPlace && $place === 'home') $w[] = 'g.show_home = 1';
        if ($hasPlace && $place === 'page') $w[] = 'g.show_page = 1';
        if ($area) { $w[] = 'a.slug = ?'; $pr[] = $area; }
        $rows = Db::all(
            "SELECT g.id, g.url, g.thumb_url, g.width, g.height, g.caption, g.caption_en,
                    p.name AS property, p.slug AS property_slug, p.is_active AS p_active, a.name AS area_name, a.slug AS area_slug
             FROM gallery_photos g
             LEFT JOIN properties p ON p.id = g.property_id
             LEFT JOIN areas a ON a.id = p.area_id
             WHERE " . implode(' AND ', $w) . " ORDER BY g.sort_order, g.id LIMIT $limit", $pr);
        foreach ($rows as $r) {
            $linked = $r['property'] && (int) $r['p_active'];
            $out[] = ['id' => 'g' . $r['id'], 'url' => $r['url'], 'thumb_url' => $r['thumb_url'] ?: $r['url'], 'caption' => Lang::pick($r, 'caption'),
                      'width' => $r['width'] ? (int) $r['width'] : null, 'height' => $r['height'] ? (int) $r['height'] : null,
                      'property' => $linked ? $r['property'] : null, 'property_slug' => $linked ? $r['property_slug'] : null,
                      'area_name' => $r['area_name'], 'area_slug' => $r['area_slug'], 'source' => 'gallery'];
        }
    } catch (PDOException $e) {
        error_log('[gallery] tabel gallery_photos belum ada: jalankan migrasi 005');
    }

    // 2) foto properti
    $left = $limit - count($out);
    if ($left > 0) {
        $w = ['p.is_active = 1']; $pr = [];
        if ($area) { $w[] = 'a.slug = ?'; $pr[] = $area; }
        $rows = Db::all(
            "SELECT i.id, i.url, i.thumb_url, i.caption, i.width, i.height, p.name AS property, p.slug AS property_slug,
                    a.name AS area_name, a.slug AS area_slug
             FROM property_images i
             JOIN properties p ON p.id = i.property_id
             LEFT JOIN areas a ON a.id = p.area_id
             WHERE " . implode(' AND ', $w) . "
             ORDER BY i.sort_order, p.sort_order, i.id LIMIT $left", $pr);
        foreach ($rows as $r) {
            $out[] = ['id' => 'p' . $r['id'], 'url' => $r['url'], 'thumb_url' => $r['thumb_url'] ?: $r['url'], 'caption' => $r['caption'],
                      'width' => $r['width'] ? (int) $r['width'] : null, 'height' => $r['height'] ? (int) $r['height'] : null,
                      'property' => $r['property'], 'property_slug' => $r['property_slug'],
                      'area_name' => $r['area_name'], 'area_slug' => $r['area_slug'], 'source' => 'property'];
        }
    }
    return ['data' => $out, 'curated' => $curated];
}

/**
 * Kolom property_images.room_id (foto khusus per room).
 * Dibuat otomatis bila belum ada, jadi tidak perlu menjalankan migrasi manual.
 */
function room_images_ready(): bool
{
    static $ok = null;
    if ($ok !== null) return $ok;
    try {
        if (Db::one("SHOW COLUMNS FROM property_images LIKE 'room_id'")) return $ok = true;
        Db::exec('ALTER TABLE property_images ADD COLUMN room_id INT UNSIGNED NULL AFTER property_id, ADD INDEX idx_images_room (room_id)');
        return $ok = true;
    } catch (Throwable $e) {
        error_log('[room_images] ' . $e->getMessage());
        return $ok = false;
    }
}

