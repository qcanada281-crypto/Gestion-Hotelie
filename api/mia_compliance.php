<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/ComplianceService.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int) $user['establishment_id'];

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $roundsStmt = $pdo->prepare(
            'SELECT r.*, u.name AS inspector_name
             FROM field_rounds r
             LEFT JOIN users u ON u.id = r.inspector_id
             WHERE r.establishment_id = ?
             ORDER BY r.round_date DESC, r.id DESC LIMIT 30'
        );
        $roundsStmt->execute([$eid]);

        $readingsStmt = $pdo->prepare(
            'SELECT fr.*, l.name AS location_name, wo.number AS work_order_number
             FROM field_readings fr
             LEFT JOIN locations l ON l.id = fr.location_id
             LEFT JOIN work_orders wo ON wo.id = fr.work_order_id
             WHERE fr.establishment_id = ?
             ORDER BY fr.recorded_at DESC, fr.id DESC LIMIT 50'
        );
        $readingsStmt->execute([$eid]);

        $contractsStmt = $pdo->prepare(
            'SELECT c.*, e.name AS equipment_name
             FROM maintenance_contracts c
             LEFT JOIN equipment e ON e.id = c.equipment_id
             WHERE c.establishment_id = ?
             ORDER BY c.end_date ASC'
        );
        $contractsStmt->execute([$eid]);

        $obligationsStmt = $pdo->prepare('SELECT * FROM legal_obligations WHERE establishment_id = ? ORDER BY due_date ASC');
        $obligationsStmt->execute([$eid]);

        $permitsStmt = $pdo->prepare('SELECT * FROM work_permits WHERE establishment_id = ? ORDER BY valid_to DESC LIMIT 50');
        $permitsStmt->execute([$eid]);

        $locationsStmt = $pdo->prepare('SELECT id, name FROM locations WHERE establishment_id = ? ORDER BY name');
        $locationsStmt->execute([$eid]);

        $equipmentStmt = $pdo->prepare('SELECT id, internal_code, name FROM equipment WHERE establishment_id = ? ORDER BY internal_code');
        $equipmentStmt->execute([$eid]);

        Response::json(['success' => true, 'data' => [
            'rounds' => $roundsStmt->fetchAll(),
            'readings' => $readingsStmt->fetchAll(),
            'contracts' => $contractsStmt->fetchAll(),
            'obligations' => $obligationsStmt->fetchAll(),
            'permits' => $permitsStmt->fetchAll(),
            'locations' => $locationsStmt->fetchAll(),
            'equipment' => $equipmentStmt->fetchAll(),
            'default_ranges' => ComplianceService::DEFAULT_RANGES,
            'csrf' => Csrf::token(),
            'can_manage' => MiaAccess::can($user, 'compliance.manage'),
        ]]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        Response::error('Méthode non autorisée', 405);
    }
    MiaAccess::requireCsrf();
    $b = json_decode(file_get_contents('php://input'), true) ?: [];
    $action = (string) ($b['action'] ?? '');

    $pdo->beginTransaction();

    if ($action === 'start_round') {
        $res = ComplianceService::startOrGetRound(
            $pdo,
            $eid,
            (string) ($b['round_type'] ?? 'morning'),
            (string) ($b['round_date'] ?? date('Y-m-d')),
            (int) $user['id'],
            isset($b['client_uuid']) ? (string) $b['client_uuid'] : null,
            trim((string) ($b['notes'] ?? '')) ?: null
        );
        $pdo->commit();
        Response::json(['success' => true, 'data' => $res]);
    }

    if ($action === 'complete_round') {
        $roundId = (int) ($b['round_id'] ?? 0);
        $stmt = $pdo->prepare('UPDATE field_rounds SET status = "completed", completed_at = NOW() WHERE id = ? AND establishment_id = ?');
        $stmt->execute([$roundId, $eid]);
        if (!$stmt->rowCount()) {
            throw new InvalidArgumentException('Ronde introuvable.');
        }
        $pdo->commit();
        Response::json(['success' => true]);
    }

    if ($action === 'record_reading') {
        $res = ComplianceService::recordReading(
            $pdo,
            $eid,
            (string) ($b['metric_type'] ?? ''),
            (float) ($b['measured_value'] ?? 0),
            (int) $user['id'],
            !empty($b['round_id']) ? (int) $b['round_id'] : null,
            !empty($b['location_id']) ? (int) $b['location_id'] : null,
            isset($b['min_ref']) && $b['min_ref'] !== '' ? (float) $b['min_ref'] : null,
            isset($b['max_ref']) && $b['max_ref'] !== '' ? (float) $b['max_ref'] : null,
            isset($b['client_uuid']) ? (string) $b['client_uuid'] : null
        );
        $pdo->commit();
        Response::json(['success' => true, 'data' => $res]);
    }

    if ($action === 'sync_offline') {
        $synced = ComplianceService::syncOfflineBatch($pdo, $eid, (array) ($b['items'] ?? []), (int) $user['id']);
        $pdo->commit();
        Response::json(['success' => true, 'data' => ['synced_uuids' => $synced, 'count' => count($synced)]]);
    }

    $admin = MiaAccess::requirePermission($pdo, 'compliance.manage');

    if ($action === 'save_contract') {
        $contractor = trim((string) ($b['contractor_name'] ?? ''));
        $number = trim((string) ($b['contract_number'] ?? ''));
        $scope = trim((string) ($b['scope'] ?? ''));
        $start = (string) ($b['start_date'] ?? '');
        $end = (string) ($b['end_date'] ?? '');
        if (mb_strlen($contractor) < 2 || $number === '' || $scope === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $start) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $end)) {
            throw new InvalidArgumentException('Données contrat invalides.');
        }
        $pdo->prepare('INSERT INTO maintenance_contracts(establishment_id,contractor_name,contract_number,scope,equipment_id,start_date,end_date,annual_cost) VALUES(?,?,?,?,?,?,?,?)')
            ->execute([$eid, $contractor, $number, $scope, !empty($b['equipment_id']) ? (int) $b['equipment_id'] : null, $start, $end, max(0.0, (float) ($b['annual_cost'] ?? 0))]);
        $pdo->commit();
        Response::json(['success' => true, 'data' => ['id' => (int) $pdo->lastInsertId()]]);
    }

    if ($action === 'save_obligation') {
        $title = trim((string) ($b['title'] ?? ''));
        $due = (string) ($b['due_date'] ?? '');
        if (mb_strlen($title) < 2 || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $due)) {
            throw new InvalidArgumentException('Obligation légale invalide.');
        }
        $pdo->prepare('INSERT INTO legal_obligations(establishment_id,title,authority,due_date,status,notes) VALUES(?,?,?,?,?,?)')
            ->execute([$eid, $title, trim((string) ($b['authority'] ?? '')) ?: null, $due, (string) ($b['status'] ?? 'pending'), trim((string) ($b['notes'] ?? '')) ?: null]);
        $pdo->commit();
        Response::json(['success' => true, 'data' => ['id' => (int) $pdo->lastInsertId()]]);
    }

    if ($action === 'issue_permit') {
        $contractor = trim((string) ($b['contractor_name'] ?? ''));
        $type = (string) ($b['permit_type'] ?? 'general');
        $from = str_replace('T', ' ', (string) ($b['valid_from'] ?? ''));
        $to = str_replace('T', ' ', (string) ($b['valid_to'] ?? ''));
        if ($contractor === '' || !in_array($type, ['hot_work', 'electrical', 'confined_space', 'height', 'general'], true) || $from === '' || $to === '') {
            throw new InvalidArgumentException('Données permis invalides.');
        }
        $num = 'PT-' . date('Y') . '-' . strtoupper(bin2hex(random_bytes(3)));
        $pdo->prepare('INSERT INTO work_permits(establishment_id,permit_number,permit_type,work_order_id,contractor_name,valid_from,valid_to,issued_by) VALUES(?,?,?,?,?,?,?,?)')
            ->execute([$eid, $num, $type, !empty($b['work_order_id']) ? (int) $b['work_order_id'] : null, $contractor, $from, $to, $admin['id']]);
        $pdo->commit();
        Response::json(['success' => true, 'data' => ['id' => (int) $pdo->lastInsertId(), 'permit_number' => $num]]);
    }

    if ($action === 'close_permit') {
        $permitId = (int) ($b['permit_id'] ?? 0);
        $pdo->prepare('UPDATE work_permits SET status = "closed" WHERE id = ? AND establishment_id = ?')->execute([$permitId, $eid]);
        $pdo->commit();
        Response::json(['success' => true]);
    }

    throw new InvalidArgumentException('Action inconnue.');
} catch (InvalidArgumentException $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    Response::error($e->getMessage(), 422);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    Response::error('Module conformité indisponible', 500);
}
