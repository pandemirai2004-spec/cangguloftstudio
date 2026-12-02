<?php
/**
 * Sinkron Beds24 ↔ website (dipakai Admin → Beds24 dan cron/sync-beds24.php).
 *
 * Arah data:
 *   Beds24 → website : harga per malam & kalender (unit tersedia, minimal menginap, tanggal tutup)
 *                      disalin ke tabel room_calendar.
 *   website → Beds24 : booking baru dari website (POST /bookings, status 'request' atau sesuai config).
 *
 * PENGAMAN: website tidak pernah mengubah harga/kalender di Beds24 dan tidak mengubah/membatalkan
 * booking yang sudah ada (lihat daftar ALLOWED di lib/Beds24.php).
 */
final class Beds24Sync
{
    /** Catat satu kali proses sinkron (dilihat di Admin → Beds24 → Riwayat) */
    public static function log(string $type, bool $ok, array $summary, ?array $user = null): void
    {
        try {
            Db::exec('INSERT INTO beds24_sync_log (type, ok, summary, user_name) VALUES (?,?,?,?)',
                [$type, $ok ? 1 : 0, json_encode($summary, JSON_UNESCAPED_UNICODE), $user['name'] ?? 'cron']);
            Db::exec('DELETE FROM beds24_sync_log WHERE id < (SELECT id FROM (SELECT id FROM beds24_sync_log ORDER BY id DESC LIMIT 1 OFFSET 300) x)');
        } catch (Throwable $e) {
            error_log('[beds24-log] ' . $e->getMessage());
        }
    }

    /** Waktu sinkron kalender terakhir yang berhasil (null = belum pernah) */
    public static function lastCalendarSync(): ?string
    {
        $r = Db::one("SELECT created_at FROM beds24_sync_log WHERE type = 'calendar' AND ok = 1 ORDER BY id DESC LIMIT 1");
        return $r['created_at'] ?? null;
    }

    /** Kalender dianggap segar bila sinkron terakhir belum lebih lama dari max_age_hours (config beds24.calendar_max_age_hours) */
    public static function calendarFresh(array $cfg): bool
    {
        $last = self::lastCalendarSync();
        $hours = (float) ($cfg['calendar_max_age_hours'] ?? 12);
        return $last !== null && strtotime($last) > time() - (int) ($hours * 3600);
    }

    /**
     * Ambil harga & kalender dari Beds24 untuk semua kamar yang punya ID Beds24.
     * @return array ringkasan: rooms, days, from, to, prices (harga mulai yang berubah), failed
     */
    public static function syncCalendar(Beds24 $beds24, int $days = 365, ?array $user = null): array
    {
        if (!$beds24->enabled()) throw new HttpError('Beds24 belum tersambung. Isi token di Admin → Beds24 → Ringkasan → Koneksi.', 400);
        $days = max(7, min(730, $days));
        $from = date('Y-m-d');
        $to = date('Y-m-d', strtotime('+' . ($days - 1) . ' days'));
        $sum = ['from' => $from, 'to' => $to, 'rooms' => 0, 'days' => 0, 'prices' => 0, 'failed' => [], 'unmapped' => []];

        $props = Db::all('SELECT id, name, beds24_property_id, base_price FROM properties WHERE beds24_property_id IS NOT NULL AND is_active = 1');
        if (!$props) throw new HttpError('Belum ada properti yang punya ID Beds24. Jalankan dulu tab "Tipe room & ID".', 400);

        foreach ($props as $p) {
            $rooms = Db::all('SELECT id, name, beds24_room_id, base_price FROM rooms WHERE property_id = ? AND is_active = 1', [$p['id']]);
            foreach ($rooms as $r) if (!$r['beds24_room_id']) $sum['unmapped'][] = $r['name'];
            try {
                $cal = $beds24->calendar((int) $p['beds24_property_id'], $from, $to);
            } catch (Throwable $e) {
                error_log('[beds24-calendar] ' . $p['name'] . ': ' . $e->getMessage());
                $sum['failed'][] = $p['name'];
                continue;
            }
            $pdo = Db::pdo();
            $pdo->beginTransaction();
            try {
                foreach ($rooms as $r) {
                    $roomDays = $r['beds24_room_id'] ? ($cal[(int) $r['beds24_room_id']] ?? null) : null;
                    if ($roomDays === null) continue;
                    Db::exec('DELETE FROM room_calendar WHERE room_id = ? AND date BETWEEN ? AND ?', [$r['id'], $from, $to]);
                    $rows = [];
                    foreach ($roomDays as $date => $d) {
                        $rows[] = [$r['id'], $date, $d['price'], $d['units'], $d['min_stay'], $d['closed'] ? 1 : 0];
                    }
                    foreach (array_chunk($rows, 200) as $chunk) {
                        $ph = implode(',', array_fill(0, count($chunk), '(?,?,?,?,?,?,NOW())'));
                        Db::exec("INSERT INTO room_calendar (room_id, date, price, units, min_stay, closed, synced_at) VALUES $ph", array_merge(...$chunk));
                    }
                    $sum['rooms']++;
                    $sum['days'] += count($rows);

                    // "harga mulai" kamar = harga malam ini (atau tanggal terdekat yang ada harganya)
                    $first = null;
                    foreach ($roomDays as $d) if ($d['price']) { $first = $d['price']; break; }
                    if ($first && $first !== (int) $r['base_price']) {
                        Db::exec('UPDATE rooms SET base_price = ? WHERE id = ?', [$first, $r['id']]);
                        $sum['prices']++;
                    }
                }
                $min = Db::one('SELECT MIN(base_price) m FROM rooms WHERE property_id = ? AND is_active = 1 AND base_price > 0', [$p['id']]);
                if ($min && $min['m'] !== null && (int) $min['m'] !== (int) $p['base_price']) {
                    Db::exec('UPDATE properties SET base_price = ? WHERE id = ?', [(int) $min['m'], $p['id']]);
                }
                $pdo->commit();
            } catch (Throwable $e) {
                $pdo->rollBack();
                throw $e;
            }
        }
        // data kalender lama (tanggal yang sudah lewat) dibuang
        Db::exec('DELETE FROM room_calendar WHERE date < ?', [date('Y-m-d', strtotime('-7 days'))]);

        self::log('calendar', !$sum['failed'] && $sum['rooms'] > 0, $sum, $user);
        return $sum;
    }

