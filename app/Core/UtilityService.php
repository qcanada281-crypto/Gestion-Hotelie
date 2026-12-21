<?php
declare(strict_types=1);

/**
 * Manages daily utility meter readings (water, electricity, gas),
 * automatic consumption calculation, and daily/weekly/monthly reports.
 */
final class UtilityService
{
    public static function recordMeterReading(
        PDO $pdo,
        int $establishmentId,
        int $meterId,
        string $readingDate,
        float $indexValue,
        int $userId,
        ?string $clientUuid = null,
        ?string $note = null,
        bool $allowCorrection = false,
        ?string $photoPath = null
    ): array {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $readingDate)) {
            throw new InvalidArgumentException('Invalid reading date.');
        }
        if ($indexValue < 0) {
            throw new InvalidArgumentException('Index value cannot be negative.');
        }

        if ($clientUuid !== null && $clientUuid !== '') {
            $dup = $pdo->prepare('SELECT * FROM utility_readings WHERE establishment_id = ? AND client_uuid = ?');
            $dup->execute([$establishmentId, $clientUuid]);
            $existing = $dup->fetch();
            if ($existing) {
                return [
                    'id' => (int) $existing['id'],
                    'previous_index' => (float) $existing['previous_index'],
                    'consumption' => (float) $existing['consumption'],
                    'deduplicated' => true,
                ];
            }
        }

        $meterStmt = $pdo->prepare('SELECT * FROM utility_meters WHERE id = ? AND establishment_id = ? AND active = 1');
        $meterStmt->execute([$meterId, $establishmentId]);
        $meter = $meterStmt->fetch();
        if (!$meter) {
            throw new InvalidArgumentException('Utility meter not found.');
        }

        $prevStmt = $pdo->prepare(
            'SELECT index_value FROM utility_readings
             WHERE establishment_id = ? AND meter_id = ? AND reading_date <= ?
             ORDER BY reading_date DESC, id DESC
             LIMIT 1'
        );
        $prevStmt->execute([$establishmentId, $meterId, $readingDate]);
        $prevVal = $prevStmt->fetchColumn();
        $previousIndex = $prevVal !== false ? (float) $prevVal : $indexValue;

        if ($indexValue < $previousIndex && !$allowCorrection) {
            throw new InvalidArgumentException("Index ($indexValue) cannot be lower than previous index ($previousIndex).");
        }

        $consumption = $indexValue >= $previousIndex ? round($indexValue - $previousIndex, 3) : 0.0;

        $pdo->prepare(
            'INSERT INTO utility_readings(establishment_id,meter_id,reading_date,index_value,previous_index,consumption,recorded_by,client_uuid,note,photo_path)
             VALUES(?,?,?,?,?,?,?,?,?,?)'
        )->execute([
            $establishmentId,
            $meterId,
            $readingDate,
            $indexValue,
            $previousIndex,
            $consumption,
            $userId,
            $clientUuid ?: null,
            $note,
            $photoPath,
        ]);
        $id = (int) $pdo->lastInsertId();

        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"utility_reading.recorded","utility_meter",?,?,?)')
            ->execute([
                $establishmentId,
                $userId,
                (string) $meterId,
                json_encode([
                    'meter_code' => $meter['code'],
                    'meter_type' => $meter['meter_type'],
                    'reading_date' => $readingDate,
                    'index_value' => $indexValue,
                    'previous_index' => $previousIndex,
                    'consumption' => $consumption,
                    'correction' => $allowCorrection,
                ], JSON_UNESCAPED_UNICODE),
                $_SERVER['REMOTE_ADDR'] ?? null,
            ]);

        return [
            'id' => $id,
            'previous_index' => $previousIndex,
            'consumption' => $consumption,
            'deduplicated' => false,
        ];
    }

    public static function periodBounds(string $period, string $anchorDate): array
    {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $anchorDate)) {
            throw new InvalidArgumentException('Invalid date.');
        }
        $dt = new DateTimeImmutable($anchorDate);

        if ($period === 'daily') {
            $start = $dt->format('Y-m-d');
            $end = $start;
            $prevStart = $dt->modify('-1 day')->format('Y-m-d');
            $prevEnd = $prevStart;
        } elseif ($period === 'weekly') {
            $monday = $dt->modify('monday this week');
            $sunday = $monday->modify('+6 days');
            $start = $monday->format('Y-m-d');
            $end = $sunday->format('Y-m-d');
            $prevStart = $monday->modify('-7 days')->format('Y-m-d');
            $prevEnd = $sunday->modify('-7 days')->format('Y-m-d');
        } elseif ($period === 'monthly') {
            $first = $dt->modify('first day of this month');
            $last = $dt->modify('last day of this month');
            $start = $first->format('Y-m-d');
            $end = $last->format('Y-m-d');
            $prevStart = $first->modify('-1 month')->format('Y-m-d');
            $prevEnd = $first->modify('-1 day')->format('Y-m-d');
        } else {
            throw new InvalidArgumentException('Invalid period (daily, weekly, monthly).');
        }

        return [
            'period' => $period,
            'start_date' => $start,
            'end_date' => $end,
            'prev_start_date' => $prevStart,
            'prev_end_date' => $prevEnd,
        ];
    }

    public static function periodicReport(PDO $pdo, int $establishmentId, string $period, string $anchorDate): array
    {
        $bounds = self::periodBounds($period, $anchorDate);
        $startDt = $bounds['start_date'] . ' 00:00:00';
        $endDt = $bounds['end_date'] . ' 23:59:59';

        // 1. Completed work orders & preventive occurrences
        $woStmt = $pdo->prepare(
            'SELECT wo.id, wo.number, wo.title, wo.priority, wo.status, wo.cause, wo.action_done, wo.parts_used,
                    COALESCE(wo.closed_at, wo.resolved_at) AS done_at, u.name AS technician_name, l.name AS location_name
             FROM work_orders wo
             LEFT JOIN users u ON u.id = wo.assigned_technician_id
             LEFT JOIN locations l ON l.id = wo.location_id
             WHERE wo.establishment_id = ?
               AND wo.status IN ("resolved","closed")
               AND COALESCE(wo.closed_at, wo.resolved_at) BETWEEN ? AND ?
             ORDER BY done_at DESC'
        );
        $woStmt->execute([$establishmentId, $startDt, $endDt]);
        $workOrdersDone = $woStmt->fetchAll();

        $prevStmt = $pdo->prepare(
            'SELECT o.id, p.title, p.recurrence, o.scheduled_date, o.completed_at, u.name AS technician_name
             FROM preventive_maintenance_occurrences o
             JOIN preventive_maintenance_plans p ON p.id = o.plan_id
             LEFT JOIN users u ON u.id = COALESCE(o.completed_by, p.assigned_user_id)
             WHERE p.establishment_id = ?
               AND o.status = "completed"
               AND o.completed_at BETWEEN ? AND ?
             ORDER BY o.completed_at DESC'
        );
        $prevStmt->execute([$establishmentId, $startDt, $endDt]);
        $preventiveDone = $prevStmt->fetchAll();

        // 2. Spare parts consumed
        $partsStmt = $pdo->prepare(
            'SELECT i.id, i.sku, i.name, i.unit, SUM(m.quantity) AS qty_consumed,
                    SUM(m.quantity * i.unit_cost) AS total_cost, i.quantity AS remaining_qty
             FROM stock_movements m
             JOIN inventory_items i ON i.id = m.item_id
             WHERE m.establishment_id = ?
               AND m.movement_type = "out"
               AND i.category = "spare_part"
               AND m.created_at BETWEEN ? AND ?
             GROUP BY i.id, i.sku, i.name, i.unit, i.quantity
             ORDER BY qty_consumed DESC'
        );
        $partsStmt->execute([$establishmentId, $startDt, $endDt]);
        $spareParts = $partsStmt->fetchAll();

        // 3. Energy & water consumption (current vs previous period)
        $utilQuery = function (string $s, string $e) use ($pdo, $establishmentId): array {
            $stmt = $pdo->prepare(
                'SELECT m.meter_type, COALESCE(SUM(r.consumption), 0) AS total_consumption
                 FROM utility_meters m
                 LEFT JOIN utility_readings r ON r.meter_id = m.id AND r.reading_date BETWEEN ? AND ?
                 WHERE m.establishment_id = ? AND m.active = 1
                 GROUP BY m.meter_type'
            );
            $stmt->execute([$s, $e, $establishmentId]);
            $map = ['water' => 0.0, 'electricity' => 0.0, 'gas' => 0.0];
            foreach ($stmt->fetchAll() as $row) {
                $map[$row['meter_type']] = round((float) $row['total_consumption'], 3);
            }
            return $map;
        };
        $currUtil = $utilQuery($bounds['start_date'], $bounds['end_date']);
        $prevUtil = $utilQuery($bounds['prev_start_date'], $bounds['prev_end_date']);

        $utilities = [];
        foreach (['water' => 'm3', 'electricity' => 'kWh', 'gas' => 'm3'] as $type => $unit) {
            $c = $currUtil[$type];
            $p = $prevUtil[$type];
            $deltaPct = $p > 0 ? round((($c - $p) / $p) * 100, 1) : null;
            $utilities[$type] = [
                'consumption' => $c,
                'previous' => $p,
                'delta_pct' => $deltaPct,
                'unit' => $unit,
            ];
        }

        // 4. Garden & pool products consumed
        $gpStmt = $pdo->prepare(
            'SELECT i.id, i.sku, i.name, i.category, i.unit, SUM(m.quantity) AS qty_consumed,
                    SUM(m.quantity * i.unit_cost) AS total_cost, i.quantity AS remaining_qty
             FROM stock_movements m
             JOIN inventory_items i ON i.id = m.item_id
             WHERE m.establishment_id = ?
               AND m.movement_type = "out"
               AND i.category IN ("garden_product","pool_product")
               AND m.created_at BETWEEN ? AND ?
             GROUP BY i.id, i.sku, i.name, i.category, i.unit, i.quantity
             ORDER BY i.category, qty_consumed DESC'
        );
        $gpStmt->execute([$establishmentId, $startDt, $endDt]);
        $gardenPool = $gpStmt->fetchAll();

        return [
            'bounds' => $bounds,
            'completed_tasks' => [
                'work_orders' => $workOrdersDone,
                'preventive' => $preventiveDone,
                'total_count' => count($workOrdersDone) + count($preventiveDone),
            ],
            'spare_parts_consumed' => $spareParts,
            'utilities' => $utilities,
            'garden_pool_consumed' => $gardenPool,
        ];
    }
}
