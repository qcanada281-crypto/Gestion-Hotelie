<?php
declare(strict_types=1);

require_once __DIR__ . '/WorkOrderLifecycle.php';

/**
 * Preventive maintenance scheduling, due work-order generation,
 * postponement tracking, completion metrics, and equipment QR helpers.
 */
final class PreventiveService
{
    public const RECURRENCES = [
        'daily',
        'every_48h',
        'weekly',
        'biweekly',
        'monthly',
        'quarterly',
        'semiannual',
        'yearly',
    ];

    public static function equipmentQrCode(int $establishmentId, string $internalCode): string
    {
        return 'MIA-EQ-' . $establishmentId . '-' . strtoupper(trim($internalCode));
    }

    public static function nextDueDate(string $recurrence, string $fromDate): string
    {
        $base = new DateTimeImmutable($fromDate);
        return match ($recurrence) {
            'daily' => $base->modify('+1 day')->format('Y-m-d'),
            'every_48h' => $base->modify('+2 days')->format('Y-m-d'),
            'weekly' => $base->modify('+7 days')->format('Y-m-d'),
            'biweekly' => $base->modify('+15 days')->format('Y-m-d'),
            'monthly' => $base->modify('+1 month')->format('Y-m-d'),
            'quarterly' => $base->modify('+3 months')->format('Y-m-d'),
            'semiannual' => $base->modify('+6 months')->format('Y-m-d'),
            'yearly' => $base->modify('+1 year')->format('Y-m-d'),
            default => throw new InvalidArgumentException("Unsupported recurrence: $recurrence"),
        };
    }

    public static function generateDueWorkOrders(PDO $pdo, int $establishmentId, int $userId, ?string $asOfDate = null): array
    {
        $asOf = $asOfDate ?? date('Y-m-d');
        $stmt = $pdo->prepare(
            'SELECT o.id AS occurrence_id, o.scheduled_date, p.*
             FROM preventive_maintenance_occurrences o
             JOIN preventive_maintenance_plans p ON p.id = o.plan_id
             WHERE p.establishment_id = ?
               AND p.active = 1
               AND o.status = "scheduled"
               AND o.work_order_id IS NULL
               AND o.scheduled_date <= ?
             ORDER BY o.scheduled_date ASC, p.id ASC'
        );
        $stmt->execute([$establishmentId, $asOf]);
        $due = $stmt->fetchAll();
        if (!$due) {
            return [];
        }

        $created = [];
        $year = date('Y');
        $countStmt = $pdo->prepare('SELECT COUNT(*) FROM work_orders WHERE establishment_id = ? AND number LIKE ?');
        $countStmt->execute([$establishmentId, "MIA-$year-%"]);
        $seq = (int) $countStmt->fetchColumn();

        foreach ($due as $item) {
            $seq++;
            $number = 'MIA-' . $year . '-' . str_pad((string) $seq, 6, '0', STR_PAD_LEFT);
            $deadlines = WorkOrderLifecycle::slaDeadlines('P3');
            $assignedTechId = !empty($item['assigned_user_id']) ? (int) $item['assigned_user_id'] : null;
            $status = $assignedTechId ? 'assigned' : 'new';
            $assignedAt = $assignedTechId ? date('Y-m-d H:i:s') : null;

            $desc = trim((string) ($item['description'] ?? ''));
            if (!empty($item['checklist_json'])) {
                $desc .= ($desc !== '' ? "\n\n" : '') . "Checklist préventive :\n" . $item['checklist_json'];
            }

            $insertWo = $pdo->prepare(
                'INSERT INTO work_orders(establishment_id,number,requester_id,assigned_technician_id,assigned_at,location_id,equipment_id,lot_id,title,description,priority,response_due_at,resolution_due_at,status)
                 VALUES(?,?,?,?,?,?,?,?,?,?,"P3",?,?,?)'
            );
            $insertWo->execute([
                $establishmentId,
                $number,
                $userId,
                $assignedTechId,
                $assignedAt,
                $item['location_id'] ?: null,
                $item['equipment_id'] ?: null,
                $item['lot_id'] ?: null,
                '[Préventif] ' . $item['title'],
                $desc,
                $deadlines['response_due_at'],
                $deadlines['resolution_due_at'],
                $status,
            ]);
            $woId = (int) $pdo->lastInsertId();

            $pdo->prepare('UPDATE preventive_maintenance_occurrences SET work_order_id = ?, status = "in_progress" WHERE id = ?')
                ->execute([$woId, $item['occurrence_id']]);

            $nextDue = self::nextDueDate((string) $item['recurrence'], (string) $item['scheduled_date']);
            $pdo->prepare('UPDATE preventive_maintenance_plans SET next_due_date = ? WHERE id = ?')
                ->execute([$nextDue, $item['id']]);
            $pdo->prepare('INSERT IGNORE INTO preventive_maintenance_occurrences(plan_id, scheduled_date) VALUES(?, ?)')
                ->execute([$item['id'], $nextDue]);

            $pdo->prepare('INSERT INTO work_order_events(work_order_id,user_id,to_status,comment) VALUES(?,?,?,?)')
                ->execute([$woId, $userId, $status, 'Ordre préventif généré automatiquement']);
            $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"preventive_plan.work_order_generated","work_order",?,?,?)')
                ->execute([
                    $establishmentId,
                    $userId,
                    (string) $woId,
                    json_encode(['plan_id' => (int) $item['id'], 'occurrence_id' => (int) $item['occurrence_id'], 'number' => $number], JSON_UNESCAPED_UNICODE),
                    $_SERVER['REMOTE_ADDR'] ?? null,
                ]);

            $created[] = ['work_order_id' => $woId, 'number' => $number, 'plan_id' => (int) $item['id']];
        }

