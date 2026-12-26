<?php
declare(strict_types=1);
require dirname(__DIR__) . '/config/database.php';
$pdo = database('mia_hotels');
foreach (['users','establishment_settings','guest_emergency_requests','weekly_staff_shifts','incident_conversations','incident_escalation_log','schema_migrations'] as $name) {
    $q = $pdo->prepare('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?');
    $q->execute([$name]);
    echo $name . ': ' . ((int) $q->fetchColumn() ? 'present' : 'missing') . PHP_EOL;
}
$q = $pdo->prepare('SELECT column_name FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name="users" AND column_name IN ("specialty","admin_profile") ORDER BY column_name');
$q->execute();
echo 'User columns: ' . implode(', ', $q->fetchAll(PDO::FETCH_COLUMN)) . PHP_EOL;
