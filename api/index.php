<?php
/**
 * Canggu Loft Studio API — titik masuk tunggal.
 * Semua URL /api/* diarahkan ke file ini oleh .htaccess.
 */
declare(strict_types=1);

date_default_timezone_set('Asia/Makassar');
ini_set('display_errors', '0');

require __DIR__ . '/lib/Http.php';
require __DIR__ . '/lib/Db.php';
require __DIR__ . '/lib/Beds24.php';
require __DIR__ . '/lib/Stay.php';
require __DIR__ . '/lib/Beds24Sync.php';
require __DIR__ . '/lib/Settings.php';
require __DIR__ . '/lib/Mailer.php';
require __DIR__ . '/lib/Lang.php';
require __DIR__ . '/lib/Auth.php';
require __DIR__ . '/lib/Images.php';

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    Http::json(['error' => 'config.php belum dibuat. Salin config.example.php menjadi config.php'], 500);
}
$config = Settings::apply(require $configFile); // token Beds24 & saklar dari Admin → Beds24
Http::cors($config['allowed_origins'] ?? []);
Lang::detect();
if (str_contains($_SERVER['REQUEST_URI'] ?? '', '/admin/')) header('Cache-Control: no-store');

// --- Path relatif terhadap folder api/ -------------------------------
$uri    = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$base   = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '')), '/');
$path   = '/' . trim(substr($uri, strlen($base)), '/');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

$beds24 = new Beds24($config['beds24'] ?? []);
$stay   = new Stay($beds24, $config['beds24'] ?? []);

require __DIR__ . '/routes/catalog.php';
require __DIR__ . '/routes/booking.php';
require __DIR__ . '/routes/admin.php';
require __DIR__ . '/routes/admin_site.php';
require __DIR__ . '/routes/admin_beds24.php';
require __DIR__ . '/routes/rates.php';
require __DIR__ . '/routes/admin_gallery.php';

/** @var array<string, callable> $routes  "METHOD /pola/{param}" => handler */
$routes = [
    'GET /'                           => fn() => ['name' => 'Canggu Loft Studio API', 'status' => 'ok'],
    'GET /health'                     => fn() => ['status' => 'ok', 'beds24' => $beds24->enabled(), 'photos' => function_exists('imagewebp'), 'time' => date('c')],
    'GET /areas'                      => 'route_areas',
    'GET /properties'                 => 'route_properties',
    'GET /properties/{slug}'          => 'route_property_detail',
    'GET /availability'               => 'route_availability',
    'GET /calendar'                   => 'route_calendar',
    'GET /promotions'                 => 'route_promotions',
    'GET /gallery'                    => 'route_gallery',
    'GET /rates'                      => 'route_rates',
    'POST /promotions/validate'       => 'route_promo_validate',
    'POST /bookings'                  => 'route_booking_create',
    'GET /bookings/{code}'            => 'route_booking_show',
    'POST /bookings/{code}/cancel-request' => 'route_booking_cancel_request',
    'POST /contact'                   => 'route_contact',
    'GET /beds24/webhook'             => 'route_beds24_webhook',
    'POST /beds24/webhook'            => 'route_beds24_webhook',
    'GET /admin/beds24/properties'    => 'route_admin_beds24_properties',
    'POST /admin/beds24/retry'        => 'route_admin_beds24_retry',

    // --- Admin website (login staf) ---
    'GET /admin/status'               => 'route_admin_status',
    'POST /admin/setup'               => 'route_admin_setup',
    'POST /admin/login'               => 'route_admin_login',
    'POST /admin/logout'              => 'route_admin_logout',
    'POST /admin/me/password'         => 'route_admin_change_password',
    'GET /admin/properties'           => 'route_admin_properties',
    'POST /admin/properties'          => 'route_admin_property_create',
    'POST /admin/properties/{id}/rooms'        => 'route_admin_room_create',
    'GET /admin/properties/{id}'      => 'route_admin_property_show',
    'POST /admin/properties/{id}'     => 'route_admin_property_update',
    'POST /admin/properties/{id}/photos'       => 'route_admin_photos_upload',
    'POST /admin/properties/{id}/photos/order' => 'route_admin_photos_order',
    'POST /admin/photos/{id}'         => 'route_admin_photo_update',
    'POST /admin/photos/{id}/cover'   => 'route_admin_photo_cover',
    'POST /admin/photos/{id}/delete'  => 'route_admin_photo_delete',
    'GET /admin/gallery'              => 'route_admin_gallery_list',
    'POST /admin/gallery'             => 'route_admin_gallery_upload',
    'POST /admin/gallery/order'       => 'route_admin_gallery_order',
    'POST /admin/gallery/{id}'        => 'route_admin_gallery_update',
    'POST /admin/gallery/{id}/delete' => 'route_admin_gallery_delete',
    'POST /admin/rooms/{id}'          => 'route_admin_room_update',
    'POST /admin/amenities'           => 'route_admin_amenity_save',
    'GET /admin/promotions'           => 'route_admin_promotions',
    'POST /admin/promotions'          => 'route_admin_promotion_save',
    'GET /admin/bookings'             => 'route_admin_bookings',
    'POST /admin/bookings/{id}'       => 'route_admin_booking_update',
    'POST /admin/bookings/{id}/push'  => 'route_admin_booking_push',
    'POST /admin/bookings/{id}/delete' => 'route_admin_booking_delete',
    'GET /admin/beds24/webhook'       => 'route_admin_beds24_webhook',
    'GET /admin/messages'             => 'route_admin_messages',
    'POST /admin/messages/{id}/read'  => 'route_admin_message_read',
    'GET /admin/users'                => 'route_admin_users',
    'POST /admin/users'               => 'route_admin_user_save',
    'GET /admin/audit'                => 'route_admin_audit',
    'GET /admin/beds24/sync'          => 'route_admin_beds24_sync_preview',
    'POST /admin/beds24/sync'         => 'route_admin_beds24_sync_apply',
    'GET /admin/beds24/overview'      => 'route_admin_beds24_overview',
    'POST /admin/beds24/test'         => 'route_admin_beds24_test',
    'POST /admin/beds24/calendar/sync' => 'route_admin_beds24_calendar_sync',
    'GET /admin/beds24/calendar'      => 'route_admin_beds24_calendar',
    'GET /admin/beds24/bookings'      => 'route_admin_beds24_bookings',
    'POST /admin/beds24/bookings/send' => 'route_admin_beds24_bookings_send',
    'GET /admin/beds24/credentials'   => 'route_admin_beds24_credentials',
    'POST /admin/beds24/credentials'  => 'route_admin_beds24_credentials_save',
    'POST /admin/beds24/credentials/delete' => 'route_admin_beds24_credentials_delete',
    'POST /admin/beds24/switches'     => 'route_admin_beds24_switches',
    'POST /admin/beds24/auto-setup'   => 'route_admin_beds24_auto_setup',
    'GET /admin/beds24/price-fields'  => 'route_admin_beds24_price_fields',
    'POST /admin/beds24/price-field'  => 'route_admin_beds24_price_field_save',
];

