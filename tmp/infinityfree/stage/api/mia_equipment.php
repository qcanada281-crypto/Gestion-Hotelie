<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/PreventiveService.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int) $user['establishment_id'];

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if (isset($_GET['id']) || isset($_GET['qr'])) {
            $byQr = isset($_GET['qr']) ? trim((string) $_GET['qr']) : null;
            $byId = isset($_GET['id']) ? max(1, (int) $_GET['id']) : null;

            $sql = 'SELECT e.*, l.code AS lot_code, l.name_fr AS lot_name, loc.name AS location_name
                    FROM equipment e
                    LEFT JOIN technical_lots l ON l.id = e.lot_id
                    LEFT JOIN locations loc ON loc.id = e.location_id
                    WHERE e.establishment_id = ? AND ' . ($byQr !== null ? 'e.qr_code = ?' : 'e.id = ?');
            $stmt = $pdo->prepare($sql);
            $stmt->execute([$eid, $byQr ?? $byId]);
            $item = $stmt->fetch();
            if (!$item) {
                Response::error('Équipement introuvable', 404);
            }

            $historyStmt = $pdo->prepare(
                'SELECT id, number, title, priority, status, cause, action_done, created_at, resolved_at, closed_at
                 FROM work_orders
                 WHERE establishment_id = ? AND equipment_id = ?
                 ORDER BY created_at DESC
                 LIMIT 50'
            );
            $historyStmt->execute([$eid, (int) $item['id']]);
            Response::json(['success' => true, 'data' => [
                'item' => $item,
                'history' => $historyStmt->fetchAll(),
            ]]);
        }

        $lots = $pdo->query('SELECT id, code, name_fr, name_ar FROM technical_lots ORDER BY code')->fetchAll();
        $locations = $pdo->prepare('SELECT id, name FROM locations WHERE establishment_id = ? ORDER BY name');
        $locations->execute([$eid]);
        $q = $pdo->prepare(
            'SELECT e.*, l.code AS lot_code, l.name_fr AS lot_name, loc.name AS location_name,
                    COUNT(CASE WHEN w.status NOT IN("closed","cancelled","resolved") THEN w.id END) AS open_orders
             FROM equipment e
             LEFT JOIN technical_lots l ON l.id = e.lot_id
             LEFT JOIN locations loc ON loc.id = e.location_id
             LEFT JOIN work_orders w ON w.equipment_id = e.id AND w.establishment_id = ?
             WHERE e.establishment_id = ?
             GROUP BY e.id
             ORDER BY e.internal_code'
        );
        $q->execute([$eid, $eid]);
        Response::json(['success' => true, 'data' => [
            'items' => $q->fetchAll(),
            'lots' => $lots,
            'locations' => $locations->fetchAll(),
            'csrf' => Csrf::token(),
            'can_manage' => MiaAccess::can($user, 'equipment.manage'),
        ]]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        Response::error('Méthode non autorisée', 405);
    }
    MiaAccess::requireCsrf();
    $admin = MiaAccess::requirePermission($pdo, 'equipment.manage');
    $b = json_decode(file_get_contents('php://input'), true) ?: [];

    $id = (int) ($b['id'] ?? 0);
    $code = strtoupper(trim((string) ($b['internal_code'] ?? '')));
    $name = trim((string) ($b['name'] ?? ''));
    $brand = trim((string) ($b['brand'] ?? ''));
    $model = trim((string) ($b['model'] ?? ''));
    $serial = trim((string) ($b['serial_number'] ?? ''));
    $lot = (int) ($b['lot_id'] ?? 0) ?: null;
    $location = (int) ($b['location_id'] ?? 0) ?: null;
    $criticality = $b['criticality'] ?? 'standard';
    $status = $b['status'] ?? 'in_service';
    $commissioningYear = isset($b['commissioning_year']) && $b['commissioning_year'] !== '' ? (int) $b['commissioning_year'] : null;
    $components = trim((string) ($b['components'] ?? '')) ?: null;
    $contractorName = trim((string) ($b['contractor_name'] ?? '')) ?: null;
    $maintenanceContract = trim((string) ($b['maintenance_contract'] ?? '')) ?: null;
    $spareParts = trim((string) ($b['spare_parts'] ?? '')) ?: null;
    $totalCost = isset($b['total_cost']) && $b['total_cost'] !== '' ? max(0.0, (float) $b['total_cost']) : 0.0;
    $downtimeMinutes = isset($b['downtime_minutes']) && $b['downtime_minutes'] !== '' ? max(0, (int) $b['downtime_minutes']) : 0;
    $documentsJson = isset($b['documents_json']) && $b['documents_json'] !== '' ? (string) $b['documents_json'] : null;
    $qrCode = trim((string) ($b['qr_code'] ?? '')) ?: PreventiveService::equipmentQrCode($eid, $code);

    if (
        !preg_match('/^[A-Z0-9_-]{2,50}$/', $code)
        || mb_strlen($name) < 2
        || !in_array($criticality, ['critical', 'important', 'standard'], true)
        || !in_array($status, ['in_service', 'out_of_service', 'maintenance', 'retired'], true)
    ) {
        Response::error('Informations équipement invalides', 422);
    }
    if ($commissioningYear !== null && ($commissioningYear < 1950 || $commissioningYear > 2100)) {
        Response::error('Année de mise en service invalide', 422);
    }
    if ($lot) {
        $s = $pdo->prepare('SELECT 1 FROM technical_lots WHERE id = ?');
        $s->execute([$lot]);
        if (!$s->fetch()) {
            Response::error('Lot invalide', 422);
        }
    }
    if ($location) {
        $s = $pdo->prepare('SELECT 1 FROM locations WHERE id = ? AND establishment_id = ?');
        $s->execute([$location, $eid]);
        if (!$s->fetch()) {
            Response::error('Localisation invalide', 422);
        }
    }

    if ($id) {
        $s = $pdo->prepare(
            'UPDATE equipment SET
                internal_code=?, name=?, brand=?, model=?, serial_number=?,
                commissioning_year=?, components=?, contractor_name=?, maintenance_contract=?,
                spare_parts=?, total_cost=?, downtime_minutes=?, documents_json=?, qr_code=?,
                lot_id=?, location_id=?, criticality=?, status=?
             WHERE id=? AND establishment_id=?'
        );
        $s->execute([
            $code, $name, $brand ?: null, $model ?: null, $serial ?: null,
            $commissioningYear, $components, $contractorName, $maintenanceContract,
            $spareParts, $totalCost, $downtimeMinutes, $documentsJson, $qrCode,
            $lot, $location, $criticality, $status,
            $id, $eid,
        ]);
        $existsCheck = $pdo->prepare('SELECT 1 FROM equipment WHERE id = ? AND establishment_id = ?');
        $existsCheck->execute([$id, $eid]);
        if (!$existsCheck->fetchColumn()) {
            Response::error('Équipement introuvable', 404);
        }
        $action = 'equipment.updated';
    } else {
        $s = $pdo->prepare(
            'INSERT INTO equipment(
                establishment_id, internal_code, name, brand, model, serial_number,
                commissioning_year, components, contractor_name, maintenance_contract,
                spare_parts, total_cost, downtime_minutes, documents_json, qr_code,
                lot_id, location_id, criticality, status
             ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
        );
        $s->execute([
            $eid, $code, $name, $brand ?: null, $model ?: null, $serial ?: null,
            $commissioningYear, $components, $contractorName, $maintenanceContract,
            $spareParts, $totalCost, $downtimeMinutes, $documentsJson, $qrCode,
            $lot, $location, $criticality, $status,
        ]);
        $id = (int) $pdo->lastInsertId();
        $action = 'equipment.created';
    }

    $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,?,?,?,?,?)')
        ->execute([$eid, $admin['id'], $action, 'equipment', (string) $id, json_encode(['code' => $code, 'status' => $status, 'qr_code' => $qrCode], JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);
    Response::json(['success' => true, 'data' => ['id' => $id, 'qr_code' => $qrCode]]);
} catch (PDOException $e) {
    Response::error($e->getCode() === '23000' ? 'Code équipement déjà utilisé' : 'Équipements indisponibles', $e->getCode() === '23000' ? 409 : 500);
} catch (Throwable $e) {
    Response::error('Équipements indisponibles', 500);
}
