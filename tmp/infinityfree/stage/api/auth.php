<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';

$action = $_GET['action'] ?? '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'login') {
    $body = json_decode(file_get_contents('php://input'), true) ?: $_POST;
    $email = strtolower(trim((string) ($body['email'] ?? '')));
    $password = (string) ($body['password'] ?? '');

    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') {
        Response::error('Valid email and password are required', 422);
    }

    $pdo = database();
    $stmt = $pdo->prepare('SELECT u.*, hu.hotel_id, hu.role FROM users u JOIN hotel_users hu ON hu.user_id=u.id WHERE u.email=? AND u.status="active" LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        Response::error('Invalid credentials', 401);
    }

    Auth::login($user, (int) $user['hotel_id'], (string) $user['role']);
    Response::json(['success' => true, 'user' => $_SESSION['user']]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'logout') {
    Auth::logout();
    Response::json(['success' => true]);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET' && $action === 'session') {
    $user = Auth::requireLogin();
    Response::json(['success' => true, 'user' => $user]);
}

Response::error('Endpoint not found', 404);
