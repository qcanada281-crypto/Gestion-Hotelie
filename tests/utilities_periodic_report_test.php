<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/app/Core/UtilityService.php';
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

    // 1. Create water, electricity, gas meters
    $pdo->prepare('INSERT INTO utility_meters(establishment_id, meter_type, code, name, unit) VALUES(?,?,?,?,?)')
        ->execute([$estId, 'water', 'EAU-TEST', 'Compteur Eau Test', 'm3']);
    $waterId = (int) $pdo->lastInsertId();

    $pdo->prepare('INSERT INTO utility_meters(establishment_id, meter_type, code, name, unit) VALUES(?,?,?,?,?)')
        ->execute([$estId, 'gas', 'GAZ-TEST', 'Compteur Gaz Test', 'm3']);
    $gasId = (int) $pdo->lastInsertId();

    // 2. Record baseline and next-day reading -> consumption = 12.5
    $r1 = UtilityService::recordMeterReading($pdo, $estId, $waterId, '2026-12-17', 100.0, $userId, 'u-w-1');
    assertTrue($r1['consumption'] === 0.0, 'first reading sets baseline');

    $r2 = UtilityService::recordMeterReading($pdo, $estId, $waterId, '2026-12-18', 112.5, $userId, 'u-w-2');
    assertTrue($r2['consumption'] === 12.5, 'second reading computes delta 12.5');

    // 3. Lower index rejected without allowCorrection
    $rejected = false;
    try {
        UtilityService::recordMeterReading($pdo, $estId, $waterId, '2026-12-18', 110.0, $userId, 'u-w-3');
    } catch (InvalidArgumentException $e) {
        $rejected = true;
    }
    assertTrue($rejected, 'lower index rejected');

    // 4. Deduplication via client_uuid
    $dup = UtilityService::recordMeterReading($pdo, $estId, $waterId, '2026-12-18', 112.5, $userId, 'u-w-2');
    assertTrue($dup['deduplicated'] === true, 'client_uuid deduplicates');

    // 5. Garden & Pool product consumption + periodic report
    $pdo->prepare('INSERT INTO inventory_items(establishment_id, sku, name, category, unit, quantity, min_threshold, unit_cost) VALUES(?,?,?,?,?,?,?,?)')
        ->execute([$estId, 'POOL-CL-1', 'Chlore Choc', 'pool_product', 'kg', 50, 5, 40.00]);
    $poolItemId = (int) $pdo->lastInsertId();
    InventoryService::recordMovement($pdo, $estId, $poolItemId, 'out', 3.0, $userId, null, null, 'Traitement piscine');

    $daily = UtilityService::periodicReport($pdo, $estId, 'daily', date('Y-m-d'));
    assertTrue(count($daily['garden_pool_consumed']) >= 1, 'daily report includes pool product consumption');

    $monthly = UtilityService::periodicReport($pdo, $estId, 'monthly', '2026-12-18');
    assertTrue($monthly['utilities']['water']['consumption'] >= 12.5, 'monthly report aggregates water consumption');
} finally {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
}

echo "Passed: utility meter readings, delta validation, garden/pool tracking, and periodic reports checks.\n";
