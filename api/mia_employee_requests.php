<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';

try {
    $pdo = database('mia_hotels');
    $admin = MiaAccess::superAdmin($pdo);
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $pendingCount = (int) $pdo->query('SELECT COUNT(*) FROM employee_registration_requests WHERE status="pending"')->fetchColumn();
        $rows = [];
        if (($_GET['summary'] ?? '') !== '1') {
            $query = 'SELECT id,name,email,phone,whatsapp,city,specialty,establishment_id,status,rejection_reason,created_at,reviewed_at,photo_path IS NOT NULL AS has_photo FROM employee_registration_requests';
            $query .= ($_GET['status'] ?? '') === 'pending' ? ' WHERE status="pending" ORDER BY created_at DESC' : ' ORDER BY (status="pending") DESC,created_at DESC LIMIT 200';
            $rows = $pdo->query($query)->fetchAll();
        }
        Response::json(['success' => true, 'data' => $rows, 'pending_count' => $pendingCount, 'csrf' => Csrf::token()]);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') Response::error('Méthode non autorisée', 405);
    MiaAccess::requireCsrf();
    $body = json_decode(file_get_contents('php://input'), true) ?: [];
    $id = (int) ($body['id'] ?? 0);
    $action = $body['action'] ?? '';
    $reason = trim((string) ($body['reason'] ?? ''));
    if ($id < 1 || !in_array($action, ['approve', 'reject'], true)
        || ($action === 'reject' && (mb_strlen($reason) < 3 || mb_strlen($reason) > 500))) {
        Response::error('Décision invalide.', 422);
    }
    $pdo->beginTransaction();
    $query = $pdo->prepare('SELECT * FROM employee_registration_requests WHERE id = ? FOR UPDATE');
    $query->execute([$id]);
    $request = $query->fetch();
    if (!$request || $request['status'] !== 'pending') {
        $pdo->rollBack();
        Response::error('Demande déjà traitée ou introuvable.', 409);
    }
    $userId = null;
    if ($action === 'approve') {
        $hotelId = (int) ($body['establishment_id'] ?? 0);
        $role = (string) ($body['role'] ?? '');
        $allowedRoles = ['technician', 'technical_responsible', 'contractor', 'requester', 'accounting'];
        if (!in_array($role, $allowedRoles, true)) { $pdo->rollBack(); Response::error('Rôle invalide.', 422); }
        $lookup = $pdo->prepare('SELECT id FROM establishments WHERE id = ? AND status = "active"');
        $lookup->execute([$hotelId]);
        if (!$lookup->fetch()) { $pdo->rollBack(); Response::error('Établissement invalide.', 422); }
        $lookup = $pdo->prepare('SELECT id FROM roles WHERE code = ?');
        $lookup->execute([$role]);
        $roleId = $lookup->fetchColumn();
        if (!$roleId) { $pdo->rollBack(); Response::error('Rôle introuvable.', 422); }
        $insert = $pdo->prepare('INSERT INTO users(name,email,password_hash,phone,whatsapp,city,specialty,profile_photo_path,status,language) VALUES(?,?,?,?,?,?,?,?,"active","fr")');
        $insert->execute([$request['name'], $request['email'], $request['password_hash'], $request['phone'], $request['whatsapp'], $request['city'], $request['specialty'], $request['photo_path']]);
        $userId = (int) $pdo->lastInsertId();
        $pdo->prepare('INSERT INTO establishment_users(establishment_id,user_id,role_id,active) VALUES(?,?,?,1)')->execute([$hotelId, $userId, $roleId]);
    }
    $pdo->prepare('UPDATE employee_registration_requests SET status=?,rejection_reason=?,reviewed_by=?,reviewed_at=NOW(),created_user_id=? WHERE id=?')
        ->execute([$action === 'approve' ? 'approved' : 'rejected', $action === 'reject' ? $reason : null, $admin['id'], $userId, $id]);
    $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)')
        ->execute([$request['establishment_id'], $admin['id'], 'employee_registration.' . $action, 'employee_registration_request', (string) $id, json_encode(['created_user_id' => $userId]), $_SERVER['REMOTE_ADDR'] ?? null]);
    $pdo->commit();
    Response::json(['success' => true]);
} catch (Throwable $exception) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    if ($exception instanceof PDOException && $exception->getCode() === '23000') Response::error('Cette adresse est déjà utilisée.', 409);
    error_log('Employee request review failed: ' . $exception->getMessage());
    Response::error('Impossible de traiter la demande.', 500);
}
