<?php
declare(strict_types=1);

require_once __DIR__ . '/WorkOrderLifecycle.php';

/**
 * Handles morning/evening field rounds, multi-metric readings (water, temp,
 * pressure, pH, chlorine), out-of-range automatic work orders, offline
 * idempotent sync, contracts, legal obligations, and work permits.
 */
final class ComplianceService
{
    public const DEFAULT_RANGES = [
        'water_m3' => ['min' => 0.0, 'max' => 5000.0],
        'temperature_c' => ['min' => 2.0, 'max' => 65.0],
        'pressure_bar' => ['min' => 1.5, 'max' => 4.5],
        'ph' => ['min' => 7.0, 'max' => 7.6],
        'chlorine_ppm' => ['min' => 0.5, 'max' => 2.0],
    ];

    public static function startOrGetRound(PDO $pdo, int $establishmentId, string $roundType, string $roundDate, int $userId, ?string $clientUuid = null, ?string $notes = null): array
    {
        if (!in_array($roundType, ['morning', 'evening'], true) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $roundDate)) {
            throw new InvalidArgumentException('Invalid round type or date.');
        }

        if ($clientUuid !== null && $clientUuid !== '') {
            $existing = $pdo->prepare('SELECT * FROM field_rounds WHERE establishment_id = ? AND client_uuid = ?');
            $existing->execute([$establishmentId, $clientUuid]);
            $row = $existing->fetch();
            if ($row) {
                return ['id' => (int) $row['id'], 'deduplicated' => true];
            }
        }

        $pdo->prepare('INSERT INTO field_rounds(establishment_id,round_type,round_date,inspector_id,client_uuid,notes) VALUES(?,?,?,?,?,?)')
            ->execute([$establishmentId, $roundType, $roundDate, $userId, $clientUuid ?: null, $notes]);
        $id = (int) $pdo->lastInsertId();

        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"field_round.started","field_round",?,?,?)')
            ->execute([$establishmentId, $userId, (string) $id, json_encode(['round_type' => $roundType, 'round_date' => $roundDate], JSON_UNESCAPED_UNICODE), $_SERVER['REMOTE_ADDR'] ?? null]);

        return ['id' => $id, 'deduplicated' => false];
    }

    public static function recordReading(
        PDO $pdo,
        int $establishmentId,
        string $metricType,
        float $measuredValue,
        int $userId,
        ?int $roundId = null,
        ?int $locationId = null,
        ?float $minRef = null,
        ?float $maxRef = null,
        ?string $clientUuid = null
    ): array {
        if (!isset(self::DEFAULT_RANGES[$metricType])) {
            throw new InvalidArgumentException('Unsupported metric type.');
        }

        if ($clientUuid !== null && $clientUuid !== '') {
            $existing = $pdo->prepare('SELECT * FROM field_readings WHERE establishment_id = ? AND client_uuid = ?');
            $existing->execute([$establishmentId, $clientUuid]);
            $row = $existing->fetch();
            if ($row) {
                return [
                    'id' => (int) $row['id'],
                    'is_out_of_range' => (bool) $row['is_out_of_range'],
                    'work_order_id' => $row['work_order_id'] ? (int) $row['work_order_id'] : null,
                    'deduplicated' => true,
                ];
            }
        }

        $min = $minRef ?? self::DEFAULT_RANGES[$metricType]['min'];
        $max = $maxRef ?? self::DEFAULT_RANGES[$metricType]['max'];
        $outOfRange = ($measuredValue < $min || $measuredValue > $max);
        $workOrderId = null;

        if ($outOfRange) {
            $priority = in_array($metricType, ['ph', 'chlorine_ppm', 'pressure_bar'], true) ? 'P1' : 'P2';
            $deadlines = WorkOrderLifecycle::slaDeadlines($priority);
            $year = date('Y');
            $cnt = $pdo->prepare('SELECT COUNT(*) FROM work_orders WHERE establishment_id = ? AND number LIKE ?');
            $cnt->execute([$establishmentId, "MIA-$year-%"]);
            $number = 'MIA-' . $year . '-' . str_pad((string) ((int) $cnt->fetchColumn() + 1), 6, '0', STR_PAD_LEFT);

            $title = "Valeur hors norme : $metricType ($measuredValue)";
            $desc = "Mesure relevée : $measuredValue (plage attendue : $min à $max). Ordre généré automatiquement.";

            $pdo->prepare(
                'INSERT INTO work_orders(establishment_id,number,requester_id,location_id,title,description,priority,response_due_at,resolution_due_at,status)
                 VALUES(?,?,?,?,?,?,?,?,?,"new")'
            )->execute([
                $establishmentId,
                $number,
                $userId,
                $locationId,
                $title,
                $desc,
                $priority,
                $deadlines['response_due_at'],
                $deadlines['resolution_due_at'],
            ]);
            $workOrderId = (int) $pdo->lastInsertId();

            $pdo->prepare('INSERT INTO work_order_events(work_order_id,user_id,to_status,comment) VALUES(?,?,"new",?)')
                ->execute([$workOrderId, $userId, 'Alerte mesure hors plage de référence']);
            $pdo->prepare('INSERT INTO notifications(establishment_id,type,severity,title,message,work_order_id) VALUES(?,"reading_alert",?,?,?,?)')
                ->execute([$establishmentId, $priority === 'P1' ? 'critical' : 'warning', $title, $desc, $workOrderId]);
        }

        $pdo->prepare(
            'INSERT INTO field_readings(round_id,establishment_id,location_id,metric_type,measured_value,min_ref,max_ref,is_out_of_range,work_order_id,client_uuid,recorded_by)
             VALUES(?,?,?,?,?,?,?,?,?,?,?)'
        )->execute([
            $roundId,
            $establishmentId,
            $locationId,
            $metricType,
            $measuredValue,
            $min,
            $max,
            $outOfRange ? 1 : 0,
            $workOrderId,
            $clientUuid ?: null,
            $userId,
        ]);
        $id = (int) $pdo->lastInsertId();

        return [
            'id' => $id,
            'is_out_of_range' => $outOfRange,
            'work_order_id' => $workOrderId,
            'deduplicated' => false,
        ];
    }

    public static function syncOfflineBatch(PDO $pdo, int $establishmentId, array $items, int $userId): array
    {
        $synced = [];
        foreach ($items as $entry) {
            $kind = (string) ($entry['kind'] ?? '');
            $uuid = trim((string) ($entry['client_uuid'] ?? ''));
            if ($uuid === '') {
                continue;
            }
            if ($kind === 'round') {
                self::startOrGetRound(
                    $pdo,
                    $establishmentId,
                    (string) ($entry['round_type'] ?? 'morning'),
                    (string) ($entry['round_date'] ?? date('Y-m-d')),
                    $userId,
                    $uuid,
                    isset($entry['notes']) ? (string) $entry['notes'] : null
                );
                $synced[] = $uuid;
            } elseif ($kind === 'reading') {
                self::recordReading(
                    $pdo,
                    $establishmentId,
                    (string) ($entry['metric_type'] ?? ''),
                    (float) ($entry['measured_value'] ?? 0),
                    $userId,
                    !empty($entry['round_id']) ? (int) $entry['round_id'] : null,
                    !empty($entry['location_id']) ? (int) $entry['location_id'] : null,
                    isset($entry['min_ref']) && $entry['min_ref'] !== '' ? (float) $entry['min_ref'] : null,
                    isset($entry['max_ref']) && $entry['max_ref'] !== '' ? (float) $entry['max_ref'] : null,
                    $uuid
                );
                $synced[] = $uuid;
            }
        }
        return $synced;
    }
}
