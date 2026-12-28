<?php
declare(strict_types=1);

require_once __DIR__ . '/EstablishmentScope.php';

/**
 * Manages stock movements, minimum-threshold alerts, tool loans,
 * monthly inventory counts, suppliers, and purchase orders.
 */
final class InventoryService
{
    public static function recordMovement(
        PDO $pdo,
        int $establishmentId,
        int $itemId,
        string $type,
        float $quantity,
        int $userId,
        ?int $workOrderId = null,
        ?int $technicianId = null,
        ?string $note = null,
        ?string $photoPath = null
    ): array {
        if (!in_array($type, ['in', 'out', 'return', 'adjustment'], true)) {
            throw new InvalidArgumentException('Invalid movement type.');
        }
        if ($quantity <= 0) {
            throw new InvalidArgumentException('Quantity must be greater than zero.');
        }

        $stmt = $pdo->prepare('SELECT * FROM inventory_items WHERE id = ? AND establishment_id = ? FOR UPDATE');
        $stmt->execute([$itemId, $establishmentId]);
        $item = $stmt->fetch();
        if (!$item) {
            throw new InvalidArgumentException('Inventory item not found.');
        }

        $currentQty = (float) $item['quantity'];
        $newQty = match ($type) {
            'in', 'return' => $currentQty + $quantity,
            'out' => $currentQty - $quantity,
            'adjustment' => $quantity,
        };
        if ($newQty < 0) {
            throw new InvalidArgumentException('Insufficient stock quantity.');
        }

        $pdo->prepare('UPDATE inventory_items SET quantity = ? WHERE id = ?')->execute([$newQty, $itemId]);
        $pdo->prepare(
            'INSERT INTO stock_movements(establishment_id,item_id,movement_type,quantity,work_order_id,user_id,technician_id,reference_note,photo_path)
             VALUES(?,?,?,?,?,?,?,?,?)'
        )->execute([$establishmentId, $itemId, $type, $quantity, $workOrderId, $userId, $technicianId, $note, $photoPath]);
        $movementId = (int) $pdo->lastInsertId();

        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"stock.movement","inventory_item",?,?,?)')
            ->execute([
                $establishmentId,
                $userId,
                (string) $itemId,
                json_encode(['type' => $type, 'quantity' => $quantity, 'new_qty' => $newQty, 'work_order_id' => $workOrderId], JSON_UNESCAPED_UNICODE),
                $_SERVER['REMOTE_ADDR'] ?? null,
            ]);

        $lowStock = $newQty <= (float) $item['min_threshold'];
        if ($lowStock && $type === 'out') {
            $pdo->prepare('INSERT INTO notifications(establishment_id,type,severity,title,message,work_order_id) VALUES(?,"low_stock","warning","Stock minimum atteint",?,?)')
                ->execute([$establishmentId, "Article {$item['name']} ({$item['sku']}) : quantité restante $newQty {$item['unit']}.", $workOrderId]);
        }

