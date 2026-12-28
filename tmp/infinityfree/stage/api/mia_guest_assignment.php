<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/OnDutyStaff.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::requirePermission($pdo, 'work_orders.manage');
    $eid = (int) $user['establishment_id'];
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $id = (int) ($_GET['request_id'] ?? 0);
        $q = $pdo->prepare('SELECT c.id,c.assigned_at,c.acknowledged_at,u.name,u.specialty FROM incident_conversations c JOIN users u ON u.id=c.assigned_user_id WHERE c.establishment_id=? AND c.guest_request_id=? ORDER BY c.id DESC LIMIT 1');
        $q->execute([$eid, $id]);
        Response::json(['success'=>true,'data'=>['assignment'=>$q->fetch() ?: null,'staff'=>OnDutyStaff::list($pdo, $eid)]]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Méthode non autorisée',405);
    MiaAccess::requireCsrf();
    $body = json_decode(file_get_contents('php://input'), true) ?: [];
    $id = (int) ($body['request_id'] ?? 0);
    $staffId = (int) ($body['staff_id'] ?? 0);
    if ($id < 1 || $staffId < 1) Response::error('Demande et employé requis',422);
    $pdo->beginTransaction();
    $request = $pdo->prepare('SELECT id,status FROM guest_emergency_requests WHERE id=? AND establishment_id=? FOR UPDATE');
    $request->execute([$id,$eid]);
    $record = $request->fetch();
    if (!$record) { $pdo->rollBack(); Response::error('Demande introuvable',404); }
    if (in_array($record['status'], ['resolved','cancelled'], true)) { $pdo->rollBack(); Response::error('Demande déjà terminée',422); }
    $existing = $pdo->prepare('SELECT id FROM incident_conversations WHERE establishment_id=? AND guest_request_id=? LIMIT 1');
    $existing->execute([$eid,$id]);
    if ($existing->fetch()) { $pdo->rollBack(); Response::error('Cette demande est déjà affectée',409); }
    $staff = array_values(array_filter(OnDutyStaff::list($pdo,$eid), static fn(array $person): bool => (int)$person['id'] === $staffId));
    if (!$staff) { $pdo->rollBack(); Response::error('Cet employé ne fait plus partie de la garde actuelle',422); }
    $q = $pdo->prepare('INSERT INTO incident_conversations(establishment_id,guest_request_id,assigned_user_id,assigned_by,escalation_due_at,escalation_status) VALUES(?,?,?,?,DATE_ADD(NOW(), INTERVAL 5 MINUTE),"unconfigured")');
    $q->execute([$eid,$id,$staffId,(int)$user['id']]);
    $assignmentId = (int)$pdo->lastInsertId();
    $pdo->prepare('UPDATE guest_emergency_requests SET status="acknowledged", acknowledged_at=COALESCE(acknowledged_at,NOW()) WHERE id=? AND establishment_id=?')->execute([$id,$eid]);
    $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)')->execute([$eid,$user['id'],'guest_request.assigned','guest_emergency_request',(string)$id,json_encode(['assignment_id'=>$assignmentId,'staff_id'=>$staffId],JSON_UNESCAPED_UNICODE),$_SERVER['REMOTE_ADDR'] ?? null]);
    $pdo->commit();
    Response::json(['success'=>true,'data'=>['id'=>$assignmentId,'name'=>$staff[0]['name']]],201);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log('Guest assignment: '.$e->getMessage());
    Response::error('Affectation indisponible',503);
}
