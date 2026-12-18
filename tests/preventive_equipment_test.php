<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/PreventiveService.php';

function assertOk(bool $cond, string $msg): void {
    if (!$cond) {
        fwrite(STDERR, "FAIL: $msg\n");
        exit(1);
    }
}

assertOk(PreventiveService::equipmentQrCode(1, 'cvc-01') === 'MIA-EQ-1-CVC-01', 'QR code formatting');
assertOk(PreventiveService::nextDueDate('daily', '2026-12-18') === '2026-12-19', 'daily');
assertOk(PreventiveService::nextDueDate('every_48h', '2026-12-18') === '2026-12-20', 'every_48h');
assertOk(PreventiveService::nextDueDate('weekly', '2026-12-18') === '2026-12-25', 'weekly');
assertOk(PreventiveService::nextDueDate('biweekly', '2026-12-01') === '2026-12-16', 'biweekly');
assertOk(PreventiveService::nextDueDate('monthly', '2026-12-01') === '2027-01-01', 'monthly');
assertOk(PreventiveService::nextDueDate('quarterly', '2026-12-01') === '2027-03-01', 'quarterly');
assertOk(PreventiveService::nextDueDate('semiannual', '2026-12-01') === '2027-06-01', 'semiannual');
assertOk(PreventiveService::nextDueDate('yearly', '2026-12-01') === '2027-12-01', 'yearly');

$pdo = database('mia_hotels');
$pdo->beginTransaction();
try {
    $estId = (int) $pdo->query('SELECT id FROM establishments ORDER BY id LIMIT 1')->fetchColumn();
    $userId = (int) $pdo->query('SELECT id FROM users ORDER BY id LIMIT 1')->fetchColumn();
    assertOk($estId > 0 && $userId > 0, 'seed establishment and user exist');

    $pdo->prepare('INSERT INTO preventive_maintenance_plans(establishment_id, title, checklist_json, recurrence, next_due_date, created_by) VALUES(?,?,?,?,?,?)')
        ->execute([$estId, 'Test Préventif 48h', "Étape 1\nÉtape 2", 'every_48h', '2026-12-18', $userId]);
    $planId = (int) $pdo->lastInsertId();
    $pdo->prepare('INSERT INTO preventive_maintenance_occurrences(plan_id, scheduled_date) VALUES(?, ?)')->execute([$planId, '2026-12-18']);
    $occId = (int) $pdo->lastInsertId();

    $generated = PreventiveService::generateDueWorkOrders($pdo, $estId, $userId, '2026-12-18');
    assertOk(count($generated) >= 1, 'generates due preventive work order');

    // Postpone the newly created next occurrence (2026-12-20)
    $nextOccStmt = $pdo->prepare('SELECT id FROM preventive_maintenance_occurrences WHERE plan_id = ? AND scheduled_date = ?');
    $nextOccStmt->execute([$planId, '2026-12-20']);
    $nextOccId = (int) $nextOccStmt->fetchColumn();
    assertOk($nextOccId > 0, 'next occurrence created');

    PreventiveService::postponeOccurrence($pdo, $estId, $nextOccId, '2026-12-22', 'Chambre occupée', $userId);
    $stats = PreventiveService::completionStats($pdo, $estId);
    assertOk($stats['postponed'] >= 1, 'postponement counted in stats');
} finally {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
}

echo "Passed: equipment QR, recurrences, due work order generation, and postponement checks.\n";
