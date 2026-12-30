<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Méthode non autorisée', 405);

$name = trim((string) ($_POST['name'] ?? ''));
$email = strtolower(trim((string) ($_POST['email'] ?? '')));
$phone = trim((string) ($_POST['phone'] ?? ''));
$whatsapp = trim((string) ($_POST['whatsapp'] ?? ''));
$city = trim((string) ($_POST['city'] ?? ''));
$specialty = trim((string) ($_POST['specialty'] ?? ''));
$password = (string) ($_POST['password'] ?? '');
$establishmentId = (int) ($_POST['establishment_id'] ?? 0);
$length = static fn(string $value): int => mb_strlen($value, 'UTF-8');

if ($length($name) < 3 || $length($name) > 120 || !filter_var($email, FILTER_VALIDATE_EMAIL)
    || strlen($email) > 190 || !preg_match('/^[0-9+() .-]{6,40}$/', $phone)
    || ($whatsapp !== '' && !preg_match('/^[0-9+() .-]{6,40}$/', $whatsapp))
    || $length($city) < 2 || $length($city) > 100 || $length($specialty) < 2 || $length($specialty) > 100
    || strlen($password) < 10 || strlen($password) > 72 || trim($password) === '' || str_contains($password, "\0") || $establishmentId < 1) {
    Response::error('Veuillez vérifier les informations saisies.', 422);
}

$photo = $_FILES['photo'] ?? null;
if (!is_array($photo) || $photo['error'] !== UPLOAD_ERR_OK || $photo['size'] > 5 * 1024 * 1024) {
    Response::error('Photo requise, 5 Mo maximum.', 422);
}
$mime = (new finfo(FILEINFO_MIME_TYPE))->file($photo['tmp_name']);
$types = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
if (!isset($types[$mime]) || !getimagesize($photo['tmp_name'])) Response::error('Photo invalide.', 422);

$photoFile = null;
try {
    $pdo = database('mia_hotels');
    $clientIp = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    if ($clientIp !== '') {
        try {
            $rl = $pdo->prepare("SELECT COUNT(*) FROM audit_logs WHERE action='employee_registration.submitted' AND ip_address=? AND created_at>=NOW()-INTERVAL 1 HOUR");
            $rl->execute([$clientIp]);
            if ((int)$rl->fetchColumn() >= 5) Response::error('Trop de demandes. Réessayez plus tard.', 429);
        } catch (Throwable) {}
    }
    $hotel = $pdo->prepare('SELECT id FROM establishments WHERE id = ? AND status = "active"');
    $hotel->execute([$establishmentId]);
    if (!$hotel->fetch()) Response::error('Établissement invalide.', 422);
    $existing = $pdo->prepare('SELECT 1 FROM users WHERE email = ? UNION ALL SELECT 1 FROM employee_registration_requests WHERE email = ? AND status = "pending" LIMIT 1');
    $existing->execute([$email, $email]);
    if ($existing->fetch()) Response::error('Cette adresse est déjà utilisée ou une demande est en cours.', 409);

    $directory = dirname(__DIR__) . '/storage/employee-photos';
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) throw new RuntimeException('Photo storage unavailable');
    $filename = bin2hex(random_bytes(24)) . '.' . $types[$mime];
    $photoFile = $directory . '/' . $filename;
    if (!move_uploaded_file($photo['tmp_name'], $photoFile)) throw new RuntimeException('Photo upload failed');

    $insert = $pdo->prepare('INSERT INTO employee_registration_requests (name,email,password_hash,phone,whatsapp,city,specialty,establishment_id,photo_path) VALUES (?,?,?,?,?,?,?,?,?)');
    $insert->execute([$name, $email, password_hash($password, PASSWORD_DEFAULT), $phone, $whatsapp ?: null, $city, $specialty, $establishmentId, $filename]);
    try {
        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,NULL,"employee_registration.submitted","employee_registration_request",?,?,?)')
            ->execute([$establishmentId, (string)$pdo->lastInsertId(), json_encode(['specialty'=>$specialty], JSON_UNESCAPED_UNICODE), $clientIp ?: null]);
    } catch (Throwable) {}
    Response::json(['success' => true, 'message' => 'Demande envoyée. Elle sera examinée par l’administration.'], 201);
} catch (Throwable $exception) {
    if ($photoFile !== null && is_file($photoFile)) unlink($photoFile);
    if ($exception instanceof PDOException && $exception->getCode() === '23000') Response::error('Une demande est déjà en cours.', 409);
    error_log('Employee registration failed: ' . $exception->getMessage());
    Response::error('Impossible d’envoyer la demande.', 500);
}
