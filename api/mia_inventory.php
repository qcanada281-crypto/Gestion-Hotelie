<?php
declare(strict_types=1);
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/Response.php';
require_once dirname(__DIR__) . '/app/Core/Auth.php';
require_once dirname(__DIR__) . '/app/Core/Csrf.php';
require_once dirname(__DIR__) . '/app/Core/MiaAccess.php';
require_once dirname(__DIR__) . '/app/Core/InventoryService.php';

try {
    $pdo = database('mia_hotels');
    $user = MiaAccess::user($pdo);
    $eid = (int) $user['establishment_id'];

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $itemsStmt = $pdo->prepare(
            'SELECT i.*, s.name AS supplier_name, (i.quantity <= i.min_threshold) AS low_stock
             FROM inventory_items i
             LEFT JOIN suppliers s ON s.id = i.supplier_id
             WHERE i.establishment_id = ?
             ORDER BY low_stock DESC, i.name ASC'
        );
        $itemsStmt->execute([$eid]);
        $items = $itemsStmt->fetchAll();

        $suppliersStmt = $pdo->prepare('SELECT * FROM suppliers WHERE establishment_id = ? ORDER BY name ASC');
        $suppliersStmt->execute([$eid]);

        $movementsStmt = $pdo->prepare(
            'SELECT m.*, i.sku, i.name AS item_name, u.name AS user_name, wo.number AS work_order_number
             FROM stock_movements m
             JOIN inventory_items i ON i.id = m.item_id
             LEFT JOIN users u ON u.id = m.user_id
             LEFT JOIN work_orders wo ON wo.id = m.work_order_id
             WHERE m.establishment_id = ?
             ORDER BY m.created_at DESC, m.id DESC
             LIMIT 50'
        );
        $movementsStmt->execute([$eid]);

        $loansStmt = $pdo->prepare(
            'SELECT tl.*, i.sku, i.name AS item_name, u.name AS technician_name
             FROM tool_loans tl
             JOIN inventory_items i ON i.id = tl.item_id
             JOIN users u ON u.id = tl.technician_id
             WHERE tl.establishment_id = ?
             ORDER BY tl.status ASC, tl.loaned_at DESC
             LIMIT 50'
        );
        $loansStmt->execute([$eid]);

        $poStmt = $pdo->prepare(
            'SELECT po.*, s.name AS supplier_name, req.name AS requested_by_name
             FROM purchase_orders po
             JOIN suppliers s ON s.id = po.supplier_id
             LEFT JOIN users req ON req.id = po.requested_by
             WHERE po.establishment_id = ?
             ORDER BY po.created_at DESC
             LIMIT 50'
        );
        $poStmt->execute([$eid]);

        $countsStmt = $pdo->prepare(
            'SELECT c.*, i.sku, i.name AS item_name, u.name AS counted_by_name
             FROM inventory_counts c
             JOIN inventory_items i ON i.id = c.item_id
             LEFT JOIN users u ON u.id = c.counted_by
             WHERE c.establishment_id = ?
             ORDER BY c.counted_at DESC
             LIMIT 50'
        );
        $countsStmt->execute([$eid]);

        $techStmt = $pdo->prepare(
            'SELECT u.id, u.name
             FROM users u
             JOIN establishment_users eu ON eu.user_id = u.id AND eu.establishment_id = ? AND eu.active = 1
             WHERE u.status = "active"
             ORDER BY u.name ASC'
        );
        $techStmt->execute([$eid]);

        $lowCount = count(array_filter($items, static fn($r) => !empty($r['low_stock'])));

        Response::json(['success' => true, 'data' => [
            'items' => $items,
            'suppliers' => $suppliersStmt->fetchAll(),
            'movements' => $movementsStmt->fetchAll(),
            'tool_loans' => $loansStmt->fetchAll(),
            'purchase_orders' => $poStmt->fetchAll(),
            'counts' => $countsStmt->fetchAll(),
            'technicians' => $techStmt->fetchAll(),
            'low_stock_count' => $lowCount,
            'csrf' => Csrf::token(),
            'can_manage' => MiaAccess::can($user, 'inventory.manage'),
        ]]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        Response::error('Méthode non autorisée', 405);
    }
    MiaAccess::requireCsrf();
    $admin = MiaAccess::requirePermission($pdo, 'inventory.manage');
    $b = json_decode(file_get_contents('php://input'), true) ?: [];
    $action = (string) ($b['action'] ?? '');

    $pdo->beginTransaction();

    if ($action === 'save_item') {
        $sku = strtoupper(trim((string) ($b['sku'] ?? '')));
        $name = trim((string) ($b['name'] ?? ''));
        $category = (string) ($b['category'] ?? 'spare_part');
        $unit = trim((string) ($b['unit'] ?? 'pcs')) ?: 'pcs';
        $minThreshold = max(0.0, (float) ($b['min_threshold'] ?? 0));
        $unitCost = max(0.0, (float) ($b['unit_cost'] ?? 0));
        $supplierId = (int) ($b['supplier_id'] ?? 0) ?: null;
        $locationLabel = trim((string) ($b['location_label'] ?? '')) ?: null;
        if (!preg_match('/^[A-Z0-9_-]{2,60}$/', $sku) || mb_strlen($name) < 2 || !in_array($category, ['spare_part', 'consumable', 'tool', 'garden_product', 'pool_product'], true)) {
            throw new InvalidArgumentException('Données article invalides.');
        }
        $id = (int) ($b['id'] ?? 0);
        if ($id > 0) {
            $pdo->prepare('UPDATE inventory_items SET sku=?, name=?, category=?, unit=?, min_threshold=?, unit_cost=?, supplier_id=?, location_label=? WHERE id=? AND establishment_id=?')
                ->execute([$sku, $name, $category, $unit, $minThreshold, $unitCost, $supplierId, $locationLabel, $id, $eid]);
        } else {
            $initialQty = max(0.0, (float) ($b['quantity'] ?? 0));
            $pdo->prepare('INSERT INTO inventory_items(establishment_id,sku,name,category,unit,quantity,min_threshold,unit_cost,supplier_id,location_label) VALUES(?,?,?,?,?,?,?,?,?,?)')
                ->execute([$eid, $sku, $name, $category, $unit, $initialQty, $minThreshold, $unitCost, $supplierId, $locationLabel]);
            $id = (int) $pdo->lastInsertId();
            if ($initialQty > 0) {
                $pdo->prepare('INSERT INTO stock_movements(establishment_id,item_id,movement_type,quantity,user_id,reference_note) VALUES(?,?,"in",?,?,"Stock initial")')
                    ->execute([$eid, $id, $initialQty, $admin['id']]);
            }
        }
        $pdo->commit();
        Response::json(['success' => true, 'data' => ['id' => $id]]);
    }

    if ($action === 'movement') {
        $res = InventoryService::recordMovement(
            $pdo,
            $eid,
            (int) ($b['item_id'] ?? 0),
            (string) ($b['movement_type'] ?? ''),
            (float) ($b['quantity'] ?? 0),
            (int) $admin['id'],
            !empty($b['work_order_id']) ? (int) $b['work_order_id'] : null,
            !empty($b['technician_id']) ? (int) $b['technician_id'] : null,
            trim((string) ($b['reference_note'] ?? '')) ?: null
        );
        $pdo->commit();
        Response::json(['success' => true, 'data' => $res]);
    }

    if ($action === 'loan_tool') {
        $loanId = InventoryService::loanTool(
            $pdo,
            $eid,
            (int) ($b['item_id'] ?? 0),
            (int) ($b['technician_id'] ?? 0),
            (float) ($b['quantity'] ?? 1),
            (int) $admin['id'],
            trim((string) ($b['note'] ?? '')) ?: null
        );
        $pdo->commit();
        Response::json(['success' => true, 'data' => ['id' => $loanId]]);
    }

    if ($action === 'return_tool') {
        InventoryService::returnTool($pdo, $eid, (int) ($b['loan_id'] ?? 0), (int) $admin['id']);
        $pdo->commit();
        Response::json(['success' => true]);
    }

    if ($action === 'monthly_count') {
        $res = InventoryService::recordMonthlyCount(
            $pdo,
            $eid,
            (string) ($b['count_month'] ?? date('Y-m')),
            (int) ($b['item_id'] ?? 0),
            (float) ($b['counted_qty'] ?? 0),
            (int) $admin['id'],
            trim((string) ($b['note'] ?? '')) ?: null
        );
        $pdo->commit();
        Response::json(['success' => true, 'data' => $res]);
    }

    if ($action === 'save_supplier') {
        $name = trim((string) ($b['name'] ?? ''));
        if (mb_strlen($name) < 2) {
            throw new InvalidArgumentException('Nom fournisseur requis.');
        }
        $pdo->prepare('INSERT INTO suppliers(establishment_id,name,contact_name,phone,email) VALUES(?,?,?,?,?)')
            ->execute([$eid, $name, trim((string) ($b['contact_name'] ?? '')) ?: null, trim((string) ($b['phone'] ?? '')) ?: null, trim((string) ($b['email'] ?? '')) ?: null]);
        $pdo->commit();
        Response::json(['success' => true, 'data' => ['id' => (int) $pdo->lastInsertId()]]);
    }

    if ($action === 'create_po') {
        $po = InventoryService::createPurchaseOrder($pdo, $eid, (int) ($b['supplier_id'] ?? 0), (array) ($b['lines'] ?? []), (int) $admin['id'], trim((string) ($b['note'] ?? '')) ?: null);
        $pdo->commit();
        Response::json(['success' => true, 'data' => $po], 201);
    }

    if ($action === 'approve_po') {
        InventoryService::approvePurchaseOrder($pdo, $eid, (int) ($b['po_id'] ?? 0), (int) $admin['id']);
        $pdo->commit();
        Response::json(['success' => true]);
    }

    if ($action === 'receive_po') {
        InventoryService::receivePurchaseOrder($pdo, $eid, (int) ($b['po_id'] ?? 0), (int) $admin['id']);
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
    Response::error('Module stock indisponible', 500);
}
