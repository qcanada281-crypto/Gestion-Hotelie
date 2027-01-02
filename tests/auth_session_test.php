<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit(1);
require_once dirname(__DIR__) . '/app/Core/Auth.php';

function check(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}

session_save_path(sys_get_temp_dir());
Auth::start();
try {
    $cookie = session_get_cookie_params();
    check($cookie['secure'] && $cookie['httponly'] && $cookie['samesite'] === 'Lax', 'Unsafe session cookie');
} finally {
    Auth::logout();
}

$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$_SERVER['HTTP_HOST'] = 'localhost:8080';
$_SERVER['HTTPS'] = 'on';
check(Auth::isLocalAdminRequest(), 'Local TLS should be accepted');
$_SERVER['HTTPS'] = 'off';
$_SERVER['HTTP_X_FORWARDED_PROTO'] = 'https';
check(!Auth::isLocalAdminRequest(), 'A forwarded header must not replace direct TLS');
$_SERVER['HTTPS'] = '1';
$_SERVER['REMOTE_ADDR'] = '192.0.2.1';
check(!Auth::isLocalAdminRequest(), 'Non-loopback client accepted');
$_SERVER['REMOTE_ADDR'] = '::1';
$_SERVER['HTTP_HOST'] = '[::1]:8080';
check(Auth::isLocalAdminRequest(), 'IPv6 loopback with TLS should be accepted');
$_SERVER['HTTP_HOST'] = 'example.test:8080';
check(!Auth::isLocalAdminRequest(), 'Non-loopback host accepted');
$_SERVER['HTTP_HOST'] = 'localhost:8081';
check(!Auth::isLocalAdminRequest(), 'Unexpected port accepted');
echo "Passed: session cookie flags and local-admin TLS, address, host and port checks.\n";
