<?php
declare(strict_types=1);

function envValue(string $key, mixed $default = null): mixed
{
    static $env = null;
    if ($env === null) {
        $env = [];
        $path = dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env';
        if (is_readable($path)) {
            foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
                if (str_starts_with(ltrim($line), '#') || !str_contains($line, '=')) continue;
                [$name, $value] = array_map('trim', explode('=', $line, 2));
                $env[$name] = trim($value, "\"'");
            }
        }
    }
    return $env[$key] ?? getenv($key) ?: $default;
}

function database(?string $databaseName = null): PDO
{
    static $connections = [];
    $configured = (string) envValue('DB_DATABASE', 'mia_hotels');
    if ($databaseName === null || $databaseName === 'mia_hotels') {
        $databaseName = $configured;
    }
    if (!isset($connections[$databaseName])) {
        $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
            envValue('DB_HOST', '127.0.0.1'), envValue('DB_PORT', '3306'), $databaseName);
        $connections[$databaseName] = new PDO($dsn, (string) envValue('DB_USERNAME', 'root'), (string) envValue('DB_PASSWORD', ''), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    }
    return $connections[$databaseName];
}
