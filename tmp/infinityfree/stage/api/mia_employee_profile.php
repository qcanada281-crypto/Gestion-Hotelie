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
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $query = $pdo->prepare('SELECT u.name,u.email,u.phone,u.whatsapp,u.city,u.specialty,u.language,u.profile_photo_path IS NOT NULL AS has_photo,e.name AS hotel,r.name AS role FROM users u JOIN establishment_users eu ON eu.user_id=u.id JOIN establishments e ON e.id=eu.establishment_id JOIN roles r ON r.id=eu.role_id WHERE u.id=? AND eu.establishment_id=?');
        $query->execute([$user['id'], $user['establishment_id']]);
        Response::json(['success'=>true,'data'=>$query->fetch(),'csrf'=>Csrf::token()]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Méthode non autorisée',405);
    MiaAccess::requireCsrf();
    if (isset($_FILES['photo'])) {
        $photo = $_FILES['photo'];
        if ($photo['error'] !== UPLOAD_ERR_OK || $photo['size'] > 5 * 1024 * 1024) Response::error('Photo invalide ou trop volumineuse',422);
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($photo['tmp_name']);
        $extensions = ['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'];
        if (!isset($extensions[$mime]) || !getimagesize($photo['tmp_name'])) Response::error('Photo invalide',422);
        $directory = dirname(__DIR__) . '/storage/employee-photos';
        if (!is_dir($directory) && !mkdir($directory,0700,true) && !is_dir($directory)) throw new RuntimeException('Photo storage unavailable');
        $filename = bin2hex(random_bytes(24)) . '.' . $extensions[$mime];
        $path = $directory . '/' . $filename;
        if (!move_uploaded_file($photo['tmp_name'],$path)) throw new RuntimeException('Photo upload failed');
        try { $pdo->prepare('UPDATE users SET profile_photo_path=? WHERE id=?')->execute([$filename,$user['id']]); }
        catch (Throwable $e) { unlink($path); throw $e; }
        Response::json(['success'=>true]);
    }
    $body = json_decode(file_get_contents('php://input'),true) ?: [];
    $name = trim((string)($body['name'] ?? ''));
    $phone = trim((string)($body['phone'] ?? ''));
    $whatsapp = trim((string)($body['whatsapp'] ?? ''));
    $city = trim((string)($body['city'] ?? ''));
    if (mb_strlen($name)<3 || mb_strlen($name)>120 || !preg_match('/^[0-9+() .-]{6,40}$/',$phone)
        || ($whatsapp !== '' && !preg_match('/^[0-9+() .-]{6,40}$/',$whatsapp)) || mb_strlen($city)<2 || mb_strlen($city)>100) Response::error('Informations invalides',422);
    $pdo->prepare('UPDATE users SET name=?,phone=?,whatsapp=?,city=? WHERE id=?')->execute([$name,$phone,$whatsapp ?: null,$city,$user['id']]);
    Response::json(['success'=>true]);
} catch (Throwable $e) {
    error_log('Employee profile failed: ' . $e->getMessage());
    Response::error('Profil indisponible',500);
}
