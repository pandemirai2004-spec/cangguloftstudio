<?php
/**
 * Logika harga, ketersediaan, dan promo.
 * Sumber harga: Beds24 (jika aktif & kamar sudah di-mapping) -> fallback harga lokal database.
 */
final class Stay
{
    public function __construct(private Beds24 $beds24, private array $cfg = []) {}

    /** Harga lokal: base_price, weekend_price untuk malam Jumat & Sabtu */
    public static function localTotal(array $room, DateTimeImmutable $ci, int $nights): int
    {
        $total = 0;
        for ($i = 0; $i < $nights; $i++) {
            $dow = (int) $ci->modify("+$i day")->format('N'); // 5 = Jumat, 6 = Sabtu
            $weekend = in_array($dow, [5, 6], true) && !empty($room['weekend_price']);
            $total += (int) ($weekend ? $room['weekend_price'] : $room['base_price']);
        }
        return $total;
    }

    /** Jumlah unit kamar yang sudah dibooking via website di rentang tanggal */
    public static function bookedUnits(int $roomId, string $ci, string $co): int
    {
        $row = Db::one(
            "SELECT COUNT(*) n FROM bookings
             WHERE room_id = ? AND status <> 'cancelled' AND check_in < ? AND check_out > ?",
            [$roomId, $co, $ci]
        );
        return (int) ($row['n'] ?? 0);
    }

    /**
     * Quote semua kamar di satu properti.
     * @return array<int, array> keyed by room id
     */
    public function quoteProperty(array $property, array $rooms, DateTimeImmutable $ci, DateTimeImmutable $co, int $nights, int $adults, int $children = 0, bool $fresh = false): array
    {
        $ciS = $ci->format('Y-m-d');
        $coS = $co->format('Y-m-d');
        $guests = $adults + $children;

        // Sumber harga & ketersediaan (Beds24 aktif):
        //   1. kalender hasil sinkron (Admin → Beds24 / cron), bila masih segar
        //   2. penawaran live Beds24 (/inventory/rooms/offers)
        // Saat booking ($fresh) urutannya dibalik: live dulu supaya paling akurat, kalender sebagai cadangan.
        $useCal = $this->beds24->enabled() && !empty($property['beds24_property_id']) && Beds24Sync::calendarFresh($this->cfg);
        $remote = [];
        $remoteOk = false;
        $liveTried = false;
        $live = function () use (&$remote, &$remoteOk, &$liveTried, $property, $ciS, $coS, $adults, $children, $fresh): void {
            if ($liveTried) return;
            $liveTried = true;
            if (!$this->beds24->enabled() || empty($property['beds24_property_id'])) return;
            try {
                $remote = $this->beds24->offers((int) $property['beds24_property_id'], $ciS, $coS, $adults, $children, $fresh);
                $remoteOk = true;
            } catch (Throwable $e) {
                error_log('[beds24] offers gagal: ' . $e->getMessage());
            }
        };
        if ($fresh || !$useCal) $live();
        $customPrice = $this->beds24->enabled() && !empty($property['beds24_property_id']) && $this->beds24->priceField() !== 'price1';

        $out = [];
        foreach ($rooms as $room) {
            $fits = (int) $room['max_guests'] >= $guests;
            $b24Id = (int) ($room['beds24_room_id'] ?? 0);

            // Pengaman: saat Beds24 aktif, hanya harga dari Beds24 (kalender sinkron / live) yang boleh dibooking.
            // Harga MySQL dipakai sebagai estimasi saja (tidak bisa dibooking).
            $reason = null;
            $cal = ($useCal && $b24Id && !($remoteOk && $fresh)) ? Beds24Sync::quoteFromCalendar((int) $room['id'], $ciS, $nights) : null;
            // Kolom harga khusus (mis. "Website Price"): penawaran live Beds24 memakai harga OTA,
            // jadi harga SELALU dari kalender sinkron; penawaran live hanya untuk cek kamar masih kosong.
            if ($customPrice && $b24Id) {
                $cal ??= Beds24Sync::quoteFromCalendar((int) $room['id'], $ciS, $nights);
                if ($cal !== null && $remoteOk) $cal['units'] = isset($remote[$b24Id]) ? min($cal['units'], (int) $remote[$b24Id]['units']) : 0;
                if ($cal === null) $reason = 'live_unavailable';
            }
            if ($cal === null && !$customPrice) $live(); // kalender belum mencakup tanggal ini → coba harga live
            if ($cal !== null) {
                $total = $cal['total'];
                $units = $cal['units'];
                $source = 'calendar';
                if (!$cal['min_stay_ok']) $reason = 'min_stay';
            } elseif ($remoteOk && $b24Id && !$customPrice) {
                $offer = $remote[$b24Id] ?? null;
                $total = $offer ? (int) round($offer['price']) : null;
                $units = $offer ? $offer['units'] : 0;
                $source = 'beds24';
            } else {
                $units = max(0, (int) $room['quantity'] - self::bookedUnits((int) $room['id'], $ciS, $coS));
                $total = self::localTotal($room, $ci, $nights);
                $source = 'local';
                if ($this->beds24->enabled()) {
                    $reason = $b24Id && !empty($property['beds24_property_id']) ? 'live_unavailable' : 'not_online';
                }
            }

            $out[(int) $room['id']] = [
                'room_id'         => (int) $room['id'],
                'available'       => $reason === null && $fits && $units > 0 && $total !== null,
                'fits_guests'     => $fits,
                'units_left'      => $units,
                'nights'          => $nights,
                'total'           => $total,
                'price_per_night' => $total !== null ? (int) round($total / $nights) : null,
                'source'          => $source,
                // not_online = kamar belum dipetakan ke Beds24; live_unavailable = Beds24 sedang tidak bisa dihubungi;
                // min_stay = kurang dari minimal menginap di kalender Beds24
                'reason'          => $reason,
                'min_stay'        => $cal['min_stay'] ?? null,
            ];
        }
        return $out;
    }