try {
    Db::connect($config['db']);
    // sinkron Beds24 otomatis (tanpa cron) — berjalan setelah respons terkirim, maks. sekali per auto_sync_minutes
    if ($method === 'GET') Beds24Sync::scheduleAutoSync($beds24, $config['beds24'] ?? []);
    foreach ($routes as $pattern => $handler) {
        [$m, $p] = explode(' ', $pattern, 2);
        if ($m !== $method) continue;
        $regex = '#^' . preg_replace('#\{(\w+)\}#', '(?P<$1>[^/]+)', $p) . '$#';
        if (preg_match($regex, $path, $match)) {
            $params = array_filter($match, 'is_string', ARRAY_FILTER_USE_KEY);
            $ctx = compact('config', 'beds24', 'stay');
            Http::json($handler($params, $ctx));
        }
    }
    Http::json(['error' => Lang::t('Endpoint tidak ditemukan')], 404);
} catch (HttpError $e) {
    Http::json(['error' => Lang::t($e->getMessage())] + ($e->details ? ['details' => array_map([Lang::class, 't'], $e->details)] : []), $e->status);
} catch (PDOException $e) {
    error_log('[db] ' . $e->getMessage());
    Http::json(['error' => Lang::t('Database bermasalah. Coba lagi nanti.')], 500);
} catch (Throwable $e) {
    error_log('[api] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    Http::json(['error' => Lang::t('Terjadi kesalahan server.')], 500);
}

// ---------------------------------------------------------------------
// Helper bersama
// ---------------------------------------------------------------------

/** Batasi request POST per IP (anti spam sederhana, berbasis file) */
function rate_limit(string $bucket, int $max, int $seconds): void
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $file = __DIR__ . '/storage/rl_' . $bucket . '_' . md5($ip) . '.json';
    $now = time();
    $hits = is_file($file) ? (json_decode((string) file_get_contents($file), true) ?: []) : [];
    $hits = array_values(array_filter($hits, fn($t) => $t > $now - $seconds));
    if (count($hits) >= $max) throw new HttpError('Terlalu banyak permintaan. Coba lagi nanti.', 429);
    $hits[] = $now;
    @file_put_contents($file, json_encode($hits));
}

function require_admin(array $config): void
{
    $key = $_SERVER['HTTP_X_ADMIN_KEY'] ?? '';
    $expected = (string) ($config['admin_key'] ?? '');
    if ($expected === '' || str_starts_with($expected, 'GANTI') || !hash_equals($expected, $key)) {
        throw new HttpError('Tidak diizinkan', 401);
    }
}
