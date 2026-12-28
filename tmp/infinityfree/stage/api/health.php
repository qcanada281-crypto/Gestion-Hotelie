<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';

try {
    database()->query('SELECT 1');
    Response::json(['success' => true, 'status' => 'ready', 'database' => 'connected']);
} catch (Throwable $e) {
    Response::error('Database unavailable', 503);
}
