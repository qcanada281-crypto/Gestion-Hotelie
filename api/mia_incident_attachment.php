<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') Response::error('Méthode non autorisée',405);
    $pdo=database('mia_hotels');
    $user=MiaAccess::user($pdo);
    $manager=MiaAccess::can($user,'work_orders.manage');
    if (!$manager && !MiaAccess::can($user,'work_orders.execute')) Response::error('Accès interdit',403);
    $expected=$_SERVER['HTTP_X_MIA_EXPECTED_USER'] ?? null;
    if ($expected !== null && (!ctype_digit($expected) || (int)$expected !== (int)$user['id'])) Response::error('Session modifiée',409);
    $id=filter_var($_GET['id'] ?? null,FILTER_VALIDATE_INT);
    if ($id===false || $id<1) Response::error('Fichier introuvable',404);
    $query=$pdo->prepare('SELECT a.stored_name,a.original_name,a.mime_type,a.byte_size,a.kind
        FROM incident_message_attachments a
        JOIN incident_messages m ON m.id=a.message_id
        JOIN incident_conversations c ON c.id=m.conversation_id
        JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id
        WHERE a.id=? AND c.establishment_id=? AND (?=1 OR c.assigned_user_id=?)');
    $query->execute([$id,(int)$user['establishment_id'],(int)$manager,(int)$user['id']]);
    $file=$query->fetch();
    if (!$file || !preg_match('/^[a-f0-9]{48}$/D',(string)$file['stored_name'])) Response::error('Fichier introuvable',404);
    $mime=(string)$file['mime_type'];
    $allowed=['image/jpeg','image/png','image/webp','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/plain','text/csv'];
    if (!in_array($mime,$allowed,true)) Response::error('Fichier introuvable',404);
    $directory=dirname(__DIR__) . '/storage/chat-attachments';
    if (is_link($directory)) Response::error('Fichier introuvable',404);
    $root=realpath($directory);
    $path=$root === false ? false : realpath($root . DIRECTORY_SEPARATOR . $file['stored_name']);
    if ($path === false || is_link($root . DIRECTORY_SEPARATOR . $file['stored_name']) || !is_file($path) || strcasecmp(dirname($path),$root)!==0 || filesize($path)!==(int)$file['byte_size']) Response::error('Fichier introuvable',404);
    $name=preg_replace('/[\x00-\x1F\x7F]/','',(string)$file['original_name']);
    $inline=($_GET['inline'] ?? '') === '1' && $file['kind']==='image' && in_array($mime,['image/jpeg','image/png','image/webp'],true);
    if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
    header('Content-Type: '.$mime);
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store');
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header('Content-Disposition: '.($inline?'inline':'attachment').'; filename="attachment"; filename*=UTF-8\'\''.rawurlencode((string)$name));
    header('Content-Length: '.(int)$file['byte_size']);
    readfile($path);
} catch (Throwable $error) {
    error_log('Incident attachment unavailable: '.$error->getMessage());
    Response::error('Fichier indisponible',503);
}
