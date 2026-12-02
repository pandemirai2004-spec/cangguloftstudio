<?php
/**
 * Klien Beds24 API v2 (https://beds24.com/api/v2)
 *
 * Alur auth:
 *  - refresh token (permanen, disimpan di config.php)
 *  - GET /authentication/token  header "refreshToken: ..."  -> token (berlaku ~24 jam)
 *  - Semua request lain pakai header "token: ..."
 * Token di-cache di storage/beds24_token.json supaya tidak minta token tiap request.
 *
 * Nama endpoint/field mengikuti dokumentasi Beds24 v2. Cek ulang di
 * https://beds24.com/api/v2 bila Beds24 mengubah API-nya.
 */
final class Beds24
{
    private string $cacheFile;

    public function __construct(private array $cfg)
    {
        $this->cacheFile = __DIR__ . '/../storage/beds24_token.json';
    }

    public function enabled(): bool
    {
        return !empty($this->cfg['enabled']) && !empty($this->cfg['refresh_token']);
    }

    // ---------------------------------------------------------------
    // Endpoint yang dipakai website
    // ---------------------------------------------------------------

    /**
     * Kolom harga Beds24 yang dipakai website (Admin → Beds24 → Harga & kalender → "Kolom harga").
     * Beds24 punya beberapa baris harga per kamar (price1..price16), mis. "OTA Price" dan "Website Price".
     */
    public function priceField(): string
    {
        $f = (string) ($this->cfg['price_field'] ?? 'price1');
        return preg_match('/^price([1-9]|1[0-6])$/', $f) ? $f : 'price1';
    }

    /** Harga satu entri kalender sesuai kolom terpilih; kosong → pakai price1 sebagai cadangan */
    public static function pickPrice(array $e, string $field = 'price1'): float
    {
        $p = (float) ($e[$field] ?? 0);
        if ($p <= 0) $p = (float) ($e['price1'] ?? $e['price'] ?? 0);
        return $p;
    }

    /**
     * Semua kolom harga yang terisi per kamar untuk satu tanggal (untuk memilih kolom di admin).
     * Return: [beds24RoomId => ['price1' => 1499000, 'price2' => 575000, ...]]
     */
    public function priceColumns(int $propertyId, string $date): array
    {
        $res = $this->request('GET', '/inventory/rooms/calendar', [
            'propertyId' => $propertyId, 'startDate' => $date, 'endDate' => $date,
            'includePrices' => 'true', 'includeLinkedPrices' => 'true',
        ]);
        $out = [];
        foreach ($res['data'] ?? [] as $room) {
            $rid = (int) ($room['roomId'] ?? $room['id'] ?? 0);
            if (!$rid) continue;
            foreach ($room['calendar'] ?? [] as $e) {
                for ($i = 1; $i <= 16; $i++) {
                    $v = (float) ($e["price$i"] ?? 0);
                    if ($v > 0 && !isset($out[$rid]["price$i"])) $out[$rid]["price$i"] = (int) round($v);
                }
            }
        }
        return $out;
    }

    /** Daftar properti + kamar di akun Beds24 (untuk mapping ID di database) */
    public function properties(): array
    {
        return $this->request('GET', '/properties', ['includeAllRooms' => 'true'])['data'] ?? [];
    }