    /**
     * Kirim booking website ke Beds24.
     * $onlyId = satu booking tertentu; tanpa itu = semua yang 'pending'/'failed' (maks $limit).
     * Booking yang sudah 'sent' tidak pernah dikirim dua kali.
     */
    public static function pushBookings(Beds24 $beds24, ?int $onlyId = null, int $limit = 20, ?array $user = null): array
    {
        if (!$beds24->enabled()) throw new HttpError('Beds24 belum tersambung. Isi token di Admin → Beds24 → Ringkasan → Koneksi.', 400);
        $sql = "SELECT b.*, r.beds24_room_id FROM bookings b JOIN rooms r ON r.id = b.room_id
                WHERE b.beds24_sync IN ('pending','failed','skipped') AND b.beds24_booking_id IS NULL AND b.status <> 'cancelled'";
        $params = [];
        if ($onlyId) { $sql .= ' AND b.id = ?'; $params[] = $onlyId; }
        else $sql .= " AND b.check_out >= CURDATE()";
        $rows = Db::all($sql . ' ORDER BY b.id LIMIT ' . max(1, min(100, $limit)), $params);
        if ($onlyId && !$rows) throw new HttpError('Booking ini sudah terkirim, dibatalkan, atau tidak ditemukan.', 409);

        $sent = 0; $failed = 0; $skipped = 0; $items = [];
        foreach ($rows as $b) {
            if (!$b['beds24_room_id']) {
                $skipped++;
                Db::exec("UPDATE bookings SET beds24_sync = 'failed', beds24_response = ? WHERE id = ?", ['Loft belum punya ID Beds24 (Admin → Beds24 → Tipe room & ID).', $b['id']]);
                $items[] = ['booking_code' => $b['booking_code'], 'beds24_sync' => 'failed'];
                continue;
            }
            sync_booking_to_beds24($b, ['beds24_room_id' => $b['beds24_room_id']], $beds24);
            $now = Db::one('SELECT booking_code, beds24_sync, beds24_booking_id, beds24_response FROM bookings WHERE id = ?', [$b['id']]);
            $now['beds24_sync'] === 'sent' ? $sent++ : $failed++;
            $items[] = $now;
        }
        $sum = ['checked' => count($rows), 'sent' => $sent, 'failed' => $failed, 'skipped' => $skipped];
        if ($rows) self::log('bookings', $failed === 0 && $skipped === 0, $sum, $user);
        return $sum + ['items' => $items];
    }

