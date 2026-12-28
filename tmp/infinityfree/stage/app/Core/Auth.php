<?php
declare(strict_types=1);

final class Auth
{
    public static function start(): void
    {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => envValue('SESSION_SECURE', 'false') === 'true']);
            session_start();
        }
    }

    public static function requireLogin(): array
    {
        self::start();
        if (empty($_SESSION['user'])) Response::error('Authentication required', 401);
        return $_SESSION['user'];
    }

    public static function login(array $user, int $hotelId, string $role): void
    {
        self::start();
        session_regenerate_id(true);
        $_SESSION['user'] = [
            'id' => (int) $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'hotel_id' => $hotelId,
            'role' => $role,
        ];
    }

    public static function logout(): void
    {
        self::start();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
    }
}
