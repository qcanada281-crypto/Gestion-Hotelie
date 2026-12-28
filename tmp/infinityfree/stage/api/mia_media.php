<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/MediaAccess.php';

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') Response::error('Method not allowed', 405);
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $type = (string) ($_GET['type'] ?? '');
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$id) Response::error('Image introuvable', 404);

    $relativePath = MediaAccess::path($pdo, $type, $id, (int) $user['establishment_id']);
    if (!is_string($relativePath) || !preg_match('#^uploads/(guest-requests|guest-reports|electricity-readings|work-orders|utilities)/[a-f0-9]{32,48}\.(jpg|png|webp)$#D', $relativePath)) {
        Response::error('Image introuvable', 404);
    }
    $uploadRoot = realpath(dirname(__DIR__) . '/public/uploads');
    $file = realpath(dirname(__DIR__) . '/public/' . $relativePath);
    if ($uploadRoot === false || $file === false || !str_starts_with($file, $uploadRoot . DIRECTORY_SEPARATOR) || !is_file($file)) {
        Response::error('Image introuvable', 404);
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file);
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) Response::error('Image introuvable', 404);
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . filesize($file));
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    readfile($file);
} catch (Throwable $error) {
    error_log('MIA media error: ' . $error->getMessage());
    Response::error('Image indisponible', 500);
}
