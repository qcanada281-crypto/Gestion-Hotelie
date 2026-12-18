<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/ComplianceService.php';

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

    // 1. Out-of-range reading creates automatic work order
    $bad = ComplianceService::recordReading($pdo, $estId, 'ph', 8.4, $userId, null, null, 7.0, 7.6, 'uuid-ph-1');
    assertTrue($bad['is_out_of_range'] === true && $bad['work_order_id'] !== null && $bad['deduplicated'] === false, 'out-of-range pH creates auto WO');

    // 2. Replaying same client_uuid is idempotent (no duplicate reading or WO)
    $dup = ComplianceService::recordReading($pdo, $estId, 'ph', 8.4, $userId, null, null, 7.0, 7.6, 'uuid-ph-1');
    assertTrue($dup['deduplicated'] === true && $dup['id'] === $bad['id'], 'client_uuid deduplicates offline replay');

    // 3. In-range reading creates no work order
    $ok = ComplianceService::recordReading($pdo, $estId, 'pressure_bar', 3.0, $userId, null, null, 1.5, 4.5, 'uuid-bar-1');
    assertTrue($ok['is_out_of_range'] === false && $ok['work_order_id'] === null, 'in-range pressure creates no WO');

    // 4. Offline batch sync
    $synced = ComplianceService::syncOfflineBatch($pdo, $estId, [
        ['kind' => 'round', 'round_type' => 'morning', 'round_date' => '2026-12-18', 'client_uuid' => 'uuid-round-1'],
        ['kind' => 'reading', 'metric_type' => 'chlorine_ppm', 'measured_value' => 1.2, 'client_uuid' => 'uuid-cl-1'],
    ], $userId);
    assertTrue(count($synced) === 2, 'offline batch syncs 2 items');
} finally {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
}

echo "Passed: field rounds, out-of-range auto WO, and offline client_uuid deduplication checks.\n";
