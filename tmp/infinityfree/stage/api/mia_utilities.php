<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/UtilityService.php';
require_once dirname(__DIR__) . '/app/Core/InventoryService.php';

function storeOptionalUtilityPhoto(?string $dataUrl, string $subDir): ?string
{
    if ($dataUrl === null || trim($dataUrl) === '') {
        return null;
    }
    if (!preg_match('#^data:(image/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$#', $dataUrl, $match)) {
        throw new InvalidArgumentException('Format d’image invalide (JPG, PNG ou WEBP uniquement).');
    }
    $binary = base64_decode($match[2], true);
    if ($binary === false || strlen($binary) > 5 * 1024 * 1024) {
        throw new InvalidArgumentException('Image trop volumineuse (5 Mo max).');
    }
    $info = @getimagesizefromstring($binary);
    if (!is_array($info) || ($info['mime'] ?? '') !== $match[1]) {
        throw new InvalidArgumentException('Contenu image invalide.');
    }
    $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$match[1]];
    $dir = dirname(__DIR__) . '/public/uploads/' . $subDir;
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Impossible de créer le dossier d’upload.');
    }
    $relPath = 'uploads/' . $subDir . '/' . bin2hex(random_bytes(16)) . '.' . $ext;
    if (file_put_contents(dirname(__DIR__) . '/public/' . $relPath, $binary) === false) {
        throw new RuntimeException('Impossible d’enregistrer l’image.');
    }
    return $relPath;
}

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

        $gpMovementsStmt = $pdo->prepare(
            'SELECT m.id, m.quantity, m.reference_note, m.photo_path, m.created_at,
                    i.sku, i.name AS item_name, i.category, i.unit, u.name AS user_name
             FROM stock_movements m
             JOIN inventory_items i ON i.id = m.item_id
             LEFT JOIN users u ON u.id = m.user_id
             WHERE m.establishment_id = ? AND m.movement_type = "out" AND i.category IN ("garden_product","pool_product")
             ORDER BY m.created_at DESC, m.id DESC
             LIMIT 60'
        );
        $gpMovementsStmt->execute([$eid]);

        $locStmt = $pdo->prepare('SELECT id, name FROM locations WHERE establishment_id = ? ORDER BY name');
        $locStmt->execute([$eid]);

        $readingsRows = $readingsStmt->fetchAll();
        foreach ($readingsRows as &$row) {
            $row['photo_url'] = !empty($row['photo_path']) ? 'api/mia_media.php?type=utility_reading&id=' . (int) $row['id'] : null;
            unset($row['photo_path']);
        }
        unset($row);

        $gpMovementsRows = $gpMovementsStmt->fetchAll();
        foreach ($gpMovementsRows as &$row) {
            $row['photo_url'] = !empty($row['photo_path']) ? 'api/mia_media.php?type=stock_movement&id=' . (int) $row['id'] : null;
            unset($row['photo_path']);
        }
        unset($row);

        Response::json(['success' => true, 'data' => [
            'meters' => $metersStmt->fetchAll(),
            'readings' => $readingsRows,
            'garden_pool_items' => $gpItemsStmt->fetchAll(),
            'garden_pool_movements' => $gpMovementsRows,
            'locations' => $locStmt->fetchAll(),
            'csrf' => Csrf::token(),
            'can_manage' => MiaAccess::can($user, 'equipment.manage'),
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
        $admin = MiaAccess::requirePermission($pdo, 'equipment.manage');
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
        $photoPath = storeOptionalUtilityPhoto(isset($b['photo']) ? (string) $b['photo'] : null, 'utilities');
        $res = UtilityService::recordMeterReading(
            $pdo,
            $eid,
            (int) ($b['meter_id'] ?? 0),
            (string) ($b['reading_date'] ?? date('Y-m-d')),
            (float) ($b['index_value'] ?? -1),
            (int) $user['id'],
            isset($b['client_uuid']) ? (string) $b['client_uuid'] : null,
            trim((string) ($b['note'] ?? '')) ?: null,
            !empty($b['allow_correction']) && $user['role'] === 'super_admin',
            $photoPath
        );
        $pdo->commit();
        Response::json(['success' => true, 'data' => $res]);
    }

    if ($action === 'record_consumable') {
        $photoPath = storeOptionalUtilityPhoto(isset($b['photo']) ? (string) $b['photo'] : null, 'utilities');
        $res = InventoryService::recordMovement(
            $pdo,
            $eid,
            (int) ($b['item_id'] ?? 0),
            'out',
            (float) ($b['quantity'] ?? 0),
            (int) $user['id'],
            null,
            (int) $user['id'],
            trim((string) ($b['note'] ?? 'Consommation quotidienne jardin/piscine')),
            $photoPath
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