    /**
     * Penawaran harga untuk tanggal & jumlah tamu.
     * Return: [beds24RoomId => ['price' => total harga menginap, 'units' => unit tersedia]]
     */
    public function offers(int $propertyId, string $arrival, string $departure, int $adults, int $children = 0, bool $fresh = false): array
    {
        $query = [
            'propertyId' => $propertyId,
            'arrival'    => $arrival,
            'departure'  => $departure,
            'numAdults'  => $adults,
            'numChildren'=> $children,
        ];
        // Cache singkat agar banyak pengunjung dengan tanggal sama tidak menghabiskan
        // kuota API Beds24 (kuota dipakai bersama dashboard admin). Booking memakai $fresh = true.
        $ttl = (int) ($this->cfg['cache_ttl'] ?? 300);
        $cacheFile = __DIR__ . '/../storage/offers_' . md5(json_encode($query)) . '.json';
        if (!$fresh && $ttl > 0 && is_file($cacheFile) && filemtime($cacheFile) > time() - $ttl) {
            $cached = json_decode((string) file_get_contents($cacheFile), true);
            if (is_array($cached)) return array_combine(array_map("intval", array_keys($cached)), $cached) ?: [];
        }
        $res = $this->request('GET', '/inventory/rooms/offers', $query);
        $out = [];
        foreach ($res['data'] ?? [] as $room) {
            $best = null;
            foreach ($room['offers'] ?? [] as $offer) {
                if (!isset($offer['price'])) continue;
                if ($best === null || $offer['price'] < $best['price']) $best = $offer;
            }
            if ($best) {
                $out[(int) $room['roomId']] = [
                    'price' => (float) $best['price'],
                    'units' => (int) ($best['unitsAvailable'] ?? 1),
                    'offer' => $best['offerName'] ?? null,
                ];
            }
        }
        if ($ttl > 0) @file_put_contents($cacheFile, json_encode($out));
        return $out;
    }

    /**
     * Harga terendah per kamar dari kalender Beds24 (price1 per malam) dalam rentang tanggal.
     * Dipakai Sinkron Beds24 untuk "harga mulai dari". Hanya MEMBACA kalender.
     * Return: [beds24RoomId => harga terendah > 0]. Kamar tanpa harga tidak ikut.
     */
    public function calendarMinPrices(int $propertyId, string $from, string $to): array
    {
        $res = $this->request('GET', '/inventory/rooms/calendar', [
            'propertyId'    => $propertyId,
            'startDate'     => $from,
            'endDate'       => $to,
            'includePrices' => 'true',
            // kamar yang harganya dihitung dari kamar lain (mis. 95% / 120% dari Superior Double)
            // harus memakai harga hasil hitungan, bukan harga lama yang tersimpan di kamar itu
            'includeLinkedPrices' => 'true',
        ]);
        $out = [];
        foreach ($res['data'] ?? [] as $room) {
            $rid = (int) ($room['roomId'] ?? $room['id'] ?? 0);
            if (!$rid) continue;
            foreach ($room['calendar'] ?? [] as $day) {
                $p = self::pickPrice($day, $this->priceField());
                if ($p > 0 && (!isset($out[$rid]) || $p < $out[$rid])) $out[$rid] = $p;
            }
        }
        return array_map(fn($p) => (int) round($p), $out);
    }

    /**
     * Harga per malam "hari ini" per kamar dari kalender Beds24 (price1, termasuk harga yang terhubung ke kamar lain).
     * Dipakai sinkron harga: website menampilkan harga persis seperti di kalender Beds24 untuk malam ini.
     * Kalau malam ini kamar tidak dijual / harganya kosong, dipakai tanggal terdekat sesudahnya yang ada harganya.
     * Return: [beds24RoomId => ['price' => int, 'date' => 'Y-m-d']]. Kamar tanpa harga sama sekali tidak ikut.
     */
    public function calendarTodayPrices(int $propertyId, string $from, string $to): array
    {
        $res = $this->request('GET', '/inventory/rooms/calendar', [
            'propertyId'          => $propertyId,
            'startDate'           => $from,
            'endDate'             => $to,
            'includePrices'       => 'true',
            'includeLinkedPrices' => 'true',
        ]);
        $out = [];
        foreach ($res['data'] ?? [] as $room) {
            $rid = (int) ($room['roomId'] ?? $room['id'] ?? 0);
            if (!$rid) continue;
            foreach ($room['calendar'] ?? [] as $day) {
                $p = self::pickPrice($day, $this->priceField());
                if ($p <= 0) continue;
                // satu entri bisa mewakili rentang tanggal (from..to); ambil tanggal paling awal yang >= $from
                $date = (string) ($day['from'] ?? $day['date'] ?? $from);
                if ($date < $from) $date = $from;
                if (!isset($out[$rid]) || $date < $out[$rid]['date']) $out[$rid] = ['price' => (int) round($p), 'date' => $date];
            }
        }
        return $out;
    }

