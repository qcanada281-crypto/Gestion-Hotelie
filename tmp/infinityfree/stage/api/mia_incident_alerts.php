<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') Response::error('Méthode non autorisée', 405);
    $pdo = database('mia_hotels');
    $user = MiaAccess::requirePermission($pdo, 'work_orders.manage');
    $query = $pdo->prepare('SELECT c.id AS conversation_id, c.guest_request_id, g.room_number,
        g.incident_type, u.name AS technician_name, l.detected_at
        FROM incident_escalation_log l
        JOIN incident_conversations c ON c.id=l.conversation_id
        JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id
        JOIN users u ON u.id=c.assigned_user_id
        WHERE c.establishment_id=? AND c.acknowledged_at IS NULL
          AND g.status IN ("new", "acknowledged", "in_progress")
        ORDER BY l.detected_at DESC, c.id DESC LIMIT 100');
    $query->execute([(int)$user['establishment_id']]);
    Response::json(['success'=>true, 'data'=>['alerts'=>$query->fetchAll()]]);
} catch (Throwable $e) {
    error_log('Incident alerts: ' . $e->getMessage());
    Response::error('Alertes indisponibles', 503);
}
