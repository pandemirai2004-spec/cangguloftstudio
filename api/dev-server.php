<?php
/**
 * Hanya untuk development lokal (pengganti .htaccess):
 *   php -S localhost:8000 api/dev-server.php      (jalankan dari folder root proyek)
 * Lalu frontend (npm run dev) otomatis mem-proxy /api dan /uploads ke localhost:8000.
 * File ini tidak perlu di-upload ke hosting.
 */
$uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
if (str_starts_with($uri, '/uploads/')) {
    $file = realpath(__DIR__ . '/..' . $uri);
    $root = realpath(__DIR__ . '/../uploads');
    if ($file && $root && str_starts_with($file, $root) && is_file($file) && preg_match('/\.(webp|jpe?g|png)$/i', $file)) {
        header('Content-Type: ' . (mime_content_type($file) ?: 'image/webp'));
        header('Cache-Control: public, max-age=31536000');
        readfile($file);
        return true;
    }
    http_response_code(404);
    return true;
}
$_SERVER['SCRIPT_NAME'] = '/api/index.php';
require __DIR__ . '/index.php';