        return $created;
    }

    public static function postponeOccurrence(PDO $pdo, int $establishmentId, int $occurrenceId, string $newDate, string $reason, int $userId): void
    {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $newDate)) {
            throw new InvalidArgumentException('Invalid postponement date.');
        }
        if (mb_strlen(trim($reason)) < 3) {
            throw new InvalidArgumentException('A postponement reason (min 3 characters) is required.');
        }

        $stmt = $pdo->prepare(
            'SELECT o.id, o.plan_id, o.status, o.scheduled_date
             FROM preventive_maintenance_occurrences o
             JOIN preventive_maintenance_plans p ON p.id = o.plan_id
             WHERE o.id = ? AND p.establishment_id = ?'
        );
        $stmt->execute([$occurrenceId, $establishmentId]);
        $occ = $stmt->fetch();
        if (!$occ) {
            throw new InvalidArgumentException('Occurrence not found.');
        }
        if (!in_array($occ['status'], ['scheduled', 'in_progress'], true)) {
            throw new InvalidArgumentException('Only scheduled or in-progress occurrences can be postponed.');
        }

        $pdo->prepare(
            'UPDATE preventive_maintenance_occurrences
             SET status = "postponed", postponed_to = ?, postpone_reason = ?, completed_by = ?, completed_at = NOW()
             WHERE id = ?'
        )->execute([$newDate, trim($reason), $userId, $occurrenceId]);

        $pdo->prepare('INSERT IGNORE INTO preventive_maintenance_occurrences(plan_id, scheduled_date, note) VALUES(?, ?, ?)')
            ->execute([$occ['plan_id'], $newDate, 'Reporté depuis le ' . $occ['scheduled_date']]);
        $pdo->prepare('UPDATE preventive_maintenance_plans SET next_due_date = ? WHERE id = ?')
            ->execute([$newDate, $occ['plan_id']]);

        $pdo->prepare('INSERT INTO audit_logs(establishment_id,user_id,action,entity_type,entity_id,metadata,ip_address) VALUES(?,?,"preventive_occurrence.postponed","preventive_plan",?,?,?)')
            ->execute([
                $establishmentId,
                $userId,
                (string) $occ['plan_id'],
                json_encode(['occurrence_id' => $occurrenceId, 'postponed_to' => $newDate, 'reason' => trim($reason)], JSON_UNESCAPED_UNICODE),
                $_SERVER['REMOTE_ADDR'] ?? null,
            ]);
    }

    public static function completionStats(PDO $pdo, int $establishmentId): array
    {
        $stmt = $pdo->prepare(
            'SELECT
                COUNT(*) AS total,
                SUM(o.status = "completed") AS completed,
                SUM(o.status = "postponed") AS postponed,
                SUM(o.status = "skipped") AS skipped,
                SUM(o.status IN ("scheduled","in_progress")) AS open_count
             FROM preventive_maintenance_occurrences o
             JOIN preventive_maintenance_plans p ON p.id = o.plan_id
             WHERE p.establishment_id = ?'
        );
        $stmt->execute([$establishmentId]);
        $row = $stmt->fetch() ?: [];
        $total = (int) ($row['total'] ?? 0);
        $completed = (int) ($row['completed'] ?? 0);

        $reasonsStmt = $pdo->prepare(
            'SELECT o.postpone_reason AS reason, COUNT(*) AS count
             FROM preventive_maintenance_occurrences o
             JOIN preventive_maintenance_plans p ON p.id = o.plan_id
             WHERE p.establishment_id = ? AND o.status = "postponed" AND o.postpone_reason IS NOT NULL
             GROUP BY o.postpone_reason
             ORDER BY count DESC
             LIMIT 10'
        );
        $reasonsStmt->execute([$establishmentId]);

        return [
            'total' => $total,
            'completed' => $completed,
            'postponed' => (int) ($row['postponed'] ?? 0),
            'skipped' => (int) ($row['skipped'] ?? 0),
            'open' => (int) ($row['open_count'] ?? 0),
            'completion_rate' => $total > 0 ? round(($completed / $total) * 100, 1) : 0.0,
            'postponement_reasons' => $reasonsStmt->fetchAll(),
        ];
    }
}
