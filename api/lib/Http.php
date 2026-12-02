<?php

final class HttpError extends Exception
{
    public function __construct(string $message, public int $status = 400, public array $details = [])
    {
        parent::__construct($message);
    }
}

final class Http
{
    public static function json(mixed $data, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public static function cors(array $allowed): void
    {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        if ($origin && in_array($origin, $allowed, true)) {
            header("Access-Control-Allow-Origin: $origin");
            header('Vary: Origin');
            header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, X-Admin-Key, X-Requested-With');
        }
        if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
            http_response_code(204);
            exit;
        }
    }

    public static function body(): array
    {
        $raw = file_get_contents('php://input') ?: '';
        $data = json_decode($raw, true);
        return is_array($data) ? $data : $_POST;
    }

    public static function q(string $key, mixed $default = null): mixed
    {
        $v = $_GET[$key] ?? $default;
        return is_string($v) ? trim($v) : $v;
    }

    public static function int(mixed $v, ?int $default = null): ?int
    {
        if ($v === null || $v === '') return $default;
        return filter_var($v, FILTER_VALIDATE_INT) !== false ? (int) $v : $default;
    }

    /** Validasi tanggal Y-m-d */
    public static function date(?string $v, string $field): ?DateTimeImmutable
    {
        if (!$v) return null;
        $d = DateTimeImmutable::createFromFormat('!Y-m-d', $v);
        if (!$d || $d->format('Y-m-d') !== $v) {
            throw new HttpError("Format tanggal $field harus YYYY-MM-DD", 422);
        }
        return $d;
    }

    /** Validasi pasangan check-in / check-out, kembalikan [in, out, nights] */
    public static function stay(?string $in, ?string $out, int $maxNights): array
    {
        $ci = self::date($in, 'check_in');
        $co = self::date($out, 'check_out');
        if (!$ci || !$co) throw new HttpError('check_in dan check_out wajib diisi', 422);
        $today = new DateTimeImmutable('today', new DateTimeZone('Asia/Makassar'));
        if ($ci < $today) throw new HttpError('Tanggal check-in sudah lewat', 422);
        $nights = (int) $ci->diff($co)->format('%r%a');
        if ($nights < 1) throw new HttpError('Check-out harus setelah check-in', 422);
        if ($nights > $maxNights) throw new HttpError("Maksimal $maxNights malam per booking", 422);
        return [$ci, $co, $nights];
    }
}