    // ---------------------------------------------------------------
    // Promo
    // ---------------------------------------------------------------

    public static function activePromos(?int $propertyId = null, ?string $date = null): array
    {
        $date ??= date('Y-m-d');
        $sql = "SELECT p.*, pr.name AS property_name, pr.slug AS property_slug
                FROM promotions p LEFT JOIN properties pr ON pr.id = p.property_id
                WHERE p.is_active = 1
                  AND (p.start_date IS NULL OR p.start_date <= ?)
                  AND (p.end_date   IS NULL OR p.end_date   >= ?)";
        $params = [$date, $date];
        if ($propertyId) {
            $sql .= ' AND (p.property_id IS NULL OR p.property_id = ?)';
            $params[] = $propertyId;
        }
        return Db::all($sql . ' ORDER BY p.is_featured DESC, p.id DESC', $params);
    }

    private static function discountOf(array $promo, int $subtotal): int
    {
        $d = $promo['discount_type'] === 'percent'
            ? (int) round($subtotal * min(100, (int) $promo['discount_value']) / 100)
            : (int) $promo['discount_value'];
        return min($d, $subtotal);
    }

    /**
     * Cari diskon terbaik: promo otomatis (tanpa kode) + promo kode (jika diisi & valid).
     * @return array{discount:int, promo:?array, code_error:?string}
     */
    public static function bestDiscount(int $propertyId, string $checkIn, int $nights, int $subtotal, ?string $code = null): array
    {
        $best = ['discount' => 0, 'promo' => null, 'code_error' => null];
        $code = $code ? strtoupper(trim($code)) : null;
        $codeFound = false;

        foreach (self::activePromos($propertyId, $checkIn) as $p) {
            $isCode = $p['code'] !== null && $p['code'] !== '';
            if ($isCode && strtoupper($p['code']) !== $code) continue;
            if ($isCode) $codeFound = true;
            if ($nights < (int) $p['min_nights']) {
                if ($isCode) $best['code_error'] = "Kode $code berlaku minimal {$p['min_nights']} malam";
                continue;
            }
            $d = self::discountOf($p, $subtotal);
            if ($d > $best['discount']) {
                $best['discount'] = $d;
                $best['promo'] = [
                    'id' => (int) $p['id'], 'title' => Lang::pick($p, 'title'), 'code' => $p['code'],
                    'discount_type' => $p['discount_type'], 'discount_value' => (int) $p['discount_value'],
                ];
            }
        }
        if ($code && !$codeFound) $best['code_error'] = "Kode promo $code tidak ditemukan atau tidak berlaku";
        return $best;
    }
}
