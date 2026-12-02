<?php
/**
 * Proses foto upload dari admin:
 * - hanya JPEG / PNG / WebP yang benar-benar gambar (dicek isi file, bukan nama file)
 * - putar otomatis sesuai orientasi kamera HP (EXIF)
 * - simpan 2 versi WebP: besar (maks 2000 px) untuk galeri, kecil (maks 800 px) untuk kartu
 * - nama file acak; nama asli dari pengguna tidak pernah dipakai
 */
final class Images
{
    public const MAX_BYTES = 20 * 1024 * 1024;   // 20 MB per file (frontend sudah mengecilkan sebelum upload)
    private const MAX_PIXELS = 50_000_000;        // tolak gambar raksasa supaya memori server aman
    private const BIG = 2000;
    private const THUMB = 800;

    /** @return array{url:string, thumb_url:string, width:int, height:int} */
    public static function store(array $file, string $subdir, array $config): array
    {
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            throw new HttpError(match ($file['error'] ?? 0) {
                UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'Ukuran foto terlalu besar untuk server.',
                UPLOAD_ERR_NO_FILE => 'Tidak ada foto yang dikirim.',
                default => 'Upload foto gagal. Coba lagi.',
            }, 422);
        }
        if ($file['size'] > self::MAX_BYTES) throw new HttpError('Ukuran foto maksimal 20 MB.', 422);

        // ekstensi PHP yang wajib aktif untuk memproses foto
        $missing = array_keys(array_filter([
            'gd' => !function_exists('imagecreatefromjpeg') || !function_exists('imagewebp'),
            'fileinfo' => !class_exists('finfo'),
        ]));
        if ($missing) throw new HttpError('Ekstensi PHP belum aktif: ' . implode(', ', $missing) . '. Aktifkan di pengaturan PHP lalu jalankan ulang server.', 500);

        $tmp = $file['tmp_name'];
        if (!is_uploaded_file($tmp) && PHP_SAPI !== 'cli') throw new HttpError('Upload foto gagal.', 422);
        $info = @getimagesize($tmp);
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
        $types = ['image/jpeg' => IMAGETYPE_JPEG, 'image/png' => IMAGETYPE_PNG, 'image/webp' => IMAGETYPE_WEBP];
        if (!$info || !isset($types[$mime]) || $info[2] !== $types[$mime]) {
            throw new HttpError('File harus berupa foto JPG, PNG, atau WebP.', 422);
        }
        if ($info[0] * $info[1] > self::MAX_PIXELS) throw new HttpError('Resolusi foto terlalu besar.', 422);

        $src = match ($info[2]) {
            IMAGETYPE_JPEG => @imagecreatefromjpeg($tmp),
            IMAGETYPE_PNG => @imagecreatefrompng($tmp),
            IMAGETYPE_WEBP => @imagecreatefromwebp($tmp),
        };
        if (!$src) throw new HttpError('Foto tidak bisa dibaca. Coba file lain.', 422);

        if ($info[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
            $o = (int) (@exif_read_data($tmp)['Orientation'] ?? 1);
            $rot = [3 => 180, 6 => -90, 8 => 90][$o] ?? 0;
            if ($rot) { $r = imagerotate($src, $rot, 0); if ($r) $src = $r; }
        }

        [$dir, $urlBase] = self::target($config, $subdir);
        $name = bin2hex(random_bytes(10));
        $big = self::resize($src, self::BIG);
        $thumb = self::resize($src, self::THUMB);
        $w = imagesx($big); $h = imagesy($big);
        if (!imagewebp($big, "$dir/$name.webp", 82) || !imagewebp($thumb, "$dir/{$name}_t.webp", 76)) {
            throw new HttpError('Gagal menyimpan foto di server.', 500);
        }
        unset($src, $big, $thumb); // GD membebaskan memori otomatis (imagedestroy usang sejak PHP 8.5)

        return ['url' => "$urlBase/$name.webp", 'thumb_url' => "$urlBase/{$name}_t.webp", 'width' => $w, 'height' => $h];
    }

    /** Hapus file foto (besar + kecil) bila berada di folder upload milik website */
    public static function delete(?string $url, array $config): void
    {
        if (!$url) return;
        $base = rtrim($config['uploads']['url'] ?? '/uploads', '/');
        if (!str_starts_with($url, $base . '/')) return; // foto dari luar / manual: biarkan
        $rel = substr($url, strlen($base));
        if (str_contains($rel, '..')) return;
        $path = self::root($config) . $rel;
        if (is_file($path)) @unlink($path);
    }

    private static function root(array $config): string
    {
        return rtrim($config['uploads']['dir'] ?? (__DIR__ . '/../../uploads'), '/');
    }

    private static function target(array $config, string $subdir): array
    {
        $subdir = preg_replace('/[^a-z0-9_\/-]/', '', strtolower($subdir));
        $dir = self::root($config) . '/' . $subdir;
        if (!is_dir($dir) && !@mkdir($dir, 0755, true)) throw new HttpError('Folder upload tidak bisa dibuat di server.', 500);
        self::protect(self::root($config));
        return [$dir, rtrim($config['uploads']['url'] ?? '/uploads', '/') . '/' . $subdir];
    }

    /** Folder upload hanya boleh berisi gambar: matikan eksekusi script */
    private static function protect(string $root): void
    {
        $ht = "$root/.htaccess";
        if (!is_file($ht)) {
            @file_put_contents($ht, "Options -Indexes -ExecCGI\nRemoveHandler .php .phtml .php3 .php4 .php5 .php7 .php8 .phar\n<FilesMatch \"\\.(php|phtml|phar|cgi|pl|py|sh)$\">\n  Require all denied\n</FilesMatch>\n");
        }
    }

    private static function resize(GdImage $src, int $max): GdImage
    {
        $w = imagesx($src); $h = imagesy($src);
        $scale = min(1, $max / max($w, $h));
        $nw = max(1, (int) round($w * $scale)); $nh = max(1, (int) round($h * $scale));
        $dst = imagecreatetruecolor($nw, $nh);
        imagealphablending($dst, false); imagesavealpha($dst, true);
        imagecopyresampled($dst, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
        return $dst;
    }
}
