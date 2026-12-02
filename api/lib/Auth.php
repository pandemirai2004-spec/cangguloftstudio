<?php
/**
 * Login staf untuk halaman admin website.
 * - Sesi PHP dengan cookie HttpOnly + SameSite=Strict (tidak bisa dibaca JavaScript / dipakai situs lain)
 * - Setiap perubahan dari admin wajib mengirim header X-Requested-With: cls-admin (penangkal CSRF)
 * - Sesi berakhir setelah 8 jam tidak aktif
 * - Peran: owner (semua) / editor (konten saja)
 */
final class Auth
{
    private const IDLE_SECONDS = 8 * 3600;

    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) return;
        $https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
        session_name('cls_admin');
        session_set_cookie_params([
            'lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict',
        ]);
        session_start();
        if (!empty($_SESSION['uid']) && (time() - ($_SESSION['seen'] ?? 0)) > self::IDLE_SECONDS) {
            self::logout();
            session_start();
        }
        if (!empty($_SESSION['uid'])) $_SESSION['seen'] = time();
    }

    public static function user(): ?array
    {
        self::start();
        if (empty($_SESSION['uid'])) return null;
        $u = Db::one('SELECT id, name, email, role, is_active FROM admin_users WHERE id = ?', [$_SESSION['uid']]);
        if (!$u || !(int) $u['is_active']) return null;
        $u['id'] = (int) $u['id'];
        $u['is_active'] = (bool) $u['is_active'];
        return $u;
    }

    /** Wajib login (+ peran tertentu). Untuk request yang mengubah data, wajib header anti-CSRF. */
    public static function require(string $role = 'editor'): array
    {
        $u = self::user();
        if (!$u) throw new HttpError('Silakan login terlebih dahulu.', 401);
        if ($role === 'owner' && $u['role'] !== 'owner') throw new HttpError('Hanya pemilik (owner) yang boleh melakukan ini.', 403);
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'cls-admin') {
            throw new HttpError('Permintaan ditolak', 400);
        }
        return $u;
    }

    public static function login(string $email, string $password): array
    {
        self::start();
        $u = Db::one('SELECT * FROM admin_users WHERE email = ?', [mb_strtolower(trim($email))]);
        // tetap jalankan password_verify walau user tidak ada, supaya waktu respons sama
        $ok = password_verify($password, $u['password_hash'] ?? '$2y$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv');
        if (!$u || !$ok || !(int) $u['is_active']) throw new HttpError('Email atau password salah.', 401);
        if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
            Db::exec('UPDATE admin_users SET password_hash = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), $u['id']]);
        }
        session_regenerate_id(true);
        $_SESSION['uid'] = (int) $u['id'];
        $_SESSION['seen'] = time();
        Db::exec('UPDATE admin_users SET last_login_at = NOW() WHERE id = ?', [$u['id']]);
        self::audit(['id' => (int) $u['id'], 'name' => $u['name']], 'auth.login', 'admin_user', (int) $u['id']);
        return self::user();
    }

    public static function logout(): void
    {
        if (session_status() !== PHP_SESSION_ACTIVE) return;
        $_SESSION = [];
        $p = session_get_cookie_params();
        setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Strict']);
        session_destroy();
    }

    public static function validatePassword(string $pw): void
    {
        if (mb_strlen($pw) < 10) throw new HttpError('Password minimal 10 karakter.', 422);
    }

    /** Catat siapa mengubah apa */
    public static function audit(?array $user, string $action, string $entity, ?int $entityId = null, array $details = []): void
    {
        Db::exec(
            'INSERT INTO audit_log (user_id, user_name, action, entity, entity_id, details, ip) VALUES (?,?,?,?,?,?,?)',
            [$user['id'] ?? null, $user['name'] ?? null, $action, $entity, $entityId,
             $details ? json_encode($details, JSON_UNESCAPED_UNICODE) : null, $_SERVER['REMOTE_ADDR'] ?? null]
        );
    }
}
