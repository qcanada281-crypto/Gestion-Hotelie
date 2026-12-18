<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $requestId = (int) ($_GET['request_id'] ?? 0);
    $employeeId = (int) ($_GET['user_id'] ?? 0);
    if ($requestId > 0) {
        if ($user['role'] !== 'super_admin') Response::error('Accès interdit', 403);
        $statement = $pdo->prepare('SELECT photo_path FROM employee_registration_requests WHERE id = ?');
        $statement->execute([$requestId]);
    } elseif ($employeeId > 0) {
        if ($user['role'] !== 'super_admin') Response::error('Accès interdit', 403);
        $statement = $pdo->prepare('SELECT profile_photo_path FROM users WHERE id = ?');
        $statement->execute([$employeeId]);
    } else {
        $statement = $pdo->prepare('SELECT profile_photo_path FROM users WHERE id = ?');
        $statement->execute([$user['id']]);
    }
    $filename = $statement->fetchColumn();
    if (!is_string($filename) || !preg_match('/^[a-f0-9]{48}\.(jpg|png|webp)$/', $filename)) Response::error('Photo introuvable', 404);
    $path = dirname(__DIR__) . '/storage/employee-photos/' . $filename;
    if (!is_file($path)) Response::error('Photo introuvable', 404);
    header('Content-Type: ' . (new finfo(FILEINFO_MIME_TYPE))->file($path));
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    readfile($path);
} catch (Throwable $e) {
    error_log('Employee photo failed: ' . $e->getMessage());
    Response::error('Photo indisponible', 500);
}
