<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/Core/WorkOrderLifecycle.php';

function assertTrue(bool $condition, string $message): void {
    if (!$condition) {
        fwrite(STDERR, "FAIL: $message\n");
        exit(1);
    }
}

function assertThrows(callable $fn, string $message): void {
    try {
        $fn();
        fwrite(STDERR, "FAIL (expected exception): $message\n");
        exit(1);
    } catch (InvalidArgumentException $e) {
        // expected
    }
}

// 1. SLA deadlines
$created = new DateTimeImmutable('2026-12-18 10:00:00');
$p1 = WorkOrderLifecycle::slaDeadlines('P1', $created);
assertTrue($p1['response_due_at'] === '2026-12-18 10:15:00', 'P1 response due in 15 min');
assertTrue($p1['resolution_due_at'] === '2026-12-18 12:00:00', 'P1 resolution due in 2 hours');

$p3 = WorkOrderLifecycle::slaDeadlines('P3', $created);
assertTrue($p3['response_due_at'] === '2026-12-19 10:00:00', 'P3 response due in 24 hours');
assertTrue($p3['resolution_due_at'] === '2026-12-20 10:00:00', 'P3 resolution due in 48 hours');

// 2. Valid & invalid transitions
assertTrue(WorkOrderLifecycle::canTransition('new', 'assigned'), 'new -> assigned allowed');
assertTrue(!WorkOrderLifecycle::canTransition('new', 'closed'), 'new -> closed disallowed');
assertTrue(!WorkOrderLifecycle::canTransition('closed', 'in_progress'), 'closed is immutable');
assertTrue(!WorkOrderLifecycle::canTransition('cancelled', 'assigned'), 'cancelled is immutable');

// 3. Validation rules
assertThrows(fn() => WorkOrderLifecycle::validateTransition(['status' => 'new'], 'assigned', []), 'assigned requires technician');
assertThrows(fn() => WorkOrderLifecycle::validateTransition(['status' => 'in_progress'], 'waiting', ['waiting_reason' => '']), 'waiting requires reason');
assertThrows(fn() => WorkOrderLifecycle::validateTransition(['status' => 'in_progress'], 'resolved', ['cause' => 'ok']), 'resolved requires action_done');
assertThrows(fn() => WorkOrderLifecycle::validateTransition(['status' => 'assigned'], 'cancelled', []), 'cancelled requires reason');
assertThrows(fn() => WorkOrderLifecycle::validateTransition(['status' => 'closed'], 'in_progress', []), 'closed cannot transition');

WorkOrderLifecycle::validateTransition(['status' => 'in_progress'], 'resolved', [
    'cause' => 'Joint usé',
    'action_done' => 'Remplacement du joint',
]);

// 4. Duration calculation with waiting time deduction
$order = [
    'status' => 'new',
    'created_at' => '2026-12-18 10:00:00',
    'waiting_seconds' => 0,
    'waiting_started_at' => null,
];
$d1 = WorkOrderLifecycle::computeDurations($order, 'in_progress', new DateTimeImmutable('2026-12-18 10:10:00'));
assertTrue($d1['response_seconds'] === 600, 'response_seconds = 10 min');

$order['status'] = 'in_progress';
$order['response_seconds'] = $d1['response_seconds'];
$d2 = WorkOrderLifecycle::computeDurations($order, 'waiting', new DateTimeImmutable('2026-12-18 10:20:00'));
assertTrue($d2['waiting_started_at'] === '2026-12-18 10:20:00', 'waiting_started_at recorded');

$order['status'] = 'waiting';
$order['waiting_started_at'] = $d2['waiting_started_at'];
$d3 = WorkOrderLifecycle::computeDurations($order, 'in_progress', new DateTimeImmutable('2026-12-18 10:50:00'));
assertTrue($d3['waiting_seconds'] === 1800, 'waiting_seconds = 30 min');
assertTrue($d3['waiting_started_at'] === null, 'waiting_started_at cleared');

$order['status'] = 'in_progress';
$order['waiting_seconds'] = $d3['waiting_seconds'];
$order['waiting_started_at'] = null;
$d4 = WorkOrderLifecycle::computeDurations($order, 'resolved', new DateTimeImmutable('2026-12-18 11:00:00'));
assertTrue($d4['resolution_seconds'] === 1800, 'net resolution_seconds = 60 min - 30 min waiting = 30 min');

// 5. SLA status
$slaOverdue = WorkOrderLifecycle::slaStatus([
    'status' => 'in_progress',
    'accepted_at' => '2026-12-18 10:05:00',
    'response_due_at' => '2026-12-18 10:15:00',
    'resolution_due_at' => '2026-12-18 12:00:00',
], new DateTimeImmutable('2026-12-18 12:05:00'));
assertTrue($slaOverdue['resolution_overdue'] === true && $slaOverdue['sla_state'] === 'overdue', 'detects overdue SLA');

echo "Passed: work order lifecycle, validation, duration and SLA checks.\n";
