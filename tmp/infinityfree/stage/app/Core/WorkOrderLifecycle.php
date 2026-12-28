<?php
declare(strict_types=1);

/**
 * Enforces work order lifecycle transitions, SLA deadlines/durations,
 * auto-assignment, and recurring fault detection.
 */
final class WorkOrderLifecycle
{
    public const SLA_WINDOWS = [
        'P1' => ['response_seconds' => 900, 'resolution_seconds' => 7200],
        'P2' => ['response_seconds' => 7200, 'resolution_seconds' => 28800],
        'P3' => ['response_seconds' => 86400, 'resolution_seconds' => 172800],
    ];

    public const TRANSITIONS = [
        'new' => ['assigned', 'cancelled'],
        'assigned' => ['accepted', 'in_progress', 'waiting', 'cancelled'],
        'accepted' => ['in_progress', 'waiting', 'cancelled'],
        'in_progress' => ['waiting', 'resolved', 'cancelled'],
        'waiting' => ['in_progress', 'resolved', 'cancelled'],
        'resolved' => ['closed', 'in_progress', 'cancelled'],
        'closed' => [],
        'cancelled' => [],
    ];

    public static function slaDeadlines(string $priority, ?DateTimeImmutable $createdAt = null): array
    {
        $windows = self::SLA_WINDOWS[$priority] ?? self::SLA_WINDOWS['P3'];
        $base = $createdAt ?? new DateTimeImmutable('now');
        return [
            'response_due_at' => $base->modify('+' . $windows['response_seconds'] . ' seconds')->format('Y-m-d H:i:s'),
            'resolution_due_at' => $base->modify('+' . $windows['resolution_seconds'] . ' seconds')->format('Y-m-d H:i:s'),
        ];
    }

    public static function isTerminal(string $status): bool
    {
        return in_array($status, ['closed', 'cancelled'], true);
    }

    public static function canTransition(string $fromStatus, string $toStatus): bool
    {
        if (!isset(self::TRANSITIONS[$fromStatus])) {
            return false;
        }
        return in_array($toStatus, self::TRANSITIONS[$fromStatus], true);
    }

    public static function validateTransition(array $order, string $toStatus, array $payload): void
    {
        $fromStatus = (string) ($order['status'] ?? 'new');
        if (self::isTerminal($fromStatus)) {
            throw new InvalidArgumentException("Work order is already $fromStatus and cannot be modified.");
        }
        if (!self::canTransition($fromStatus, $toStatus)) {
            throw new InvalidArgumentException("Transition from $fromStatus to $toStatus is not allowed.");
        }

        if ($toStatus === 'assigned' && empty($payload['assigned_technician_id']) && empty($order['assigned_technician_id'])) {
            throw new InvalidArgumentException('A technician must be specified when assigning a work order.');
        }

        if ($toStatus === 'waiting') {
            $reason = trim((string) ($payload['waiting_reason'] ?? ''));
            if (mb_strlen($reason) < 3) {
                throw new InvalidArgumentException('A waiting reason (min 3 characters) is required.');
            }
        }

        if ($toStatus === 'resolved') {
            $cause = trim((string) ($payload['cause'] ?? $order['cause'] ?? ''));
            $actionDone = trim((string) ($payload['action_done'] ?? $order['action_done'] ?? ''));
            if (mb_strlen($cause) < 3 || mb_strlen($actionDone) < 3) {
                throw new InvalidArgumentException('Root cause and action done are required to resolve a work order.');
            }
        }

        if ($toStatus === 'cancelled') {
            $reason = trim((string) ($payload['cancellation_reason'] ?? ''));
            if (mb_strlen($reason) < 3) {
                throw new InvalidArgumentException('A cancellation reason (min 3 characters) is required.');
            }
        }
    }