    /**
     * Kalender lengkap per kamar: harga per malam, unit tersedia, minimal menginap, tutup/tidak.
     * HANYA MEMBACA (GET /inventory/rooms/calendar). Rentang panjang diambil per 90 hari.
     * Return: [beds24RoomId => ['Y-m-d' => ['price' => ?int, 'units' => ?int, 'min_stay' => ?int, 'closed' => bool]]]
     */
    public function calendar(int $propertyId, string $from, string $to): array
    {
        $out = [];
        $start = new DateTimeImmutable($from);
        $end = new DateTimeImmutable($to);
        while ($start <= $end) {
            $chunkEnd = min($end, $start->modify('+89 day'));
            $res = $this->request('GET', '/inventory/rooms/calendar', [
                'propertyId'          => $propertyId,
                'startDate'           => $start->format('Y-m-d'),
                'endDate'             => $chunkEnd->format('Y-m-d'),
                'includePrices'       => 'true',
                'includeLinkedPrices' => 'true',
                'includeNumAvail'     => 'true',
                'includeMinStay'      => 'true',
                'includeOverride'     => 'true',
            ]);
            foreach (self::expandCalendar($res['data'] ?? [], $start->format('Y-m-d'), $chunkEnd->format('Y-m-d'), $this->priceField()) as $rid => $days) {
                $out[$rid] = ($out[$rid] ?? []) + $days;
            }
            $start = $chunkEnd->modify('+1 day');
        }
        return $out;
    }

    /**
     * Ubah respons kalender Beds24 (entri berupa rentang from..to) menjadi satu baris per tanggal.
     * Dipisah supaya bisa dites tanpa koneksi ke Beds24.
     */
    public static function expandCalendar(array $rooms, string $from, string $to, string $priceField = 'price1'): array
    {
        $out = [];
        foreach ($rooms as $room) {
            $rid = (int) ($room['roomId'] ?? $room['id'] ?? 0);
            if (!$rid) continue;
            foreach ($room['calendar'] ?? [] as $e) {
                $a = (string) ($e['from'] ?? $e['date'] ?? '');
                $b = (string) ($e['to'] ?? $a);
                if ($a === '') continue;
                if ($a < $from) $a = $from;
                if ($b > $to) $b = $to;
                $price = self::pickPrice($e, $priceField);
                $override = strtolower((string) ($e['override'] ?? 'none'));
                $row = [
                    'price'    => $price > 0 ? (int) round($price) : null,
                    'units'    => isset($e['numAvail']) ? max(0, (int) $e['numAvail']) : null,
                    'min_stay' => isset($e['minStay']) ? max(0, (int) $e['minStay']) : null,
                    'closed'   => in_array($override, ['blackout', 'closed'], true),
                ];
                for ($d = new DateTimeImmutable($a); $d->format('Y-m-d') <= $b; $d = $d->modify('+1 day')) {
                    $key = $d->format('Y-m-d');
                    // entri berikutnya untuk tanggal yang sama melengkapi data yang kosong
                    $out[$rid][$key] = isset($out[$rid][$key])
                        ? array_merge($out[$rid][$key], array_filter($row, fn($v) => $v !== null && $v !== false))
                        : $row;
                }
            }
        }
        return $out;
    }

    /** Status satu booking (hanya booking yang dibuat website ini). Return mis. 'request', 'confirmed', 'cancelled'. */
    public function bookingStatus(int $bookingId): ?string
    {
        $res = $this->request('GET', '/bookings', ['id' => $bookingId, 'status' => self::ALL_STATUSES]);
        return $res['data'][0]['status'] ?? null;
    }

    /**
     * Ubah STATUS booking yang dibuat website ini di Beds24 (mis. dikonfirmasi / dibatalkan dari admin website).
     * Hanya field 'status' yang dikirim: tanggal, harga, dan data tamu di Beds24 tidak disentuh.
     */
    public function updateBookingStatus(int $bookingId, string $status): void
    {
        if ($bookingId <= 0 || !in_array($status, ['request', 'new', 'confirmed', 'cancelled'], true)) {
            throw new RuntimeException('Status Beds24 tidak dikenal: ' . $status);
        }
        $res = $this->request('POST', '/bookings', [], [['id' => $bookingId, 'status' => $status]]);
        $first = $res[0] ?? [];
        if (($first['success'] ?? false) !== true) {
            throw new RuntimeException('Beds24 menolak perubahan status: ' . mb_substr(json_encode($first['errors'] ?? $first), 0, 300));
        }
        // pastikan benar-benar berubah (Beds24 bisa menjawab sukses tapi tidak mengaktifkan lagi booking yang sudah dibatalkan)
        $now = strtolower((string) $this->bookingStatus($bookingId));
        $same = $now === $status || (in_array($status, ['request', 'new'], true) && in_array($now, ['request', 'new'], true));
        if ($now !== '' && !$same) {
            throw new RuntimeException("Beds24 tidak mengubah status (sekarang: $now). Booking yang sudah dibatalkan di Beds24 harus diaktifkan lagi langsung di Beds24.");
        }
    }

