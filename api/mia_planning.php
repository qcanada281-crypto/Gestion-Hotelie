<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/EstablishmentScope.php';
require_once dirname(__DIR__) . '/app/Core/PreventiveService.php';

function planAudit(PDO $p, array $u, string $a, string $id, array $m = []): void
{
    $p->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)')
        ->execute([(int) $u['establishment_id'], (int) $u['id'], $a, 'preventive_plan', $id, json_encode($m, JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);
}

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int) $user['establishment_id'];

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $status = (string) ($_GET['status'] ?? 'all');
        $assignee = (int) ($_GET['assignee'] ?? 0);
        $from = (string) ($_GET['from'] ?? date('Y-m-01'));
        $to = (string) ($_GET['to'] ?? date('Y-m-t', strtotime('+2 months')));
        if (!in_array($status, ['all', 'scheduled', 'in_progress', 'completed', 'skipped', 'postponed'], true)) {
            Response::error('Statut invalide', 422);
        }

        $w = ['p.establishment_id = ?', 'o.scheduled_date BETWEEN ? AND ?'];
        $params = [$eid, $from, $to];
        if ($status !== 'all') {
            $w[] = 'o.status = ?';
            $params[] = $status;
        }
        if ($assignee) {
            $w[] = 'p.assigned_user_id = ?';
            $params[] = $assignee;
        }

        $q = $pdo->prepare(
            'SELECT o.id, o.scheduled_date, o.status, o.note, o.work_order_id,
                    o.postponed_to, o.postpone_reason, o.checklist_results_json, o.measured_values,
                    p.id AS plan_id, p.title, p.recurrence, p.checklist_json, p.require_photo, p.require_values, p.room_rotation,
                    u.name AS assigned_name, l.name AS location_name, e.name AS equipment_name, wo.number AS work_order_number
             FROM preventive_maintenance_occurrences o
             JOIN preventive_maintenance_plans p ON p.id = o.plan_id
             LEFT JOIN users u ON u.id = p.assigned_user_id
             LEFT JOIN locations l ON l.id = p.location_id
             LEFT JOIN equipment e ON e.id = p.equipment_id
             LEFT JOIN work_orders wo ON wo.id = o.work_order_id
             WHERE ' . implode(' AND ', $w) . '
             ORDER BY o.scheduled_date, p.title'
        );
        $q->execute($params);

        $people = $pdo->prepare('SELECT u.id, u.name FROM users u JOIN establishment_users eu ON eu.user_id = u.id WHERE eu.establishment_id = ? AND eu.active = 1 AND u.status = "active" ORDER BY u.name');
        $people->execute([$eid]);

        $equipmentStmt = $pdo->prepare('SELECT id, internal_code, name FROM equipment WHERE establishment_id = ? ORDER BY internal_code');
        $equipmentStmt->execute([$eid]);

        $locationsStmt = $pdo->prepare('SELECT id, name FROM locations WHERE establishment_id = ? ORDER BY name');
        $locationsStmt->execute([$eid]);

        Response::json(['success' => true, 'data' => [
            'items' => $q->fetchAll(),
            'people' => $people->fetchAll(),
            'equipment' => $equipmentStmt->fetchAll(),
            'locations' => $locationsStmt->fetchAll(),
            'stats' => PreventiveService::completionStats($pdo, $eid),
            'csrf' => Csrf::token(),
            'can_manage' => MiaAccess::can($user, 'planning.manage'),
        ]]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        Response::error('Méthode non autorisée', 405);
    }
    MiaAccess::requireCsrf();
    $admin = MiaAccess::requirePermission($pdo, 'planning.manage');
    $b = json_decode(file_get_contents('php://input'), true) ?: [];
    $action = (string) ($b['action'] ?? 'create');

    if ($action === 'generate_due') {
        $pdo->beginTransaction();
        $generated = PreventiveService::generateDueWorkOrders($pdo, $eid, (int) $admin['id']);
        $pdo->commit();
        Response::json(['success' => true, 'data' => ['generated' => $generated, 'count' => count($generated)]]);
    }

    if ($action === 'postpone') {
        $occId = (int) ($b['occurrence_id'] ?? 0);
        $newDate = (string) ($b['new_date'] ?? '');
        $reason = (string) ($b['reason'] ?? '');
        try {
            $pdo->beginTransaction();
            PreventiveService::postponeOccurrence($pdo, $eid, $occId, $newDate, $reason, (int) $admin['id']);
            $pdo->commit();
            Response::json(['success' => true]);
        } catch (InvalidArgumentException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            Response::error($e->getMessage(), 422);
        }
    }

    if ($action === 'status') {
        $id = (int) ($b['occurrence_id'] ?? 0);
        $status = (string) ($b['status'] ?? '');
        if (!$id || !in_array($status, ['completed', 'skipped'], true)) {
            Response::error('Données invalides', 422);
        }
        $checklistResults = isset($b['checklist_results']) ? json_encode($b['checklist_results'], JSON_UNESCAPED_UNICODE) : null;
        $measuredValues = trim((string) ($b['measured_values'] ?? '')) ?: null;

        $q = $pdo->prepare(
            'UPDATE preventive_maintenance_occurrences o
             JOIN preventive_maintenance_plans p ON p.id = o.plan_id
             SET o.status = ?, o.completed_by = ?, o.completed_at = NOW(),
                 o.note = ?, o.checklist_results_json = COALESCE(?, o.checklist_results_json),
                 o.measured_values = COALESCE(?, o.measured_values)
             WHERE o.id = ? AND p.establishment_id = ? AND o.status IN("scheduled","in_progress")'
        );
        $q->execute([$status, $admin['id'], trim((string) ($b['note'] ?? '')) ?: null, $checklistResults, $measuredValues, $id, $eid]);
        if (!$q->rowCount()) {
            Response::error('Occurrence introuvable', 404);
        }
        planAudit($pdo, $admin, 'preventive_occurrence.' . $status, (string) $id);
        Response::json(['success' => true]);
    }

    $title = trim((string) ($b['title'] ?? ''));
    $rec = (string) ($b['recurrence'] ?? '');
    $due = (string) ($b['next_due_date'] ?? '');
    $assigned = (int) ($b['assigned_user_id'] ?? 0);
    $equipmentId = (int) ($b['equipment_id'] ?? 0) ?: null;
    $locationId = (int) ($b['location_id'] ?? 0) ?: null;
    $checklist = trim((string) ($b['checklist'] ?? '')) ?: null;
    $requirePhoto = !empty($b['require_photo']) ? 1 : 0;
    $requireValues = !empty($b['require_values']) ? 1 : 0;
    $roomRotation = !empty($b['room_rotation']) ? 1 : 0;

    if (
        mb_strlen($title) < 3
        || !in_array($rec, PreventiveService::RECURRENCES, true)
        || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $due)
        || $assigned < 0
    ) {
        Response::error('Plan invalide', 422);
    }
    if ($assigned > 0 && !EstablishmentScope::hasActiveUser($pdo, $eid, $assigned)) {
        Response::error('Employé indisponible dans cet établissement', 422);
    }

    $pdo->beginTransaction();
    $q = $pdo->prepare(
        'INSERT INTO preventive_maintenance_plans(
            establishment_id, equipment_id, location_id, title, description,
            checklist_json, require_photo, require_values, room_rotation,
            recurrence, next_due_date, assigned_user_id, created_by
         ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)'
    );
    $q->execute([
        $eid, $equipmentId, $locationId, $title, trim((string) ($b['description'] ?? '')) ?: null,
        $checklist, $requirePhoto, $requireValues, $roomRotation,
        $rec, $due, $assigned ?: null, $admin['id'],
    ]);
    $id = (int) $pdo->lastInsertId();
    $pdo->prepare('INSERT INTO preventive_maintenance_occurrences(plan_id, scheduled_date) VALUES(?, ?)')->execute([$id, $due]);
    planAudit($pdo, $admin, 'preventive_plan.created', (string) $id, ['title' => $title, 'recurrence' => $rec]);
    $pdo->commit();
    Response::json(['success' => true, 'data' => ['id' => $id]], 201);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    Response::error('Planning indisponible', 500);
}
