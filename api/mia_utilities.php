<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/UtilityService.php';
require_once dirname(__DIR__) . '/app/Core/InventoryService.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int) $user['establishment_id'];

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $metersStmt = $pdo->prepare(
            'SELECT m.*, l.name AS location_name,
                    (SELECT r.index_value FROM utility_readings r WHERE r.meter_id = m.id ORDER BY r.reading_date DESC, r.id DESC LIMIT 1) AS last_index,
                    (SELECT r.reading_date FROM utility_readings r WHERE r.meter_id = m.id ORDER BY r.reading_date DESC, r.id DESC LIMIT 1) AS last_reading_date
             FROM utility_meters m
             LEFT JOIN locations l ON l.id = m.location_id
             WHERE m.establishment_id = ? AND m.active = 1
             ORDER BY FIELD(m.meter_type,"water","electricity","gas"), m.code ASC'
        );
        $metersStmt->execute([$eid]);

        $readingsStmt = $pdo->prepare(
            'SELECT r.*, m.code AS meter_code, m.name AS meter_name, m.meter_type, m.unit, u.name AS recorded_by_name
             FROM utility_readings r
             JOIN utility_meters m ON m.id = r.meter_id
             LEFT JOIN users u ON u.id = r.recorded_by
             WHERE r.establishment_id = ?
             ORDER BY r.reading_date DESC, r.id DESC
             LIMIT 60'
        );
        $readingsStmt->execute([$eid]);

        $gpItemsStmt = $pdo->prepare(
            'SELECT id, sku, name, category, unit, quantity
             FROM inventory_items
             WHERE establishment_id = ? AND category IN ("garden_product","pool_product")
             ORDER BY category, name'
        );
        $gpItemsStmt->execute([$eid]);

        $locStmt = $pdo->prepare('SELECT id, name FROM locations WHERE establishment_id = ? ORDER BY name');
        $locStmt->execute([$eid]);

        Response::json(['success' => true, 'data' => [
            'meters' => $metersStmt->fetchAll(),
            'readings' => $readingsStmt->fetchAll(),
            'garden_pool_items' => $gpItemsStmt->fetchAll(),
            'locations' => $locStmt->fetchAll(),
            'csrf' => Csrf::token(),
            'can_manage' => MiaAccess::can($user, 'work_orders.manage') || $user['role'] === 'super_admin',
        ]]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        Response::error('Méthode non autorisée', 405);
    }
    MiaAccess::requireCsrf();
    $b = json_decode(file_get_contents('php://input'), true) ?: [];
    $action = (string) ($b['action'] ?? '');

    $pdo->beginTransaction();

    if ($action === 'save_meter') {
        $admin = MiaAccess::superAdmin($pdo);
        $type = (string) ($b['meter_type'] ?? '');
        $code = strtoupper(trim((string) ($b['code'] ?? '')));
        $name = trim((string) ($b['name'] ?? ''));
        $unit = (string) ($b['unit'] ?? ($type === 'electricity' ? 'kWh' : 'm3'));
        $locId = !empty($b['location_id']) ? (int) $b['location_id'] : null;
        if (!in_array($type, ['electricity', 'water', 'gas'], true) || !preg_match('/^[A-Z0-9_-]{2,50}$/', $code) || mb_strlen($name) < 2 || !in_array($unit, ['kWh', 'm3', 'kg'], true)) {
            throw new InvalidArgumentException('Informations compteur invalides.');
        }
        $pdo->prepare('INSERT INTO utility_meters(establishment_id,meter_type,code,name,unit,location_id) VALUES(?,?,?,?,?,?)')
            ->execute([$eid, $type, $code, $name, $unit, $locId]);
        $pdo->commit();
        Response::json(['success' => true, 'data' => ['id' => (int) $pdo->lastInsertId()]], 201);
    }

    if ($action === 'record_reading') {
        $res = UtilityService::recordMeterReading(
            $pdo,
            $eid,
            (int) ($b['meter_id'] ?? 0),
            (string) ($b['reading_date'] ?? date('Y-m-d')),
            (float) ($b['index_value'] ?? -1),
            (int) $user['id'],
            isset($b['client_uuid']) ? (string) $b['client_uuid'] : null,
            trim((string) ($b['note'] ?? '')) ?: null,
            !empty($b['allow_correction']) && $user['role'] === 'super_admin'
        );
        $pdo->commit();
        Response::json(['success' => true, 'data' => $res]);
    }

    if ($action === 'record_consumable') {
        $res = InventoryService::recordMovement(
            $pdo,
            $eid,
            (int) ($b['item_id'] ?? 0),
            'out',
            (float) ($b['quantity'] ?? 0),
            (int) $user['id'],
            null,
            (int) $user['id'],
            trim((string) ($b['note'] ?? 'Consommation quotidienne jardin/piscine'))
        );
        $pdo->commit();
        Response::json(['success' => true, 'data' => $res]);
    }

    throw new InvalidArgumentException('Action inconnue.');
} catch (InvalidArgumentException $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    Response::error($e->getMessage(), 422);
} catch (PDOException $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    Response::error($e->getCode() === '23000' ? 'Code compteur déjà utilisé' : 'Compteurs indisponibles', $e->getCode() === '23000' ? 409 : 500);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    Response::error('Compteurs indisponibles', 500);
}