        return ['movement_id' => $movementId, 'quantity' => $newQty, 'low_stock' => $lowStock];
    }

    public static function loanTool(PDO $pdo, int $establishmentId, int $itemId, int $technicianId, float $quantity, int $userId, ?string $note = null): int
    {
        if (!EstablishmentScope::hasActiveUser($pdo, $establishmentId, $technicianId)) {
            throw new InvalidArgumentException('Technician does not belong to this establishment.');
        }
        self::recordMovement($pdo, $establishmentId, $itemId, 'out', $quantity, $userId, null, $technicianId, $note ?: 'Prêt outil');
        $pdo->prepare('INSERT INTO tool_loans(establishment_id,item_id,technician_id,quantity,note) VALUES(?,?,?,?,?)')
            ->execute([$establishmentId, $itemId, $technicianId, $quantity, $note]);
        return (int) $pdo->lastInsertId();
    }

    public static function returnTool(PDO $pdo, int $establishmentId, int $loanId, int $userId): void
    {
        $stmt = $pdo->prepare('SELECT * FROM tool_loans WHERE id = ? AND establishment_id = ? AND status = "loaned" FOR UPDATE');
        $stmt->execute([$loanId, $establishmentId]);
        $loan = $stmt->fetch();
        if (!$loan) {
            throw new InvalidArgumentException('Active tool loan not found.');
        }
        self::recordMovement($pdo, $establishmentId, (int) $loan['item_id'], 'return', (float) $loan['quantity'], $userId, null, (int) $loan['technician_id'], 'Retour outil #' . $loanId);
        $pdo->prepare('UPDATE tool_loans SET status = "returned", returned_at = NOW() WHERE id = ?')->execute([$loanId]);
    }

    public static function recordMonthlyCount(PDO $pdo, int $establishmentId, string $countMonth, int $itemId, float $countedQty, int $userId, ?string $note = null): array
    {
        if (!preg_match('/^\d{4}-\d{2}$/', $countMonth)) {
            throw new InvalidArgumentException('Invalid count month (YYYY-MM).');
        }
        $stmt = $pdo->prepare('SELECT quantity FROM inventory_items WHERE id = ? AND establishment_id = ?');
        $stmt->execute([$itemId, $establishmentId]);
        $expected = $stmt->fetchColumn();
        if ($expected === false) {
            throw new InvalidArgumentException('Inventory item not found.');
        }
        $expectedQty = (float) $expected;
        $variance = $countedQty - $expectedQty;

        $pdo->prepare(
            'INSERT INTO inventory_counts(establishment_id,count_month,item_id,expected_qty,counted_qty,variance,counted_by,note)
             VALUES(?,?,?,?,?,?,?,?)'
        )->execute([$establishmentId, $countMonth, $itemId, $expectedQty, $countedQty, $variance, $userId, $note]);

        if (abs($variance) > 0.0001) {
            self::recordMovement($pdo, $establishmentId, $itemId, 'adjustment', $countedQty, $userId, null, null, "Ajustement inventaire $countMonth");
        }

        return ['expected_qty' => $expectedQty, 'counted_qty' => $countedQty, 'variance' => $variance];
    }

    public static function createPurchaseOrder(PDO $pdo, int $establishmentId, int $supplierId, array $lines, int $userId, ?string $note = null): array
    {
        if (empty($lines)) {
            throw new InvalidArgumentException('At least one purchase order line is required.');
        }
        $sup = $pdo->prepare('SELECT 1 FROM suppliers WHERE id = ? AND establishment_id = ? AND status = "active"');
        $sup->execute([$supplierId, $establishmentId]);
        if (!$sup->fetchColumn()) {
            throw new InvalidArgumentException('Active supplier not found.');
        }

        $total = 0.0;
        foreach ($lines as $line) {
            $qty = (float) ($line['quantity'] ?? 0);
            $price = (float) ($line['unit_price'] ?? 0);
            if (empty($line['item_id']) || $qty <= 0 || $price < 0) {
                throw new InvalidArgumentException('Invalid purchase order line.');
            }
            $total += $qty * $price;
        }

        $year = date('Y');
        $cnt = $pdo->prepare('SELECT COUNT(*) FROM purchase_orders WHERE establishment_id = ? AND number LIKE ?');
        $cnt->execute([$establishmentId, "PO-$year-%"]);
        $number = 'PO-' . $year . '-' . str_pad((string) ((int) $cnt->fetchColumn() + 1), 5, '0', STR_PAD_LEFT);

        $pdo->prepare('INSERT INTO purchase_orders(establishment_id,number,supplier_id,status,total_amount,requested_by,note) VALUES(?,?,?,"pending_approval",?,?,?)')
            ->execute([$establishmentId, $number, $supplierId, $total, $userId, $note]);
        $poId = (int) $pdo->lastInsertId();

        $lineStmt = $pdo->prepare('INSERT INTO purchase_order_items(purchase_order_id,item_id,quantity,unit_price) VALUES(?,?,?,?)');
        foreach ($lines as $line) {
            $lineStmt->execute([$poId, (int) $line['item_id'], (float) $line['quantity'], (float) $line['unit_price']]);
        }

        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"purchase_order.created","purchase_order",?,?,?)')
            ->execute([$establishmentId, $userId, (string) $poId, json_encode(['number' => $number, 'total' => $total], JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);

        return ['id' => $poId, 'number' => $number, 'total_amount' => $total];
    }

    public static function approvePurchaseOrder(PDO $pdo, int $establishmentId, int $poId, int $userId): void
    {
        $stmt = $pdo->prepare('UPDATE purchase_orders SET status = "approved", approved_by = ?, approved_at = NOW() WHERE id = ? AND establishment_id = ? AND status IN("draft","pending_approval")');
        $stmt->execute([$userId, $poId, $establishmentId]);
        if (!$stmt->rowCount()) {
            throw new InvalidArgumentException('Purchase order cannot be approved.');
        }
        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"purchase_order.approved","purchase_order",?,?,?)')
            ->execute([$establishmentId, $userId, (string) $poId, json_encode(['po_id' => $poId], JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);
    }

    public static function receivePurchaseOrder(PDO $pdo, int $establishmentId, int $poId, int $userId): void
    {
        $stmt = $pdo->prepare('SELECT * FROM purchase_orders WHERE id = ? AND establishment_id = ? AND status = "approved" FOR UPDATE');
        $stmt->execute([$poId, $establishmentId]);
        $po = $stmt->fetch();
        if (!$po) {
            throw new InvalidArgumentException('Approved purchase order not found.');
        }

        $itemsStmt = $pdo->prepare('SELECT * FROM purchase_order_items WHERE purchase_order_id = ?');
        $itemsStmt->execute([$poId]);
        foreach ($itemsStmt->fetchAll() as $line) {
            self::recordMovement($pdo, $establishmentId, (int) $line['item_id'], 'in', (float) $line['quantity'], $userId, null, null, 'Réception ' . $po['number']);
        }

        $pdo->prepare('UPDATE purchase_orders SET status = "received", received_at = NOW() WHERE id = ?')->execute([$poId]);
        $pdo->prepare('UPDATE suppliers SET balance = balance + ? WHERE id = ?')->execute([(float) $po['total_amount'], (int) $po['supplier_id']]);

        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"purchase_order.received","purchase_order",?,?,?)')
            ->execute([$establishmentId, $userId, (string) $poId, json_encode(['number' => $po['number'], 'total' => $po['total_amount']], JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);
    }
}