    /** Semua status booking Beds24. Tanpa filter ini, GET /bookings tidak selalu mengembalikan booking yang dibatalkan. */
    private const ALL_STATUSES = ['confirmed', 'request', 'new', 'cancelled', 'black', 'inquiry'];

    /** Status booking Beds24 berdasarkan ID. Return [beds24Id => 'confirmed', ...] (booking yang dibatalkan ikut) */
    public function bookingStatusesById(array $ids): array
    {
        $out = [];
        foreach (array_chunk(array_values(array_unique(array_map('intval', $ids))), 50) as $chunk) {
            $res = $this->request('GET', '/bookings', ['id' => $chunk, 'status' => self::ALL_STATUSES]);
            foreach ($res['data'] ?? [] as $b) {
                if (isset($b['id'])) $out[(int) $b['id']] = strtolower((string) ($b['status'] ?? ''));
            }
        }
        return $out;
    }

    /** Buat booking di Beds24. Return ID booking Beds24. */
    public function createBooking(array $b): int
    {
        $payload = [[
            'roomId'    => (int) $b['roomId'],
            'status'    => in_array($this->cfg['booking_status'] ?? '', ['request', 'new', 'confirmed'], true) ? $this->cfg['booking_status'] : 'request',
            'arrival'   => $b['arrival'],
            'departure' => $b['departure'],
            'numAdult'  => (int) $b['adults'],
            'numChild'  => (int) $b['children'],
            'firstName' => $b['firstName'],
            'lastName'  => $b['lastName'],
            'email'     => $b['email'],
            'mobile'    => $b['phone'],
            'country'   => $b['country'] ?? '',
            'price'     => (float) $b['total'],
            'notes'     => $b['notes'] ?? '',
            'referer'   => 'cangguloftstudio.com',
            'apiReference' => $b['bookingCode'],
        ]];
        // PENGAMAN: hanya membuat booking BARU. Payload tanpa 'id' = Beds24 membuat booking baru,
        // bukan mengubah booking yang sudah ada.
        unset($payload[0]['id'], $payload[0]['bookId']);
        $res = $this->request('POST', '/bookings', [], $payload);
        $first = $res[0] ?? [];
        if (empty($first['success'])) {
            throw new RuntimeException('Beds24 menolak booking: ' . json_encode($first));
        }
        return (int) ($first['new']['id'] ?? 0);
    }

    // ---------------------------------------------------------------
    // Koneksi (dipakai Admin → Beds24 → Koneksi)
    // ---------------------------------------------------------------

    /** Tukar INVITE CODE (Beds24: Settings > Marketplace > API) menjadi refresh token. Invite code hanya bisa dipakai sekali. */
    public function exchangeInviteCode(string $code): string
    {
        // kode yang disalin bisa terpotong baris/spasi: buang semua spasi & enter
        $res = $this->raw('GET', '/authentication/setup', [], null, ['code: ' . preg_replace('/\s+/', '', $code)]);
        $refresh = (string) ($res['refreshToken'] ?? '');
        if ($refresh === '') throw new RuntimeException('Beds24 tidak mengembalikan refresh token');
        return $refresh;
    }

    /** Pastikan refresh token bisa dipakai (minta token akses baru). Melempar exception bila tidak valid. */
    public function verify(): void
    {
        $this->token(true);
    }

    /** Hapus token akses & cache harga yang tersimpan (dipakai saat token diganti/dihapus) */
    public static function clearCache(): void
    {
        $dir = __DIR__ . '/../storage/';
        foreach ([$dir . 'beds24_token.json', ...(glob($dir . 'offers_*.json') ?: [])] as $f) if (is_file($f)) @unlink($f);
    }

