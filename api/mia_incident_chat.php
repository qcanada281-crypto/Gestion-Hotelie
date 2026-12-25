<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/IncidentAcknowledgement.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int)$user['establishment_id'];
    $uid = (int)$user['id'];
    $manager = MiaAccess::can($user, 'work_orders.manage');
    if (!$manager && !MiaAccess::can($user, 'work_orders.execute')) Response::error('Accès interdit', 403);

    if ($_SERVER['REQUEST_METHOD'] === 'GET' && !isset($_GET['id'])) {
        $query = $pdo->prepare('SELECT c.id,c.assigned_user_id,c.assigned_at,c.acknowledged_at,g.room_number,g.incident_type,g.description,u.name AS technician_name
            FROM incident_conversations c JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id
            JOIN users u ON u.id=c.assigned_user_id
            WHERE c.establishment_id=? AND (?=1 OR c.assigned_user_id=?) ORDER BY c.assigned_at DESC,c.id DESC LIMIT 100');
        $query->execute([$eid,(int)$manager,$uid]);
        Response::json(['success'=>true,'data'=>['conversations'=>$query->fetchAll()]]);
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') MiaAccess::requireCsrf();
    $body = $_SERVER['REQUEST_METHOD'] === 'POST' ? (json_decode(file_get_contents('php://input'),true) ?: []) : [];
    $id = (int)($_GET['id'] ?? $body['id'] ?? 0);
    $query = $pdo->prepare('SELECT c.id,c.assigned_user_id,c.acknowledged_at,g.room_number,g.incident_type,g.description,u.name AS technician_name FROM incident_conversations c JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id JOIN users u ON u.id=c.assigned_user_id WHERE c.id=? AND c.establishment_id=? AND (?=1 OR c.assigned_user_id=?)');
    $query->execute([$id,$eid,(int)$manager,$uid]);
    $conversation = $query->fetch();
    if (!$conversation) Response::error('Conversation introuvable',404);
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $messages = $pdo->prepare('SELECT m.id,m.sender_user_id,m.body,m.created_at,u.name AS sender_name FROM incident_messages m JOIN users u ON u.id=m.sender_user_id WHERE m.conversation_id=? ORDER BY m.id ASC LIMIT 500');
        $messages->execute([$id]);
        Response::json(['success'=>true,'data'=>['conversation'=>$conversation,'messages'=>$messages->fetchAll(),'user_id'=>$uid]]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Méthode non autorisée',405);
    $action = (string)($body['action'] ?? '');
    if ($action === 'message') {
        $text = trim((string)($body['message'] ?? ''));
        if ($text === '' || mb_strlen($text)>4000) Response::error('Message invalide',422);
        $pdo->prepare('INSERT INTO incident_messages(conversation_id,sender_user_id,body) VALUES(?,?,?)')->execute([$id,$uid,$text]);
        Response::json(['success'=>true,'data'=>['id'=>(int)$pdo->lastInsertId()]],201);
    }
    if ($action === 'acknowledge') {
        if ((int)$conversation['assigned_user_id'] !== $uid) Response::error('Réservé au technicien affecté',403);
        $confirmedAt = IncidentAcknowledgement::confirm($pdo, $id, $eid, $uid, $_SERVER['REMOTE_ADDR'] ?? null);
        if ($confirmedAt === null) Response::error('Conversation introuvable',404);
        Response::json(['success'=>true, 'data'=>['acknowledged_at'=>$confirmedAt]]);
    }
    Response::error('Action invalide',422);
} catch (Throwable $e) {
    error_log('Incident chat: '.$e->getMessage());
    Response::error('Messagerie indisponible',503);
}