    public static function computeDurations(array $order, string $toStatus, ?DateTimeImmutable $now = null): array
    {
        $now ??= new DateTimeImmutable('now');
        $fromStatus = (string) ($order['status'] ?? 'new');
        $createdAt = new DateTimeImmutable((string) ($order['created_at'] ?? $now->format('Y-m-d H:i:s')));
        $waitingSeconds = max(0, (int) ($order['waiting_seconds'] ?? 0));
        $waitingStartedAt = $order['waiting_started_at'] ?? null;

        if ($fromStatus === 'waiting' && $toStatus !== 'waiting' && !empty($waitingStartedAt)) {
            $started = new DateTimeImmutable((string) $waitingStartedAt);
            $waitingSeconds += max(0, $now->getTimestamp() - $started->getTimestamp());
            $waitingStartedAt = null;
        } elseif ($toStatus === 'waiting' && $fromStatus !== 'waiting') {
            $waitingStartedAt = $now->format('Y-m-d H:i:s');
        }

        $responseSeconds = isset($order['response_seconds']) && $order['response_seconds'] !== null
            ? (int) $order['response_seconds']
            : null;
        if ($responseSeconds === null && in_array($toStatus, ['accepted', 'in_progress'], true)) {
            $responseSeconds = max(0, $now->getTimestamp() - $createdAt->getTimestamp());
        }

        $resolutionSeconds = isset($order['resolution_seconds']) && $order['resolution_seconds'] !== null
            ? (int) $order['resolution_seconds']
            : null;
        if ($toStatus === 'resolved') {
            $elapsed = max(0, $now->getTimestamp() - $createdAt->getTimestamp());
            $resolutionSeconds = max(0, $elapsed - $waitingSeconds);
        }

        return [
            'waiting_seconds' => $waitingSeconds,
            'waiting_started_at' => $waitingStartedAt,
            'response_seconds' => $responseSeconds,
            'resolution_seconds' => $resolutionSeconds,
        ];
    }

    public static function slaStatus(array $order, ?DateTimeImmutable $now = null): array
    {
        $now ??= new DateTimeImmutable('now');
        $status = (string) ($order['status'] ?? 'new');
        if (self::isTerminal($status) || $status === 'resolved') {
            return ['response_overdue' => false, 'resolution_overdue' => false, 'sla_state' => 'completed'];
        }

        $responseOverdue = false;
        if (empty($order['accepted_at']) && empty($order['started_at']) && !empty($order['response_due_at'])) {
            $responseDue = new DateTimeImmutable((string) $order['response_due_at']);
            $responseOverdue = $now > $responseDue;
        }

        $resolutionOverdue = false;
        $atRisk = false;
        if (!empty($order['resolution_due_at'])) {
            $resolutionDue = new DateTimeImmutable((string) $order['resolution_due_at']);
            $resolutionOverdue = $now > $resolutionDue;
            if (!$resolutionOverdue && ($resolutionDue->getTimestamp() - $now->getTimestamp()) <= 1800) {
                $atRisk = true;
            }
        }

        $slaState = ($responseOverdue || $resolutionOverdue) ? 'overdue' : ($atRisk ? 'at_risk' : 'ok');
        return [
            'response_overdue' => $responseOverdue,
            'resolution_overdue' => $resolutionOverdue,
            'sla_state' => $slaState,
        ];
    }

    public static function findOnDutyTechnician(PDO $pdo, int $establishmentId): ?int
    {
        $stmt = $pdo->prepare(
            'SELECT u.id
             FROM users u
             JOIN establishment_users eu ON eu.user_id = u.id AND eu.establishment_id = ? AND eu.active = 1
             JOIN roles r ON r.id = eu.role_id
             LEFT JOIN work_orders wo ON wo.assigned_technician_id = u.id
                AND wo.establishment_id = eu.establishment_id
                AND wo.status NOT IN ("resolved","closed","cancelled")
             WHERE u.status = "active" AND r.code IN ("technician","tech_manager","maintenance")
             GROUP BY u.id
             ORDER BY COUNT(wo.id) ASC, u.id ASC
             LIMIT 1'
        );
        $stmt->execute([$establishmentId]);
        $id = $stmt->fetchColumn();
        return $id !== false ? (int) $id : null;
    }

    public static function countRecentRecurrences(PDO $pdo, int $establishmentId, ?int $equipmentId, ?int $locationId): int
    {
        if ($equipmentId !== null && $equipmentId > 0) {
            $stmt = $pdo->prepare('SELECT COUNT(*) FROM work_orders WHERE establishment_id = ? AND equipment_id = ? AND status <> "cancelled" AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)');
            $stmt->execute([$establishmentId, $equipmentId]);
            return (int) $stmt->fetchColumn();
        }
        if ($locationId !== null && $locationId > 0) {
            $stmt = $pdo->prepare('SELECT COUNT(*) FROM work_orders WHERE establishment_id = ? AND location_id = ? AND status <> "cancelled" AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)');
            $stmt->execute([$establishmentId, $locationId]);
            return (int) $stmt->fetchColumn();
        }
        return 0;
    }
}
