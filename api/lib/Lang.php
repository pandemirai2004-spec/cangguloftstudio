<?php
/**
 * Dua bahasa (id/en). Bahasa dipilih frontend lewat ?lang=en (default: id).
 * - Lang::pick($row, 'name')  -> kolom name_en bila bahasa en & terisi, selain itu name
 * - Lang::t('Teks Indonesia') -> terjemahan EN untuk pesan ke tamu (error, info)
 */
final class Lang
{
    public static string $code = 'id';

    public static function detect(): void
    {
        $l = strtolower((string) ($_GET['lang'] ?? ''));
        self::$code = $l === 'en' ? 'en' : 'id';
    }

    public static function en(): bool
    {
        return self::$code === 'en';
    }

    public static function pick(array $row, string $field): mixed
    {
        if (self::en()) {
            $v = $row[$field . '_en'] ?? null;
            if ($v !== null && $v !== '') return $v;
        }
        return $row[$field] ?? null;
    }

    /** Pesan Indonesia (persis) => Inggris */
    private const EXACT = [
        'check_in dan check_out wajib diisi' => 'Check-in and check-out dates are required',
        'Tanggal check-in sudah lewat' => 'The check-in date has already passed',
        'Check-out harus setelah check-in' => 'Check-out must be after check-in',
        'Endpoint tidak ditemukan' => 'Not found',
        'Booking online belum dibuka. Silakan hubungi kami lewat WhatsApp untuk reservasi.' => 'Online booking is not open yet. Please contact us on WhatsApp to reserve.',
        'Database bermasalah. Coba lagi nanti.' => 'A database error occurred. Please try again later.',
        'Terjadi kesalahan server.' => 'A server error occurred.',
        'Terlalu banyak permintaan. Coba lagi nanti.' => 'Too many requests. Please try again later.',
        'Tidak diizinkan' => 'Not allowed',
        'Properti tidak ditemukan' => 'Property not found',
        'property_id wajib diisi' => 'property_id is required',
        'Kamar tidak ditemukan di properti ini' => 'Room not found in this property',
        'Kamar ini belum bisa dipesan online. Silakan hubungi kami via WhatsApp.' => 'This room cannot be booked online yet. Please contact us on WhatsApp.',
        'Harga live sedang tidak bisa diambil. Coba lagi beberapa menit lagi atau hubungi kami via WhatsApp.' => 'Live prices are not available right now. Please try again in a few minutes or contact us on WhatsApp.',
        'Maaf, kamar tidak tersedia di tanggal tersebut' => 'Sorry, this room is not available on those dates',
        'Permintaan ditolak' => 'Request rejected',
        'Nama depan wajib diisi' => 'First name is required',
        'Email tidak valid' => 'Invalid email address',
        'Nomor telepon/WhatsApp tidak valid' => 'Invalid phone/WhatsApp number',
        'Data belum lengkap' => 'Some details are missing',
        'Booking diterima. Tim kami akan mengonfirmasi via email/WhatsApp.' => 'Booking received. Our team will confirm by email/WhatsApp.',
        'Promo diterapkan' => 'Promo applied',
        'Email wajib diisi' => 'Email is required',
        'Booking tidak ditemukan. Periksa kode booking dan email.' => 'Booking not found. Please check the booking code and email.',
        'Pengajuan pembatalan untuk booking ini sudah kami terima.' => 'We have already received a cancellation request for this booking.',
        'Booking ini tidak bisa diajukan pembatalan (sudah dibatalkan atau tanggal check-in sudah lewat). Hubungi kami via WhatsApp.' => 'A cancellation cannot be requested for this booking (already cancelled or the check-in date has passed). Please contact us on WhatsApp.',
        'Pengajuan pembatalan terkirim. Tim kami akan memprosesnya dan mengabari Anda.' => 'Cancellation request sent. Our team will process it and get back to you.',
        'Nama, email, dan pesan wajib diisi' => 'Name, email and message are required',
        'Pesan terkirim. Kami akan membalas secepatnya.' => 'Message sent. We will reply as soon as possible.',
        'Biaya pembatalan (jika ada) mengikuti kebijakan properti dan akan diinformasikan oleh tim kami.' => 'Cancellation fees (if any) follow the property policy and will be confirmed by our team.',
        // alasan & label rekomendasi
        'Dekat pantai' => 'Close to the beach',
        'Dekat kuliner & nightlife' => 'Close to dining & nightlife',
        'Lingkungan tenang' => 'Quiet surroundings',
        'Cocok untuk keluarga' => 'Great for families',
        'Sesuai budget' => 'Within budget',
        'Properti unggulan' => 'Featured property',
        'Paling cocok' => 'Best match',
        'Paling hemat' => 'Best value',
    ];

    /** Pesan dengan angka/kode di dalamnya */
    private const PATTERNS = [
        '/^Format tanggal (\S+) harus YYYY-MM-DD$/' => 'The $1 date must use the YYYY-MM-DD format',
        '/^Maksimal (\d+) malam per booking$/' => 'A booking can be at most $1 nights',
        '/^Kamar ini maksimal (\d+) tamu$/' => 'This room fits at most $1 guests',
        '/^Minimal menginap (\d+) malam untuk tanggal ini$/' => 'These dates require a minimum stay of $1 nights',
        '/^Kapasitas pas untuk (\d+) tamu$/' => 'Right size for $1 guests',
        '/^Kode (\S+) berlaku minimal (\d+) malam$/' => 'Code $1 requires a minimum stay of $2 nights',
        '/^Kode promo (\S+) tidak ditemukan atau tidak berlaku$/' => 'Promo code $1 was not found or is not valid',
    ];

    public static function t(?string $text): ?string
    {
        if ($text === null || !self::en()) return $text;
        if (isset(self::EXACT[$text])) return self::EXACT[$text];
        foreach (self::PATTERNS as $re => $rep) {
            if (preg_match($re, $text)) return preg_replace($re, $rep, $text);
        }
        return $text;
    }
}
