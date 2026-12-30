<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

function writeAuthAudit(PDO $pdo, ?int $establishmentId, ?int $userId, string $action, array $metadata = []): void
{
    try {
        $statement = $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)');
        $statement->execute([$establishmentId, $userId, $action, 'session', $userId ? (string) $userId : null,
            json_encode($metadata, JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);
    } catch (Throwable) {
        // Authentication must never be blocked by a best-effort audit write.
    }
}

function isLoginRateLimited(PDO $pdo, string $email, string $ip): bool
{
    if ($ip === '') return false;
    try {
        $masked = maskedLoginIdentifier($email);
        $byAccount = $pdo->prepare("SELECT COUNT(*) FROM audit_logs WHERE action='auth.login_failed' AND ip_address=? AND JSON_UNQUOTE(JSON_EXTRACT(metadata,'$.identifier'))=? AND created_at>=NOW()-INTERVAL 15 MINUTE");
        $byAccount->execute([$ip, $masked]);
        if ((int)$byAccount->fetchColumn() >= 5) return true;
        $byIp = $pdo->prepare("SELECT COUNT(*) FROM audit_logs WHERE action='auth.login_failed' AND ip_address=? AND created_at>=NOW()-INTERVAL 15 MINUTE");
        $byIp->execute([$ip]);
        return (int)$byIp->fetchColumn() >= 15;
    } catch (Throwable) {
        return false;
    }
}

function maskedLoginIdentifier(string $email): string
{
    $at = strpos($email, '@');
    return $at === false ? 'invalid' : substr($email, 0, 1) . '•••' . substr($email, $at);
}

$action = $_GET['action'] ?? '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'local_admin') {
    $localAddresses = ['127.0.0.1', '::1'];
    $host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
    $origin = strtolower((string) ($_SERVER['HTTP_ORIGIN'] ?? ''));
    if (!in_array($_SERVER['REMOTE_ADDR'] ?? '', $localAddresses, true)
        || !in_array($host, ['localhost:8080', '127.0.0.1:8080', '[::1]:8080'], true)
        || $origin !== 'http://' . $host
        || ($_SERVER['HTTP_X_MIA_LOCAL_ACCESS'] ?? '') !== '1') {
        Response::error('Accès local uniquement', 403);
    }
    try {
        $pdo = database('mia_hotels');
        $stmt = $pdo->query('SELECT u.id,u.name,u.email,u.language,u.admin_profile,r.code AS role_code,r.name AS role_name,eu.establishment_id
            FROM users u JOIN establishment_users eu ON eu.user_id=u.id AND eu.active=1
            JOIN establishments e ON e.id=eu.establishment_id AND e.status="active"
            JOIN roles r ON r.id=eu.role_id AND r.code="super_admin"
            WHERE u.status="active" ORDER BY u.id,eu.establishment_id LIMIT 2');
        $users = $stmt->fetchAll();
        if (count($users) !== 1) Response::error('Un seul accès Super Admin actif est requis pour le mode local.', 409);
        $user = $users[0];
        Auth::start();
        session_regenerate_id(true);
        $_SESSION['mia_user'] = ['id'=>(int)$user['id'],'name'=>$user['name'],'email'=>$user['email'],
            'role'=>$user['role_code'],'role_name'=>$user['role_name'],
            'establishment_id'=>(int)$user['establishment_id'],'language'=>$user['language'],'admin_profile'=>$user['admin_profile']];
        $_SESSION['mia_local_admin'] = true;
        writeAuthAudit($pdo, (int) $user['establishment_id'], (int) $user['id'], 'auth.login_succeeded', ['mode' => 'local']);
        Response::json(['success'=>true]);
    } catch (Throwable $e) { Response::error('Base de données indisponible',503); }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'login') {
    $body = json_decode(file_get_contents('php://input'), true) ?: $_POST;
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');
    if (!filter_var($email,FILTER_VALIDATE_EMAIL) || $password==='') Response::error('Email et mot de passe requis',422);

    try {
        $pdo = database('mia_hotels');
        $clientIp = (string)($_SERVER['REMOTE_ADDR'] ?? '');
        if (isLoginRateLimited($pdo, $email, $clientIp)) {
            Response::error('Trop de tentatives. Réessayez dans 15 minutes.', 429);
        }
        $stmt = $pdo->prepare('SELECT u.*, r.code role_code, r.name role_name, eu.establishment_id
            FROM users u
            JOIN establishment_users eu ON eu.user_id=u.id AND eu.active=1
            JOIN establishments e ON e.id=eu.establishment_id AND e.status="active"
            JOIN roles r ON r.id=eu.role_id
            WHERE u.email=? AND u.status="active" LIMIT 1');
        $stmt->execute([$email]);
        $user = $stmt->fetch();
        if (!$user || !password_verify($password,$user['password_hash'])) {
            writeAuthAudit($pdo, $user ? (int) $user['establishment_id'] : null, $user ? (int) $user['id'] : null, 'auth.login_failed', ['identifier' => maskedLoginIdentifier($email), 'reason' => 'invalid_credentials']);
            Response::error('Identifiants invalides',401);
        }

        Auth::start();
        session_regenerate_id(true);
        unset($_SESSION['mia_local_admin']);
        $_SESSION['mia_user']=[
            'id'=>(int)$user['id'],'name'=>$user['name'],'email'=>$user['email'],
            'role'=>$user['role_code'],'role_name'=>$user['role_name'],
            'establishment_id'=>(int)$user['establishment_id'],'language'=>$user['language'],
            'admin_profile'=>$user['admin_profile'] ?? null
        ];
        writeAuthAudit($pdo, (int) $user['establishment_id'], (int) $user['id'], 'auth.login_succeeded', ['mode' => 'password']);
        if (!str_contains(strtolower((string)($_SERVER['CONTENT_TYPE'] ?? '')), 'application/json')) {
            $script = str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? ''));
            $base = dirname(dirname($script));
            if (!str_ends_with($base, '/public')) $base = rtrim($base, '/') . '/public';
            $page = $user['role_code'] === 'super_admin' ? 'home.html' : 'employee-profile.html';
            header('Location: ' . rtrim($base, '/') . '/' . $page, true, 303);
            exit;
        }
        Response::json(['success'=>true,'user'=>$_SESSION['mia_user']]);
    } catch (Throwable $e) { Response::error('Base de données indisponible',503); }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'logout') {
    MiaAccess::requireCsrf();
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    writeAuthAudit($pdo, (int) $user['establishment_id'], (int) $user['id'], 'auth.logout');
    Auth::logout();
    Response::json(['success'=>true]);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET' && $action === 'session') {
    Auth::start();
    try {
        $user = MiaAccess::user(database('mia_hotels'));
        Response::json(['success'=>true,'user'=>$user,'csrf'=>Csrf::token()]);
    } catch (Throwable $e) { Response::error('Base de données indisponible',503); }
}
Response::error('Endpoint introuvable',404);
