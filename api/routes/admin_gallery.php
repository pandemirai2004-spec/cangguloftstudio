<?php
/**
 * Admin website → Galeri (owner & editor).
 * Foto suasana untuk galeri beranda & halaman /galeri, terpisah dari foto properti.
 *
 * GET  /admin/gallery                 daftar foto
 * POST /admin/gallery                 upload (multipart, field photos[], maks 20)
 * POST /admin/gallery/order           {ids:[...]} urutan baru
 * POST /admin/gallery/{id}            {caption, caption_en, property_id, is_active, show_home, show_page}
 * POST /admin/gallery/{id}/delete     hapus foto (file ikut dihapus)
 */

function route_admin_gallery_list(): array
{
    Auth::require();
    $rows = Db::all('SELECT g.*, p.name AS property_name FROM gallery_photos g LEFT JOIN properties p ON p.id = g.property_id ORDER BY g.sort_order, g.id');
    $props = Db::all('SELECT id, name FROM properties ORDER BY sort_order, name');
    return ['data' => $rows, 'properties' => $props];
}

function route_admin_gallery_upload(array $_p, array $ctx): array
{
    $u = Auth::require();
    $files = uploaded_files('photos');
    if (!$files) throw new HttpError('Tidak ada foto yang dikirim.', 422);
    if (count($files) > 20) throw new HttpError('Maksimal 20 foto sekali upload.', 422);
    $next = (int) Db::one('SELECT COALESCE(MAX(sort_order), 0) m FROM gallery_photos')['m'];
    $saved = 0; $errors = [];
    foreach ($files as $f) {
        try {
            $img = Images::store($f, 'gallery', $ctx['config']);
            Db::exec('INSERT INTO gallery_photos (url, thumb_url, width, height, sort_order) VALUES (?,?,?,?,?)',
                [$img['url'], $img['thumb_url'], $img['width'], $img['height'], ++$next]);
            $saved++;
        } catch (HttpError $e) {
            $errors[] = ['file' => mb_substr((string) $f['name'], 0, 80), 'error' => $e->getMessage()];
        }
    }
    if ($saved) Auth::audit($u, 'gallery.upload', 'gallery', null, ['count' => $saved]);
    return ['ok' => true, 'saved' => $saved, 'errors' => $errors];
}

function route_admin_gallery_order(): array
{
    $u = Auth::require();
    $ids = array_values(array_filter(array_map('intval', (array) (Http::body()['ids'] ?? []))));
    if (!$ids) throw new HttpError('Urutan foto kosong.', 422);
    foreach ($ids as $i => $id) Db::exec('UPDATE gallery_photos SET sort_order = ? WHERE id = ?', [$i + 1, $id]);
    Auth::audit($u, 'gallery.order', 'gallery', null, ['count' => count($ids)]);
    return ['ok' => true];
}

function route_admin_gallery_update(array $params): array
{
    $u = Auth::require();
    $id = (int) $params['id'];
    if (!Db::one('SELECT id FROM gallery_photos WHERE id = ?', [$id])) throw new HttpError('Foto tidak ditemukan', 404);
    $b = Http::body();
    $sets = []; $vals = [];
    foreach (['caption', 'caption_en'] as $k) {
        if (!array_key_exists($k, $b)) continue;
        $v = trim((string) $b[$k]);
        if (mb_strlen($v) > 200) throw new HttpError('Keterangan foto maksimal 200 karakter', 422);
        $sets[] = "$k = ?"; $vals[] = $v === '' ? null : $v;
    }
    if (array_key_exists('property_id', $b)) {
        $pid = (int) $b['property_id'];
        if ($pid && !Db::one('SELECT id FROM properties WHERE id = ?', [$pid])) throw new HttpError('Properti tidak ditemukan', 422);
        $sets[] = 'property_id = ?'; $vals[] = $pid ?: null;
    }
    if (array_key_exists('is_active', $b)) { $sets[] = 'is_active = ?'; $vals[] = $b['is_active'] ? 1 : 0; }
    foreach (['show_home', 'show_page'] as $k) {
        if (array_key_exists($k, $b)) { $sets[] = "$k = ?"; $vals[] = $b[$k] ? 1 : 0; }
    }
    if ($sets) {
        Db::exec('UPDATE gallery_photos SET ' . implode(', ', $sets) . ' WHERE id = ?', [...$vals, $id]);
        Auth::audit($u, 'gallery.update', 'gallery', $id, ['fields' => array_keys(array_intersect_key($b, array_flip(['caption', 'caption_en', 'property_id', 'is_active', 'show_home', 'show_page'])))]);
    }
    return ['ok' => true];
}

function route_admin_gallery_delete(array $params, array $ctx): array
{
    $u = Auth::require();
    $id = (int) $params['id'];
    $ph = Db::one('SELECT * FROM gallery_photos WHERE id = ?', [$id]);
    if (!$ph) throw new HttpError('Foto tidak ditemukan', 404);
    Db::exec('DELETE FROM gallery_photos WHERE id = ?', [$id]);
    Images::delete($ph['url'], $ctx['config']);
    Images::delete($ph['thumb_url'], $ctx['config']);
    Auth::audit($u, 'gallery.delete', 'gallery', $id);
    return ['ok' => true];
}
