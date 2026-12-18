<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/InventoryService.php';

function assertTrue(bool $cond, string $msg): void {
    if (!$cond) {
        fwrite(STDERR, "FAIL: $msg\n");
        exit(1);
    }
}

$pdo = database('mia_hotels');
$pdo->beginTransaction();
try {
    $estId = (int) $pdo->query('SELECT id FROM establishments ORDER BY id LIMIT 1')->fetchColumn();
    $userId = (int) $pdo->query('SELECT id FROM users ORDER BY id LIMIT 1')->fetchColumn();
    assertTrue($estId > 0 && $userId > 0, 'seed establishment and user exist');

    $pdo->prepare('INSERT INTO suppliers(establishment_id, name) VALUES(?, ?)')->execute([$estId, 'Fournisseur Test']);
    $supplierId = (int) $pdo->lastInsertId();

    $pdo->prepare('INSERT INTO inventory_items(establishment_id, sku, name, category, unit, quantity, min_threshold, unit_cost, supplier_id) VALUES(?,?,?,?,?,?,?,?,?)')
        ->execute([$estId, 'SKU-TEST-1', 'Joint torique', 'spare_part', 'pcs', 5, 2, 15.00, $supplierId]);
    $itemId = (int) $pdo->lastInsertId();

    // 1. Out movement triggers low_stock when <= min_threshold
    $out = InventoryService::recordMovement($pdo, $estId, $itemId, 'out', 4, $userId, null, null, 'OT test');
    assertTrue($out['quantity'] === 1.0 && $out['low_stock'] === true, 'low stock detected at qty 1 <= 2');

    // 2. Insufficient stock rejected
    $rejected = false;
    try {
        InventoryService::recordMovement($pdo, $estId, $itemId, 'out', 5, $userId);
    } catch (InvalidArgumentException $e) {
        $rejected = true;
    }
    assertTrue($rejected, 'insufficient stock rejected');

    // 3. Monthly count variance
    $count = InventoryService::recordMonthlyCount($pdo, $estId, '2026-12', $itemId, 2.0, $userId, 'Recomptage');
    assertTrue($count['variance'] === 1.0, 'monthly count variance computed (+1)');

    // 4. Purchase order create -> approve -> receive updates stock & supplier balance
    $po = InventoryService::createPurchaseOrder($pdo, $estId, $supplierId, [['item_id' => $itemId, 'quantity' => 10, 'unit_price' => 15.00]], $userId, 'Réappro');
    assertTrue($po['total_amount'] === 150.0, 'PO total = 150');
    InventoryService::approvePurchaseOrder($pdo, $estId, $po['id'], $userId);
    InventoryService::receivePurchaseOrder($pdo, $estId, $po['id'], $userId);

    $qtyAfter = (float) $pdo->query("SELECT quantity FROM inventory_items WHERE id = $itemId")->fetchColumn();
    $balAfter = (float) $pdo->query("SELECT balance FROM suppliers WHERE id = $supplierId")->fetchColumn();
    assertTrue($qtyAfter === 12.0, 'stock increased to 12 after PO receipt');
    assertTrue($balAfter === 150.0, 'supplier balance increased to 150');
} finally {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
}

echo "Passed: stock movements, low-stock alerts, monthly count, and PO lifecycle checks.\n";
