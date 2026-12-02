<?php
/**
 * Pengaturan yang diubah dari halaman admin (bukan dari config.php).
 * Disimpan di api/storage/settings.php (file PHP: kalau dibuka lewat browser tidak menampilkan isi,
 * dan folder storage sudah ditutup dengan .htaccess). JANGAN upload/commit file ini.
 *
 * Kunci yang dipakai:
 *   beds24_refresh_token  refresh token Beds24 (diisi dari Admin → Beds24)
 *   beds24_enabled        true/false, menimpa config beds24.enabled
 *   booking_enabled       true/false, menimpa config booking_enabled
 *   beds24_connected_at   waktu token disimpan
 *   beds24_price_field    kolom harga Beds24 yang dipakai website (price1..price16, mis. "Website Price")
 */
final class Settings
{
    private static ?array $cache = null;

    private static function file(): string
    {
        return __DIR__ . '/../storage/settings.php';
    }

    public static function load(): array
    {
        if (self::$cache !== null) return self::$cache;
        $f = self::file();
        $d = is_file($f) ? (static fn() => include $f)() : [];
        return self::$cache = is_array($d) ? $d : [];
    }

    /** Gabungkan perubahan; nilai null = hapus kunci */
    public static function save(array $changes): void
    {
        $d = array_merge(self::load(), $changes);
        foreach ($d as $k => $v) if ($v === null) unset($d[$k]);
        $f = self::file();
        if (!is_dir(dirname($f))) @mkdir(dirname($f), 0775, true);
        $php = "<?php\n// Diisi otomatis dari Admin → Beds24. JANGAN di-upload ke GitHub / dibagikan.\nreturn " . var_export($d, true) . ";\n";
        $tmp = $f . '.tmp';
        if (@file_put_contents($tmp, $php, LOCK_EX) === false || !@rename($tmp, $f)) {
            throw new HttpError('Tidak bisa menyimpan pengaturan. Pastikan folder api/storage bisa ditulis (permission 755/775).', 500);
        }
        @chmod($f, 0640);
        if (function_exists('opcache_invalidate')) @opcache_invalidate($f, true);
        self::$cache = $d;
    }

    /** Terapkan pengaturan admin di atas config.php */
    public static function apply(array $config): array
    {
        $s = self::load();
        $config['beds24'] ??= [];
        if (!empty($s['beds24_refresh_token'])) $config['beds24']['refresh_token'] = $s['beds24_refresh_token'];
        if (array_key_exists('beds24_enabled', $s)) $config['beds24']['enabled'] = (bool) $s['beds24_enabled'];
        if (!empty($s['beds24_price_field'])) $config['beds24']['price_field'] = $s['beds24_price_field'];
        if (array_key_exists('booking_enabled', $s)) $config['booking_enabled'] = (bool) $s['booking_enabled'];
        return $config;
    }
}