    /** Unit yang sudah dibooking via website tapi belum tercatat di Beds24 (belum terkirim) pada satu malam */
    public static function unsentUnits(int $roomId, string $date): int
    {
        $r = Db::one("SELECT COUNT(*) n FROM bookings WHERE room_id = ? AND status <> 'cancelled' AND beds24_sync <> 'sent'
                      AND check_in <= ? AND check_out > ?", [$roomId, $date, $date]);
        return (int) ($r['n'] ?? 0);
    }

    /**
     * Quote satu kamar dari kalender hasil sinkron.
     * Return null bila kalender belum lengkap untuk semua malam (website lalu memakai sumber lain).
     */
    public static function quoteFromCalendar(int $roomId, string $ci, int $nights): ?array
    {
        $co = date('Y-m-d', strtotime("$ci +$nights days"));
        $rows = Db::all('SELECT date, price, units, min_stay, closed FROM room_calendar WHERE room_id = ? AND date >= ? AND date < ? ORDER BY date', [$roomId, $ci, $co]);
        if (count($rows) < $nights) return null;
        $total = 0; $units = PHP_INT_MAX; $closed = false;
        foreach ($rows as $d) {
            if (!$d['price']) return null;
            $total += (int) $d['price'];
            $free = ($d['units'] === null ? 1 : (int) $d['units']) - self::unsentUnits($roomId, $d['date']);
            $units = min($units, max(0, $free));
            if ((int) $d['closed']) $closed = true;
        }
        $minStay = (int) ($rows[0]['min_stay'] ?? 0);
        return [
            'total' => $total,
            'units' => $closed ? 0 : $units,
            'min_stay' => $minStay,
            'min_stay_ok' => $minStay <= 1 || $nights >= $minStay,
        ];
    }

    // =================================================================
    // Sinkron otomatis tanpa cron: dipicu saat website/admin dibuka
    // =================================================================

    /**
     * Bila kalender sudah lebih tua dari beds24.auto_sync_minutes (default 60), daftarkan sinkron
     * yang berjalan SETELAH respons dikirim ke pengunjung (tidak memperlambat halaman di hosting).
     * Dijaga file kunci supaya tidak jalan bersamaan & tidak dicoba terus saat Beds24 error.
     */
    public static function scheduleAutoSync(Beds24 $beds24, array $cfg): void
    {
        $minutes = (int) ($cfg['auto_sync_minutes'] ?? 60);
        if ($minutes <= 0 || !$beds24->enabled()) return;
        $stamp = __DIR__ . '/../storage/autosync.stamp';
        if (is_file($stamp) && filemtime($stamp) > time() - $minutes * 60) return; // baru dicoba
        try {
            $last = self::lastCalendarSync();
            if ($last && strtotime($last) > time() - $minutes * 60) return;
            if (!Db::one('SELECT id FROM rooms WHERE beds24_room_id IS NOT NULL AND is_active = 1 LIMIT 1')) return;
        } catch (Throwable) { return; }
        register_shutdown_function(function () use ($beds24, $cfg, $stamp) {
            if (function_exists('fastcgi_finish_request')) @fastcgi_finish_request();
            $lock = @fopen(__DIR__ . '/../storage/autosync.lock', 'c');
            if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return;
            @touch($stamp);
            @set_time_limit(120);
            ignore_user_abort(true);
            try {
                self::syncCalendar($beds24, (int) ($cfg['calendar_days'] ?? 365), ['name' => 'otomatis']);
            } catch (Throwable $e) {
                error_log('[beds24-auto] kalender: ' . $e->getMessage());
                self::log('calendar', false, ['error' => mb_substr($e->getMessage(), 0, 300)], ['name' => 'otomatis']);
            }
            try {
                if (function_exists('sync_booking_to_beds24')) self::pushBookings($beds24, null, 20, ['name' => 'otomatis']);
            } catch (Throwable $e) { error_log('[beds24-auto] booking: ' . $e->getMessage()); }
            try { self::pullStatuses($beds24, true); } catch (Throwable $e) { error_log('[beds24-auto] status: ' . $e->getMessage()); }
            flock($lock, LOCK_UN);
            fclose($lock);
        });
    }

    // =================================================================
    // STATUS BOOKING dua arah (sama seperti Canggu Social House)
    //   website → Beds24 : admin mengubah status di Admin → Booking masuk
    //   Beds24 → website : webhook Beds24, saat admin membuka Booking masuk, dan sinkron otomatis
    // =================================================================

    /** Status di website: pending=Baru, confirmed=Dikonfirmasi, completed=Selesai, cancelled=Dibatalkan (paid = data lama) */
    public const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

    /** Kolom tambahan booking (dibuat otomatis, tidak perlu migrasi manual) */
    public static function ensureBookingSchema(): void
    {
        static $done = false;
        if ($done) return;
        $done = true;
        try {
            $col = Db::one("SHOW COLUMNS FROM bookings LIKE 'status'");
            if ($col && !str_contains((string) $col['Type'], 'completed')) {
                Db::exec("ALTER TABLE bookings MODIFY status ENUM('pending','confirmed','paid','completed','cancelled') NOT NULL DEFAULT 'pending'");
            }
            if (!Db::one("SHOW COLUMNS FROM bookings LIKE 'admin_note'")) {
                Db::exec('ALTER TABLE bookings ADD COLUMN admin_note TEXT NULL AFTER special_request');
            }
        } catch (Throwable $e) {
            error_log('[bookings-schema] ' . $e->getMessage());
        }
    }

    /** Status website → status Beds24 */
    public static function remoteStatus(string $local, array $cfg): string
    {
        $new = in_array($cfg['booking_status'] ?? '', ['request', 'new', 'confirmed'], true) ? $cfg['booking_status'] : 'request';
        return ['pending' => $new, 'confirmed' => 'confirmed', 'paid' => 'confirmed', 'completed' => 'confirmed', 'cancelled' => 'cancelled'][$local] ?? $new;
    }

    /** Status Beds24 → status website (null = biarkan) */
    public static function localStatus(array $remote): ?string
    {
        if (!$remote) return null;
        if (in_array('confirmed', $remote, true)) return 'confirmed';
        if (array_unique($remote) === ['cancelled']) return 'cancelled';
        if (array_intersect($remote, ['new', 'request', 'inquiry'])) return 'pending';
        return null;
    }

    /**
     * Kirim status booking website ke Beds24. Tidak pernah melempar error:
     * gagal → beds24_sync = 'failed' + pesan, bisa dikirim ulang dari admin.
     */
    public static function pushStatus(Beds24 $beds24, array $cfg, int $bookingId): bool
    {
        $b = Db::one('SELECT id, status, beds24_booking_id FROM bookings WHERE id = ?', [$bookingId]);
        if (!$b || !$b['beds24_booking_id'] || !$beds24->enabled()) return false;
        try {
            $beds24->updateBookingStatus((int) $b['beds24_booking_id'], self::remoteStatus($b['status'], $cfg));
            Db::exec("UPDATE bookings SET beds24_sync = 'sent', beds24_response = NULL WHERE id = ?", [$bookingId]);
            return true;
        } catch (Throwable $e) {
            Db::exec("UPDATE bookings SET beds24_sync = 'failed', beds24_response = ? WHERE id = ?", ['Status: ' . mb_substr($e->getMessage(), 0, 1900), $bookingId]);
            return false;
        }
    }

    /**
     * Ambil status terbaru dari Beds24 dan samakan ke tabel bookings.
     * $force = false → paling sering sekali per 30 detik. Return jumlah booking yang berubah.
     * Booking "Selesai" tidak pernah ditimpa; booking yang perubahan terakhirnya gagal terkirim dilewati
     * (supaya perubahan admin tidak hilang).
     */
    public static function pullStatuses(Beds24 $beds24, bool $force = false): int
    {
        if (!$beds24->enabled()) return 0;
        self::ensureBookingSchema();
        $stamp = __DIR__ . '/../storage/beds24_pull.stamp';
        if (!$force && is_file($stamp) && filemtime($stamp) > time() - 30) return 0;
        @touch($stamp);

        $local = Db::all("SELECT b.id, b.status, b.beds24_booking_id, p.beds24_property_id
                          FROM bookings b JOIN properties p ON p.id = b.property_id
                          WHERE b.beds24_booking_id IS NOT NULL AND b.status NOT IN ('completed','paid') AND b.beds24_sync <> 'failed'
                            AND b.check_out >= DATE_SUB(CURDATE(), INTERVAL 60 DAY)");
        if (!$local) return 0;

        $remote = $beds24->bookingStatusesById(array_map(fn($r) => (int) $r['beds24_booking_id'], $local));
        $changed = 0;
        foreach ($local as $b) {
            $st = isset($remote[(int) $b['beds24_booking_id']]) ? [$remote[(int) $b['beds24_booking_id']]] : [];
            $new = self::localStatus($st);
            if ($new && $new !== $b['status']) {
                Db::exec('UPDATE bookings SET status = ? WHERE id = ?', [$new, $b['id']]);
                $changed++;
            }
        }
        if ($changed) self::log('bookings', true, ['status_updated' => $changed], ['name' => 'Beds24']);
        return $changed;
    }

    /** Kunci rahasia alamat webhook Beds24 (dibuat sekali, disimpan di storage/settings.php) */
    public static function webhookKey(): string
    {
        $s = Settings::load();
        if (!empty($s['beds24_webhook_key'])) return (string) $s['beds24_webhook_key'];
        $key = bin2hex(random_bytes(16));
        Settings::save(['beds24_webhook_key' => $key]);
        return $key;
    }
}
