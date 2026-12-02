<?php
/**
 * Notifikasi email sederhana memakai mail() bawaan hosting.
 * Untuk pengiriman lebih andal, nanti bisa diganti PHPMailer + SMTP DomaiNesia.
 */
final class Mailer
{
    public static function send(array $config, string $to, string $subject, string $text): bool
    {
        $from = $config['mail']['from'] ?? '';
        if (!$from || !$to) return false;
        $headers = [
            "From: Canggu Loft Studio <$from>",
            "Reply-To: " . ($config['mail']['admin_email'] ?? $from),
            'Content-Type: text/plain; charset=UTF-8',
        ];
        return @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $text, implode("\r\n", $headers));
    }

    public static function rupiah(int $n): string
    {
        return 'Rp' . number_format($n, 0, ',', '.');
    }
}