    // ---------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------

    private function token(bool $force = false): string
    {
        if (!$force && is_file($this->cacheFile)) {
            $c = json_decode((string) file_get_contents($this->cacheFile), true);
            if (!empty($c['token']) && ($c['expires'] ?? 0) > time() + 300) return $c['token'];
        }
        $res = $this->raw('GET', '/authentication/token', [], null, ['refreshToken: ' . $this->cfg['refresh_token']]);
        if (empty($res['token'])) throw new RuntimeException('Gagal ambil token Beds24');
        @file_put_contents($this->cacheFile, json_encode([
            'token'   => $res['token'],
            'expires' => time() + (int) ($res['expiresIn'] ?? 86400),
        ]));
        return $res['token'];
    }

    private function request(string $method, string $path, array $query = [], ?array $body = null): array
    {
        try {
            return $this->raw($method, $path, $query, $body, ['token: ' . $this->token()]);
        } catch (Beds24AuthError) {
            // token kadaluarsa -> minta baru sekali lagi
            return $this->raw($method, $path, $query, $body, ['token: ' . $this->token(true)]);
        }
    }

    /**
     * PENGAMAN: daftar SATU-SATUNYA panggilan yang boleh dilakukan website ke Beds24.
     * Website tidak boleh mengubah harga/kalender atau menghapus apa pun.
     * POST /bookings hanya dipakai untuk: membuat booking baru, dan mengubah STATUS booking yang dibuat website ini.
     * Panggilan lain otomatis ditolak sebelum dikirim.
     */
    private const ALLOWED = [
        'GET /authentication/setup',       // tukar invite code -> refresh token (Admin → Beds24)
        'GET /authentication/token',
        'GET /properties',
        'GET /inventory/rooms/offers',
        'GET /inventory/rooms/calendar',   // hanya membaca harga & kalender (Admin → Beds24)
        'GET /bookings',
        'POST /bookings',
    ];

    /** Query string gaya Beds24: daftar diulang tanpa [] (status=new&status=cancelled) */
    private static function query(array $q): string
    {
        $parts = [];
        foreach ($q as $k => $v) {
            foreach (is_array($v) ? $v : [$v] as $one) {
                if (is_bool($one)) $one = $one ? 'true' : 'false';
                $parts[] = rawurlencode((string) $k) . '=' . rawurlencode((string) $one);
            }
        }
        return implode('&', $parts);
    }

    private function raw(string $method, string $path, array $query, ?array $body, array $headers): array
    {
        if (!in_array("$method $path", self::ALLOWED, true)) {
            throw new RuntimeException("Panggilan Beds24 tidak diizinkan: $method $path");
        }
        $url = rtrim($this->cfg['base_url'], '/') . $path . ($query ? '?' . self::query($query) : '');
        $ch = curl_init($url);
        $headers[] = 'Accept: application/json';
        if ($body !== null) $headers[] = 'Content-Type: application/json';
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST  => $method,
            CURLOPT_HTTPHEADER     => $headers,
            CURLOPT_TIMEOUT        => (int) ($this->cfg['timeout'] ?? 15),
            CURLOPT_POSTFIELDS     => $body !== null ? json_encode($body) : null,
        ]);
        $resp = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err  = curl_error($ch);

        if ($resp === false) throw new RuntimeException("Beds24 tidak bisa dihubungi: $err");
        if ($code === 401) throw new Beds24AuthError('Token Beds24 tidak valid');
        $data = json_decode($resp, true);
        if ($code >= 400 || !is_array($data)) {
            throw new RuntimeException("Beds24 error HTTP $code: " . substr((string) $resp, 0, 300));
        }
        // Beds24 kadang menjawab HTTP 200 tapi {"success":false,"error":"..."} (mis. izin/scope kurang)
        if (array_key_exists('success', $data) && $data['success'] === false) {
            throw new RuntimeException('Beds24 menolak: ' . substr((string) ($data['error'] ?? $data['message'] ?? json_encode($data)), 0, 300));
        }
        return $data;
    }
}

final class Beds24AuthError extends RuntimeException {}
