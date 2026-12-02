<?php
/**
 * GET /rates → kurs untuk tampilan harga perkiraan (USD, AUD, EUR).
 *
 * - Sumber: open.er-api.com (gratis, tanpa kunci), diperbarui maks. 2x sehari dan disimpan di storage/rates.json
 * - Bila sumber tidak bisa dihubungi: pakai simpanan terakhir, lalu angka cadangan di config.php ('currency_rates')
 * - Hanya untuk TAMPILAN. Booking dan pembayaran tetap dalam Rupiah (harga Beds24).
 *
 * Respons: { per: { USD: 16500, ... } }  = jumlah Rupiah untuk 1 unit mata uang
 */
const RATE_CURRENCIES = ['USD', 'AUD', 'EUR'];

function route_rates(array $_p, array $ctx): array
{
    $file = __DIR__ . '/../storage/rates.json';
    $fallback = $ctx['config']['currency_rates'] ?? ['USD' => 16500, 'AUD' => 10800, 'EUR' => 19000];

    $cached = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
    $fresh = is_array($cached) && ($cached['fetched'] ?? 0) > time() - 12 * 3600;

    // bila gagal, jangan coba lagi selama 1 jam (supaya halaman tidak lambat menunggu)
    $failFile = __DIR__ . '/../storage/rates_fail.txt';
    $recentFail = is_file($failFile) && filemtime($failFile) > time() - 3600;
    if (!$fresh && !$recentFail) {
        $live = rates_fetch_live();
        if ($live) {
            $cached = ['per' => $live, 'fetched' => time()];
            @file_put_contents($file, json_encode($cached));
            $fresh = true;
        } else {
            @touch($failFile);
        }
    }

    header('Cache-Control: public, max-age=3600');
    if (is_array($cached) && !empty($cached['per'])) {
        return ['per' => $cached['per'], 'updated' => date('Y-m-d', (int) $cached['fetched']), 'source' => $fresh ? 'live' : 'cache'];
    }
    return ['per' => array_intersect_key($fallback, array_flip(RATE_CURRENCIES)), 'updated' => null, 'source' => 'default'];
}

/** Ambil kurs terbaru; null bila gagal. Hasil: Rupiah per 1 unit. */
function rates_fetch_live(): ?array
{
    $ch = curl_init('https://open.er-api.com/v6/latest/USD');
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 5, CURLOPT_CONNECTTIMEOUT => 3]);
    $resp = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if ($resp === false || $code !== 200) { error_log('[rates] gagal mengambil kurs (HTTP ' . $code . ')'); return null; }
    $data = json_decode((string) $resp, true);
    $r = $data['rates'] ?? null;
    if (($data['result'] ?? '') !== 'success' || empty($r['IDR'])) return null;
    $out = [];
    foreach (RATE_CURRENCIES as $c) {
        if (empty($r[$c])) return null;
        $out[$c] = round((float) $r['IDR'] / (float) $r[$c], 2);
    }
    // pengaman: kurs harus masuk akal (mis. 1 USD antara 5.000 dan 50.000 Rupiah)
    if ($out['USD'] < 5000 || $out['USD'] > 50000) return null;
    return $out;
}
